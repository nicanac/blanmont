'use client';

import { useCallback, useEffect, useState } from 'react';

interface Loaded<T> {
  url: string;
  data: T | null;
  failed: boolean;
}

export interface JournalFigures<T> {
  /** Null while loading and after a failure: figures of another period are never shown meanwhile. */
  data: T | null;
  failed: boolean;
  retry: () => void;
}

/** Loads figures the server computed over the whole period (`/api/logs?report=…`, `?analytics=true`). */
export function useJournalFigures<T>(url: string, key: string): JournalFigures<T> {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(url);
      const data = res.ok ? ((await res.json())[key] as T | undefined) : undefined;
      if (!cancelled) setLoaded({ url, data: data ?? null, failed: !data });
    })().catch(() => {
      if (!cancelled) setLoaded({ url, data: null, failed: true });
    });
    return () => {
      cancelled = true;
    };
  }, [url, key, attempt]);

  const retry = useCallback(() => {
    setLoaded(null);
    setAttempt((n) => n + 1);
  }, []);

  const current = loaded?.url === url ? loaded : null;
  return { data: current?.data ?? null, failed: current?.failed ?? false, retry };
}
