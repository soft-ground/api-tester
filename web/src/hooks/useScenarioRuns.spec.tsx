import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { listRuns, runScenario, ScenarioRun } from '../api/client';
import { useScenarioRuns } from './useScenarioRuns';

vi.mock('../api/client', () => ({ listRuns: vi.fn(), runScenario: vi.fn() }));

function run(status: ScenarioRun['status'], scenarioId = 'first'): ScenarioRun {
  return { id: `run-${scenarioId}`, scenarioId, status, results: [], startedAt: '2026-10-25T00:00:00Z', finishedAt: null };
}

describe('scenario run state', () => {
  let renderer: ReactTestRenderer | undefined;
  let state: ReturnType<typeof useScenarioRuns>;
  function Harness({ id }: { id: string }) {
    state = useScenarioRuns(id);
    return null;
  }
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(listRuns).mockResolvedValue([]);
  });
  afterEach(async () => {
    await act(async () => renderer?.unmount());
    renderer = undefined;
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('resumes monitoring an existing run when the scenario is reopened', async () => {
    vi.mocked(listRuns).mockResolvedValue([run('running')]);
    await act(async () => { renderer = create(<Harness id="first" />); });
    expect(state.running).toBe(true);
    expect(state.lastRun?.status).toBe('running');
    vi.mocked(listRuns).mockResolvedValue([run('passed')]);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(state.running).toBe(false);
    expect(state.lastRun?.status).toBe('passed');
    expect(runScenario).not.toHaveBeenCalled();
  });

  it('prevents duplicate starts before the next render', async () => {
    await act(async () => { renderer = create(<Harness id="first" />); });
    vi.mocked(runScenario).mockResolvedValue(run('running'));
    vi.mocked(listRuns).mockResolvedValue([run('running')]);
    await act(async () => { await Promise.all([state.start(), state.start()]); });
    expect(runScenario).toHaveBeenCalledTimes(1);
    expect(state.running).toBe(true);
  });

  it('does not display the previous scenario when its start response arrives late', async () => {
    await act(async () => { renderer = create(<Harness id="first" />); });
    let finish!: (value: ScenarioRun) => void;
    vi.mocked(runScenario).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    let starting!: Promise<void>;
    await act(async () => { starting = state.start(); });
    await act(async () => { renderer!.update(<Harness id="second" />); });
    await act(async () => { finish(run('running')); await starting; });
    expect(state.lastRun).toBeNull();
    expect(state.pastRuns).toEqual([]);
    expect(state.running).toBe(false);
  });

  it('discovers the saved run after a lost start response', async () => {
    await act(async () => { renderer = create(<Harness id="first" />); });
    vi.mocked(runScenario).mockRejectedValueOnce(new Error('Connection lost'));
    vi.mocked(listRuns).mockResolvedValue([run('running')]);
    await act(async () => { await state.start(); });
    expect(state.lastRun?.id).toBe('run-first');
    expect(state.running).toBe(true);
    expect(runScenario).toHaveBeenCalledTimes(1);
    expect(state.error).toBeNull();
  });

  it('keeps a start failure visible when no saved run is found', async () => {
    await act(async () => { renderer = create(<Harness id="first" />); });
    vi.mocked(runScenario).mockRejectedValueOnce(new Error('Cannot start the scenario'));
    await act(async () => { await state.start(); });
    expect(state.error).toBe('Cannot start the scenario');
    expect(state.running).toBe(false);
  });
});
