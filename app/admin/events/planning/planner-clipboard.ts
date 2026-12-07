'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { parseClip, type PlannerClip } from './year-planner';

/**
 * The planner clipboard: the rides of the last copied day. Kept in `sessionStorage`, so a day copied
 * in 2027 can be pasted after a click on « 2028 » (a new page load), and gone with the tab. It is a
 * store read with `useSyncExternalStore`: the server renders no clip, the browser reads it after
 * hydration without a mismatch.
 */
const KEY = 'blanmont:planner-clip';

const listeners = new Set<() => void>();
// The parsed clip is cached per raw string: `getSnapshot` must hand back the same object until it changes.
let cached: { raw: string | null; clip: PlannerClip | null } = { raw: null, clip: null };

function readRaw(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    // Storage blocked (private mode, policy): the clip then lives for this page only.
    return memoryRaw;
  }
}

let memoryRaw: string | null = null;

function getSnapshot(): PlannerClip | null {
  const raw = readRaw();
  if (raw !== cached.raw) cached = { raw, clip: parseClip(raw) };
  return cached.clip;
}

function getServerSnapshot(): PlannerClip | null {
  return null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of the same session cannot share it, but a storage event keeps tests and devtools honest.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function write(clip: PlannerClip | null): void {
  const raw = clip ? JSON.stringify(clip) : null;
  memoryRaw = raw;
  try {
    if (raw) window.sessionStorage.setItem(KEY, raw);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Kept in memory above.
  }
  listeners.forEach((listener) => listener());
}

/** The copied day (or `null`) and the setter that replaces or empties it. */
export function usePlannerClip(): [PlannerClip | null, (clip: PlannerClip | null) => void] {
  const clip = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setClip = useCallback((next: PlannerClip | null): void => write(next), []);
  return [clip, setClip];
}
