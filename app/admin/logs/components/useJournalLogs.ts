'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivityLog, ActivityReview, ReviewStatus } from '@/app/types/logging';

/** What the review list asks the server: the period in days and the filters (« all » or empty: none). */
export interface JournalQuery {
  days: number;
  reviewStatus?: string;
  category?: string;
  severity?: string;
  userType?: string;
  q?: string;
}

interface JournalPage {
  logs: ActivityLog[];
  total: number;
  counts: Record<ReviewStatus, number>;
}

/** Rows per request; older ones come with `loadMore`. */
const PAGE_SIZE = 400;

async function fetchPage(query: JournalQuery, before?: number): Promise<JournalPage> {
  const params = new URLSearchParams({ days: String(query.days), limit: String(PAGE_SIZE) });
  for (const key of ['reviewStatus', 'category', 'severity', 'userType', 'q'] as const) {
    const value = query[key];
    if (value && value !== 'all') params.set(key, value);
  }
  if (before !== undefined) params.set('before', String(before));
  const res = await fetch(`/api/logs?${params}`);
  if (!res.ok) throw new Error(`GET /api/logs: ${res.status}`);
  return (await res.json()) as JournalPage;
}

/** Adds the older rows of the next page; the row at the seam is in both. */
function append(logs: ActivityLog[], older: ActivityLog[]): ActivityLog[] {
  const known = new Set(logs.map((l) => l.id));
  return [...logs, ...older.filter((l) => !known.has(l.id))];
}

/** The events of the journal that match `query`: filtered, counted and paged on the server. */
export function useJournalLogs(query: JournalQuery): {
  logs: ActivityLog[];
  total: number | undefined;
  counts: Record<ReviewStatus, number> | undefined;
  isLoading: boolean;
  failed: boolean;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  /** Every matching event, for the export. */
  fetchAll: () => Promise<ActivityLog[]>;
  /** Shows a review at once, before the server confirms it. */
  applyReview: (ids: ReadonlySet<string>, review: ActivityReview) => void;
} {
  const key = JSON.stringify(query);
  const [state, setState] = useState<{ key: string; page: JournalPage } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const currentKey = useRef(key);
  useEffect(() => {
    currentKey.current = key;
  }, [key]);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const page = await fetchPage(JSON.parse(key) as JournalQuery);
      if (currentKey.current !== key) return; // the filters changed meanwhile
      setFailedKey(null);
      setState((prev) => {
        const oldest = page.logs.at(-1)?.timestampMs;
        // Rows already loaded beyond this first page stay on screen.
        const older =
          prev?.key === key && page.logs.length === PAGE_SIZE && oldest !== undefined
            ? prev.page.logs.filter((l) => l.timestampMs <= oldest)
            : [];
        return { key, page: { ...page, logs: append(page.logs, older) } };
      });
    } catch (error) {
      console.error('Error fetching logs:', error);
      if (currentKey.current === key) setFailedKey(key);
    }
  }, [key]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list when the filters change
    void refresh();
  }, [refresh]);

  const page = state?.key === key ? state.page : null;

  const loadMore = useCallback(async (): Promise<void> => {
    const last = page?.logs.at(-1);
    if (!last) return;
    try {
      const next = await fetchPage(JSON.parse(key) as JournalQuery, last.timestampMs);
      setState((prev) =>
        prev?.key === key
          ? { key, page: { ...next, logs: append(prev.page.logs, next.logs) } }
          : prev
      );
    } catch (error) {
      console.error('Error fetching older logs:', error);
      setFailedKey(key);
    }
  }, [key, page]);

  const fetchAll = useCallback(async (): Promise<ActivityLog[]> => {
    const q = JSON.parse(key) as JournalQuery;
    let all: ActivityLog[] = [];
    for (;;) {
      const next = await fetchPage(q, all.at(-1)?.timestampMs);
      const merged = append(all, next.logs);
      if (merged.length === all.length || merged.length >= next.total) return merged;
      all = merged;
    }
  }, [key]);

  const applyReview = useCallback((ids: ReadonlySet<string>, review: ActivityReview): void => {
    setState(
      (prev) =>
        prev && {
          ...prev,
          page: {
            ...prev.page,
            logs: prev.page.logs.map((l) =>
              ids.has(l.id) ? { ...l, review: { ...review, notes: review.notes ?? l.review?.notes } } : l
            ),
          },
        }
    );
  }, []);

  return {
    logs: page?.logs ?? EMPTY,
    total: page?.total,
    counts: page?.counts,
    isLoading: !page && failedKey !== key,
    failed: failedKey === key,
    refresh,
    loadMore,
    fetchAll,
    applyReview,
  };
}

const EMPTY: ActivityLog[] = [];
