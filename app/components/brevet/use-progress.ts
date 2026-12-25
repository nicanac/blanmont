'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { STORAGE_PREFIX } from '@/app/lib/brevet/paths';
import {
  courseOf,
  EMPTY_PROGRESS,
  isEmptyProgress,
  mergeProgress,
  parseProgress,
  withCourse,
  type BrevetProgress,
  type CourseId,
  type CourseProgress,
} from '@/app/lib/brevet/progress';

const API = '/api/brevet/progress';
const VISITOR = 'visiteur';
const keyOf = (who: string): string => `${STORAGE_PREFIX}progress:${who}`;

function read(who: string): BrevetProgress {
  try {
    return parseProgress(JSON.parse(localStorage.getItem(keyOf(who)) ?? 'null'));
  } catch {
    return EMPTY_PROGRESS;
  }
}
function keep(who: string, progress: BrevetProgress): void {
  try {
    localStorage.setItem(keyOf(who), JSON.stringify(progress));
  } catch {
    // Private window without storage: the club's copy remains.
  }
}
const put = (progress: BrevetProgress): Promise<Response> =>
  fetch(API, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ progress }),
    keepalive: true,
  });

export interface BrevetProgressState {
  progress: CourseProgress;
  /** False until the copy of the club was read: nobody is invited again on a new phone. */
  ready: boolean;
  /** The last change is only in this browser. */
  offline: boolean;
  isMember: boolean;
  update: (change: (before: CourseProgress) => CourseProgress) => void;
  reset: () => Promise<boolean>;
}

/**
 * Progress of the person. The copy of the browser is shown at once; for a member, the club's copy is merged in when
 * it arrives, with what they did as a visitor before signing in on this browser.
 */
export function useBrevetProgress(course: CourseId = 'members'): BrevetProgressState {
  const { user, isLoading } = useAuth();
  const who = user?.id ?? VISITOR;
  const isMember = user !== null;
  const [progress, setProgress] = useState<BrevetProgress>(EMPTY_PROGRESS);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const latest = useRef(progress);

  const send = useCallback(async (next: BrevetProgress) => {
    try {
      setOffline(!(await put(next)).ok);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    if (isLoading) return;
    let left = false;
    const show = (next: BrevetProgress): void => {
      latest.current = next;
      setProgress(next);
      keep(who, next);
    };
    void (async () => {
      const visitor = isMember ? read(VISITOR) : EMPTY_PROGRESS;
      show(mergeProgress(read(who), visitor));
      if (isMember) {
        try {
          const res = await fetch(API, { cache: 'no-store' });
          if (!res.ok) throw new Error(String(res.status));
          const stored = parseProgress(((await res.json()) as { progress?: unknown }).progress);
          if (left) return;
          const merged = mergeProgress(stored, latest.current);
          show(merged);
          if (JSON.stringify(merged) !== JSON.stringify(stored)) await send(merged);
          if (!isEmptyProgress(visitor)) localStorage.removeItem(keyOf(VISITOR));
        } catch {
          if (!left) setOffline(true);
        }
      }
      if (!left) setReady(true);
    })();
    return () => {
      left = true;
    };
  }, [isLoading, isMember, send, who]);

  const update = useCallback<BrevetProgressState['update']>(
    (change) => {
      const before = courseOf(latest.current, course);
      const part = change(before);
      if (part === before) return;
      const next = withCourse(latest.current, course, part);
      latest.current = next;
      setProgress(next);
      keep(who, next);
      if (isMember) void send(next);
    },
    [course, isMember, send, who]
  );

  const reset = useCallback(async () => {
    if (isMember) {
      const res = await fetch(API, { method: 'DELETE' }).catch(() => null);
      if (!res?.ok) return false;
    }
    latest.current = EMPTY_PROGRESS;
    setProgress(EMPTY_PROGRESS);
    keep(who, EMPTY_PROGRESS);
    return true;
  }, [isMember, who]);

  return { progress: courseOf(progress, course), ready, offline, isMember, update, reset };
}
