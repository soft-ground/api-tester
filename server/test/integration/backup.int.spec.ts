import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newPrisma, resetDb } from './harness';
import { BackupService } from '../../src/backup/backup.service';
import { EndpointsService } from '../../src/endpoints/endpoints.service';
import { VariablesService } from '../../src/variables/variables.service';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('backup import (integration)', () => {
  let prisma: PrismaService;
  let backupSvc: BackupService;
  let endpoints: EndpointsService;
  let vars: VariablesService;

  beforeAll(() => {
    prisma = newPrisma();
    backupSvc = new BackupService(prisma);
    endpoints = new EndpointsService(prisma);
    vars = new VariablesService(prisma);
  });
  afterAll(() => prisma.$disconnect());
  beforeEach(() => resetDb(prisma));

  it('restores request locks and shared variables into an empty workspace', async () => {
    const parent = await endpoints.createCollection({ name: 'Parent' });
    const child = await endpoints.createCollection({ name: 'Child', parentId: parent.id });
    await endpoints.createEndpoint({ name: 'Delete order', method: 'DELETE', collectionId: child.id, locked: true });
    await endpoints.createEndpoint({ name: 'Uncategorized', locked: true });
    const shared = await vars.getOrCreateSharedGroup('Scenario extracts');
    await vars.setSharedVariable(shared.id, 'token', 'saved-token');
    await vars.createEnvironment({ name: 'dev', isActive: true, variables: { baseUrl: 'https://example.test' } });

    const snapshot = await backupSvc.export();
    await resetDb(prisma);
    await backupSvc.import(snapshot);

    const restored = await prisma.apiEndpoint.findMany();
    expect(restored).toHaveLength(2);
    expect(restored.every((ep) => ep.locked)).toBe(true);
    expect(await vars.getSharedVariables()).toEqual({ token: 'saved-token' });
    expect(await vars.getActiveEnvVariables()).toEqual({ baseUrl: 'https://example.test' });
    const tree = await endpoints.listCollections();
    expect(tree.find((c) => c.name === 'Child')?.parentId).toBe(tree.find((c) => c.name === 'Parent')?.id);
  });

  it('accepts older backups without lock or shared-group flags', async () => {
    await backupSvc.import({
      uncategorized: [{ name: 'Legacy request' }],
      environments: [{ name: 'Legacy environment', variables: { token: 'legacy' } }],
    });
    expect((await prisma.apiEndpoint.findFirstOrThrow()).locked).toBe(false);
    expect((await prisma.environment.findFirstOrThrow()).isShared).toBe(false);
  });

  it('re-importing a backup never duplicates or deletes existing data (merge-only)', async () => {
    const col = await endpoints.createCollection({ name: 'Bank' });
    await endpoints.createEndpoint({
      name: 'Create account',
      collectionId: col.id,
      method: 'POST',
    });
    await vars.createEnvironment({ name: 'dev', variables: { token: 'abc' } });

    const snapshot = await backupSvc.export();
    // Importing the same data twice must not create duplicates or remove what exists.
    await backupSvc.import(snapshot);
    await backupSvc.import(snapshot);

    const tree = await endpoints.listCollections();
    const banks = tree.filter((c) => c.name === 'Bank');
    expect(banks).toHaveLength(1);
    expect(
      banks[0].endpoints.filter((e) => e.name === 'Create account'),
    ).toHaveLength(1);

    const envs = await vars.listEnvironments();
    expect(envs.filter((e) => e.name === 'dev')).toHaveLength(1);
  });
});
