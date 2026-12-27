import { useCallback, useEffect, useState } from 'react';
import { useApp } from './context';

interface Resource<T> {
  data: T | undefined;
  error: string | null;
  status: number | null;
  loading: boolean;
  reload: () => void;
}

interface Result<T> {
  key: string;
  data?: T;
  error: string | null;
  status: number | null;
}

/** Loads data for a screen and reloads it when its inputs change or the app says server data changed. */
export function useResource<T>(load: () => Promise<T>, deps: unknown[]): Resource<T> {
  const { version, session } = useApp();
  const [tick, setTick] = useState(0);
  const key = JSON.stringify([...deps, version, tick, session?.user.id]);
  const [result, setResult] = useState<Result<T>>({ key: '', error: null, status: null });

  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setResult({ key, data, error: null, status: 200 }),
      (err: Error & { status?: number }) => live && setResult({ key, error: err.message, status: err.status ?? null }),
    );
    return () => {
      live = false;
    };
    // `key` captures every input that should trigger a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data: result.data, error: result.error, status: result.status, loading: result.key !== key, reload };
}
