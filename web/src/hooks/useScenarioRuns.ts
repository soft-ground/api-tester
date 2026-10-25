import { useEffect, useRef, useState } from 'react';
import { runScenario, ScenarioRun } from '../api/client';
import { watchScenarioRuns } from '../lib/scenarioRuns';

export function useScenarioRuns(scenarioId: string | null) {
  const [pastRuns, setPastRuns] = useState<ScenarioRun[]>([]);
  const [lastRun, setLastRun] = useState<ScenarioRun | null>(null);
  const [starting, setStarting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const currentId = useRef(scenarioId);
  const startingId = useRef<string | null>(null);
  const mounted = useRef(true);
  currentId.current = scenarioId;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    setPastRuns([]);
    setLastRun(null);
    setError(null);
    setStartError(null);
    setLoading(true);
    setStarting(false);
  }, [scenarioId]);

  useEffect(() => {
    if (!scenarioId) return;
    const controller = new AbortController();
    void watchScenarioRuns(scenarioId, controller.signal, (runs) => {
      setPastRuns(runs);
      setLoading(false);
      setError(null);
      if (runs.some((run) => run.status === 'running')) setStartError(null);
      setLastRun((current) =>
        (current && runs.find((run) => run.id === current.id))
        || runs.find((run) => run.status === 'running')
        || current,
      );
    }, (cause) => {
      setError(cause instanceof Error ? cause.message : String(cause));
    });
    return () => controller.abort();
  }, [scenarioId, revision]);

  const running = starting || pastRuns.some((run) => run.status === 'running');
  const start = async () => {
    if (!scenarioId || loading || running || startingId.current === scenarioId) return;
    const id = scenarioId;
    startingId.current = id;
    setStarting(true);
    setError(null);
    setStartError(null);
    try {
      const run = await runScenario(id);
      if (!mounted.current || currentId.current !== id) return;
      setLastRun(run);
      setPastRuns((runs) => [run, ...runs.filter((r) => r.id !== run.id)]);
    } catch (cause) {
      if (!mounted.current || currentId.current !== id) return;
      setStartError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (startingId.current === id) startingId.current = null;
      if (mounted.current && currentId.current === id) {
        setStarting(false);
        setRevision((value) => value + 1);
      }
    }
  };

  return { pastRuns, lastRun, setLastRun, running, loading, error: startError || error, start };
}
