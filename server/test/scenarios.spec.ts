import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScenariosService } from '../src/scenarios/scenarios.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { ExecutorService } from '../src/executor/executor.service';
import { VariablesService } from '../src/variables/variables.service';

function step(id = 'step-1') {
  return {
    id, order: 0, extracts: [], asserts: [], overrides: {},
    endpoint: {
      id: `endpoint-${id}`, name: 'Submit', method: 'POST',
      baseUrl: 'https://example.test', path: '/submit',
      headers: [], queryParams: [], bodyType: 'json', bodyTemplate: '{}',
      authType: 'none', authConfig: {},
    },
  };
}

function result(success = true) {
  return {
    historyId: 'history-1',
    request: { method: 'POST', url: 'https://example.test/submit', headers: {} },
    response: { status: success ? 200 : 500, body: '{}', durationMs: 1 },
    success, error: null,
  };
}

function setup() {
  const scenario = { id: 'scenario-1', data: [] as Record<string, string>[], steps: [step()] };
  const records = new Map<string, any>();
  const prisma = {
    scenario: { findUniqueOrThrow: vi.fn(async () => scenario) },
    scenarioRun: {
      create: vi.fn(async () => {
        const run = { id: `run-${records.size + 1}`, scenarioId: scenario.id, status: 'running', results: [], finishedAt: null, error: null };
        records.set(run.id, run);
        return run;
      }),
      update: vi.fn(async ({ where, data }) => {
        const run = { ...records.get(where.id), ...data };
        records.set(where.id, run);
        return run;
      }),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
  };
  const vars = new VariablesService(prisma as unknown as PrismaService);
  vi.spyOn(vars, 'getOrCreateSharedGroup').mockResolvedValue({ id: 'shared' } as never);
  const executor = { execute: vi.fn(async (_dto: any, _ctx?: any) => result()) };
  const service = new ScenariosService(prisma as unknown as PrismaService, executor as unknown as ExecutorService, vars);
  return { service, scenario, prisma, records, vars, executor };
}

afterEach(() => vi.useRealTimers());

describe('scenario execution', () => {
  it('passes saved multipart text fields to the executor', async () => {
    const { service, scenario, executor } = setup();
    scenario.steps[0].endpoint.bodyType = 'multipart';
    scenario.steps[0].endpoint.bodyTemplate = JSON.stringify([
      { key: 'title', type: 'text', value: '{{title}}' },
      { key: 'ignored', type: 'text', value: '{{missing}}', enabled: false },
    ]);
    scenario.data = [{ title: 'hello' }];
    const run = await service.run(scenario.id);
    expect(run.status).toBe('passed');
    expect(executor.execute).toHaveBeenCalledWith(expect.objectContaining({
      body: undefined, multipart: [{ key: 'title', type: 'text', value: '{{title}}' }],
    }), { title: 'hello' });
  });

  it('records missing file contents as a step failure without sending an empty upload', async () => {
    const { service, scenario, executor } = setup();
    scenario.steps[0].endpoint.bodyType = 'multipart';
    scenario.steps[0].endpoint.bodyTemplate = JSON.stringify([{ key: 'document', type: 'file', filename: 'report.txt' }]);
    const run = await service.run(scenario.id);
    expect(run.status).toBe('failed');
    expect((run.results as any[])[0].error).toContain('File contents are not saved');
    expect(executor.execute).not.toHaveBeenCalled();
  });

  it('keeps completed step results when the next executor call throws', async () => {
    const { service, scenario, executor } = setup();
    scenario.steps.push(step('step-2'), step('step-3'));
    executor.execute.mockResolvedValueOnce(result()).mockRejectedValueOnce(new Error('History write failed'));
    const run = await service.run(scenario.id);
    expect(run.status).toBe('failed');
    expect(run.finishedAt).toBeInstanceOf(Date);
    expect(run.results).toHaveLength(2);
    expect((run.results as any[])[0].historyId).toBe('history-1');
    expect((run.results as any[])[1]).toMatchObject({ ok: false, error: 'History write failed' });
    expect(executor.execute).toHaveBeenCalledTimes(2);
  });

  it('finishes a failed run when shared-group setup throws', async () => {
    const { service, scenario, vars } = setup();
    vi.mocked(vars.getOrCreateSharedGroup).mockRejectedValueOnce(new Error('Database unavailable'));
    const run = await service.run(scenario.id);
    expect(run).toMatchObject({ status: 'failed', error: 'Database unavailable' });
    expect(run.finishedAt).toBeInstanceOf(Date);
  });

  it('records success and failure separately for data-driven iterations', async () => {
    const { service, scenario, executor } = setup();
    scenario.data = [{ id: 'first' }, { id: 'second' }];
    executor.execute.mockResolvedValueOnce(result()).mockResolvedValueOnce(result(false));
    const run = await service.run(scenario.id);
    expect(run.status).toBe('failed');
    expect(run.results).toMatchObject({ dataDriven: true, total: 2, passed: 1, failed: 1 });
    const iterations = (run.results as { iterations: { row: { id: string } }[] }).iterations;
    expect(iterations.map((iteration) => iteration.row.id)).toEqual(['first', 'second']);
  });

  it('returns an execution ID immediately and reuses it for duplicate starts', async () => {
    const { service, scenario, executor, prisma, records } = setup();
    let finish!: (value: ReturnType<typeof result>) => void;
    executor.execute.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const [first, second] = await Promise.all([service.startRun(scenario.id), service.startRun(scenario.id)]);
    expect(first.id).toBe(second.id);
    expect(first.status).toBe('running');
    expect(prisma.scenarioRun.create).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    finish(result());
    await vi.waitFor(() => expect(records.get(first.id).status).toBe('passed'));
  });

  it('keeps executing beyond the client request timeout', async () => {
    vi.useFakeTimers();
    const { service, scenario, executor, records } = setup();
    executor.execute.mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(result()), 45000)));
    const started = await service.startRun(scenario.id);
    await vi.advanceTimersByTimeAsync(40000);
    expect(records.get(started.id).status).toBe('running');
    await vi.advanceTimersByTimeAsync(5000);
    expect(records.get(started.id).status).toBe('passed');
  });

  it('marks interrupted runs as failed at startup', async () => {
    const { service, prisma } = setup();
    await service.onModuleInit();
    expect(prisma.scenarioRun.updateMany).toHaveBeenCalledWith({
      where: { status: 'running' },
      data: { status: 'failed', finishedAt: expect.any(Date), error: 'Execution interrupted by server restart.' },
    });
  });
});
