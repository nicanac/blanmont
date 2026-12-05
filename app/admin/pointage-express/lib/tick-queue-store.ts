import { EMPTY_QUEUE, parseQueue, type TickQueue } from './tick-queue';

/**
 * The offline queue kept in localStorage, read through `useSyncExternalStore`: every tab and
 * every component sees the same list, the server render sees none.
 */
export const TICK_QUEUE_KEY = 'blanmont:pointage-express:queue:v1';

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedQueue: TickQueue = EMPTY_QUEUE;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // storage blocked (private mode, policy)
  }
}

export function readTickQueue(): TickQueue {
  const raw = storage()?.getItem(TICK_QUEUE_KEY) ?? null;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedQueue = parseQueue(raw);
  }
  return cachedQueue;
}

export function serverTickQueue(): TickQueue {
  return EMPTY_QUEUE;
}

export function subscribeTickQueue(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent): void => {
    if (e.key === null || e.key === TICK_QUEUE_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** Changes the queue and tells every reader. Returns the new queue. */
export function updateTickQueue(change: (queue: TickQueue) => TickQueue): TickQueue {
  const next = change(readTickQueue());
  const store = storage();
  let wrote = false;
  try {
    if (next.length === 0) store?.removeItem(TICK_QUEUE_KEY);
    else store?.setItem(TICK_QUEUE_KEY, JSON.stringify(next));
    wrote = Boolean(store);
  } catch {
    // quota or blocked storage: the queue then only lives in memory until the page closes
  }
  // A refused write leaves `cachedRaw` on what storage still holds, so reads keep the new queue.
  if (wrote) cachedRaw = store?.getItem(TICK_QUEUE_KEY) ?? null;
  cachedQueue = next.length > 0 ? next : EMPTY_QUEUE;
  listeners.forEach((l) => l());
  return cachedQueue;
}
