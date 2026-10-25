import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, Server } from 'node:http';
import { newPrisma, resetDb } from './harness';
import { PrismaService } from '../../src/prisma/prisma.service';
import { ExecutorService } from '../../src/executor/executor.service';
import { VariablesService } from '../../src/variables/variables.service';
import { ScenariosService } from '../../src/scenarios/scenarios.service';

describe('scenario execution (integration)', () => {
  let prisma: PrismaService;
  let service: ScenariosService;
  let server: Server;
  let baseUrl: string;
  let release: (() => void) | undefined;

  beforeAll(async () => {
    prisma = newPrisma();
    const vars = new VariablesService(prisma);
    service = new ScenariosService(prisma, new ExecutorService(prisma, vars), vars);
    server = createServer(async (req, res) => {
      if (req.url === '/wait') await new Promise<void>((resolve) => { release = resolve; });
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ contentType: req.headers['content-type'], body: Buffer.concat(chunks).toString() }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(async () => {
    release?.();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  });
  beforeEach(() => resetDb(prisma));

  async function scenario(path: string, bodyType = 'json', bodyTemplate = '{}') {
    const endpoint = await prisma.apiEndpoint.create({
      data: { name: 'Echo', method: 'POST', baseUrl, path, bodyType, bodyTemplate },
    });
    return prisma.scenario.create({
      data: { name: 'Echo scenario', steps: { create: { endpointId: endpoint.id } } },
    });
  }

  it('sends saved multipart values and records the actual request and response', async () => {
    const saved = await scenario('/echo', 'multipart', JSON.stringify([
      { key: 'title', type: 'text', value: 'hello' },
    ]));
    const run = await service.run(saved.id);
    expect(run.status).toBe('passed');
    const history = await prisma.callHistory.findFirstOrThrow({ where: { scenarioRunId: run.id } });
    const echoed = JSON.parse(history.resBody!);
    expect(echoed.contentType).toContain('multipart/form-data; boundary=');
    expect(echoed.body).toContain('name="title"');
    expect(echoed.body).toContain('hello');
  });

  it('persists the run before a slow request completes and reuses its execution ID', async () => {
    const saved = await scenario('/wait');
    const started = await service.startRun(saved.id);
    expect((await service.getRun(started.id)).status).toBe('running');
    expect((await service.startRun(saved.id)).id).toBe(started.id);
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    release!();
    await vi.waitFor(async () => expect((await service.getRun(started.id)).status).toBe('passed'));
    expect(await prisma.scenarioRun.count()).toBe(1);
  });

  it('recovers interrupted runs after a restart', async () => {
    const saved = await scenario('/echo');
    const interrupted = await prisma.scenarioRun.create({ data: { scenarioId: saved.id } });
    await service.onModuleInit();
    expect(await service.getRun(interrupted.id)).toMatchObject({
      status: 'failed', error: 'Execution interrupted by server restart.', finishedAt: expect.any(Date),
    });
  });
});
