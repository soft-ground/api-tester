import { afterEach, describe, expect, it, vi } from 'vitest';
import { listRuns, ScenarioRun } from '../api/client';
import { watchScenarioRuns } from './scenarioRuns';

vi.mock('../api/client', () => ({ listRuns: vi.fn() }));

const run = (status: ScenarioRun['status']): ScenarioRun => ({
  id: 'run-1', scenarioId: 'scenario-1', status, results: [],
  startedAt: '2026-10-25T00:00:00Z', finishedAt: status === 'running' ? null : '2026-10-25T00:01:00Z',
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('scenario status monitoring', () => {
  it('continues monitoring beyond 40 seconds and stops when the run finishes', async () => {
    vi.useFakeTimers();
    vi.mocked(listRuns).mockResolvedValue([run('running')]);
    const onRuns = vi.fn();
    const onError = vi.fn();
    const watching = watchScenarioRuns('scenario-1', new AbortController().signal, onRuns, onError);
    await vi.advanceTimersByTimeAsync(45000);
    expect(onRuns.mock.calls[onRuns.mock.calls.length - 1]?.[0][0].status).toBe('running');
    vi.mocked(listRuns).mockResolvedValue([run('passed')]);
    await vi.advanceTimersByTimeAsync(1000);
    await watching;
    const calls = onRuns.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(onRuns).toHaveBeenCalledTimes(calls);
    expect(onRuns.mock.calls[onRuns.mock.calls.length - 1]?.[0][0].status).toBe('passed');
    expect(onError).not.toHaveBeenCalled();
  });

  it('retries a transient status request failure without starting another run', async () => {
    vi.useFakeTimers();
    vi.mocked(listRuns).mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValue([run('failed')]);
    const onRuns = vi.fn();
    const onError = vi.fn();
    const watching = watchScenarioRuns('scenario-1', new AbortController().signal, onRuns, onError);
    await vi.advanceTimersByTimeAsync(1000);
    await watching;
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onRuns).toHaveBeenCalledWith([run('failed')]);
  });

  it('cancels pending monitoring and suppresses updates after navigation', async () => {
    let finish!: (value: ScenarioRun[]) => void;
    vi.mocked(listRuns).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const controller = new AbortController();
    const onRuns = vi.fn();
    const watching = watchScenarioRuns('scenario-1', controller.signal, onRuns, vi.fn());
    controller.abort();
    finish([run('passed')]);
    await watching;
    expect(onRuns).not.toHaveBeenCalled();
    expect(listRuns).toHaveBeenCalledTimes(1);
  });
});
