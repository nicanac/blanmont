import { useEffect, useState } from 'react';
import type { StopCandidate } from '@/app/features/planner/lib/stops';

/** Pause after the last edit before the map server is asked: a drag is often followed by another. */
const SETTLE_MS = 900;

export interface StopSearch {
  /** Places along the line; those of the previous line while the new ones are looked for. */
  stops: StopCandidate[];
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/** Water, food and cafés along the planned line, asked again whenever the line changes. */
export function useStopCandidates(polyline: string | null): StopSearch {
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<{ key: string; stops: StopCandidate[]; error: string | null }>({ key: '', stops: [], error: null });
  const key = polyline ? `${attempt}:${polyline}` : '';

  useEffect(() => {
    if (!polyline) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/admin/planner/stops', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ polyline }),
          signal: abort.signal,
        });
        const body = (await res.json()) as { stops?: StopCandidate[]; error?: string };
        if (abort.signal.aborted) return;
        if (!res.ok || !body.stops) throw new Error(body.error);
        setFound({ key, stops: body.stops, error: null });
      } catch (e) {
        if (abort.signal.aborted) return;
        const why = e instanceof Error && /OpenStreetMap/.test(e.message) ? e.message : 'La recherche des arrêts a échoué.';
        setFound((f) => ({ key, stops: f.stops, error: why }));
      }
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [polyline, key]);

  return {
    stops: polyline ? found.stops : [],
    loading: Boolean(polyline) && found.key !== key,
    error: found.key === key ? found.error : null,
    retry: () => setAttempt((n) => n + 1),
  };
}
