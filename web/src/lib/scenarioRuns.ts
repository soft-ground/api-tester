import { listRuns, ScenarioRun } from '../api/client';

function pause(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, 1000);
    signal.addEventListener('abort', finish, { once: true });
    if (signal.aborted) finish();
  });
}

export async function watchScenarioRuns(
  scenarioId: string,
  signal: AbortSignal,
  onRuns: (runs: ScenarioRun[]) => void,
  onError: (error: unknown) => void,
): Promise<void> {
  while (!signal.aborted) {
    try {
      const runs = await listRuns(scenarioId, signal);
      if (signal.aborted) return;
      onRuns(runs);
      if (!runs.some((run) => run.status === 'running')) return;
    } catch (error) {
      if (signal.aborted) return;
      onError(error);
    }
    await pause(signal);
  }
}
