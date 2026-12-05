import type { AttendanceEntry } from './pointage-express';

/**
 * Offline check-in queue of Pointage Express. Start points often have no network: a tick that
 * cannot reach the server is kept on the tablet and sent again when the network comes back.
 * Each entry carries the TARGET state (`add` or `remove`), never a toggle, and the server's
 * `add`/`remove` are idempotent, so sending an entry twice is harmless. One entry per rider
 * and ride: a newer tick replaces the older one.
 */
export interface QueuedTick {
  eventId: string;
  isoDate: string;
  memberId: string;
  name: string;
  group: string;
  action: 'add' | 'remove';
  /** A tick from a scanned tag: the server checks its signature again on replay. */
  tagSig?: string;
  /** When the captain made the tick (ISO); also the entry's identity while it waits. */
  queuedAt: string;
}

/** Waiting ticks, oldest first. */
export type TickQueue = readonly QueuedTick[];

export const EMPTY_QUEUE: TickQueue = Object.freeze([]) as TickQueue;

const sameRider = (
  a: Pick<QueuedTick, 'eventId' | 'memberId'>,
  b: Pick<QueuedTick, 'eventId' | 'memberId'>
): boolean => a.eventId === b.eventId && a.memberId === b.memberId;

/** Adds a tick at the end, replacing an older one of the same rider on the same ride. */
export function enqueueTick(queue: TickQueue, tick: QueuedTick): TickQueue {
  return [...queue.filter((q) => !sameRider(q, tick)), tick];
}

/** Removes the waiting tick of one rider on one ride, if any. */
export function dropRider(queue: TickQueue, eventId: string, memberId: string): TickQueue {
  return queue.filter((q) => !sameRider(q, { eventId, memberId }));
}

/** Removes exactly this entry (sent or refused), not a newer tick of the same rider made meanwhile. */
export function dropEntry(queue: TickQueue, tick: QueuedTick): TickQueue {
  return queue.filter((q) => !(sameRider(q, tick) && q.queuedAt === tick.queuedAt));
}

/** The waiting ticks of one ride, by member id. */
export function pendingForEvent(queue: TickQueue, eventId: string): Map<string, QueuedTick> {
  return new Map(queue.filter((q) => q.eventId === eventId).map((q) => [q.memberId, q]));
}

/**
 * The ride's ticks as the captain made them: the server's (or optimistic) list with the waiting
 * ticks laid over it, so a rider ticked offline stays ticked after a reload.
 */
export function overlayPending(
  attendance: Record<string, AttendanceEntry>,
  pending: Map<string, QueuedTick>
): Record<string, AttendanceEntry> {
  if (pending.size === 0) return attendance;
  const next = { ...attendance };
  for (const tick of pending.values()) {
    if (tick.action === 'add')
      next[tick.memberId] = { name: tick.name, group: tick.group, markedAt: tick.queuedAt };
    else delete next[tick.memberId];
  }
  return next;
}

/** Request body of /api/admin/attendance for a waiting tick. */
export function tickRequestBody(tick: QueuedTick): Record<string, string> {
  return {
    eventId: tick.eventId,
    isoDate: tick.isoDate,
    memberId: tick.memberId,
    name: tick.name,
    group: tick.group,
    action: tick.action,
    ...(tick.tagSig ? { source: 'tag', tagSig: tick.tagSig } : {}),
  };
}

/** What to do with a waiting tick after the server answered `status`. */
export type ReplayOutcome = 'sent' | 'retry-later' | 'refused';

export function replayOutcome(status: number): ReplayOutcome {
  if (status >= 200 && status < 300) return 'sent';
  // Session expired (log in again), rate limit or a server/network failure: keep it and stop.
  if (status === 401 || status === 408 || status === 429 || status >= 500) return 'retry-later';
  // Refused for good (invalid tag, bad request, no rights): sending it again changes nothing.
  return 'refused';
}

const isTick = (v: unknown): v is QueuedTick => {
  if (!v || typeof v !== 'object') return false;
  const t = v as Record<string, unknown>;
  return (
    typeof t.eventId === 'string' &&
    typeof t.memberId === 'string' &&
    typeof t.isoDate === 'string' &&
    typeof t.name === 'string' &&
    typeof t.group === 'string' &&
    typeof t.queuedAt === 'string' &&
    (t.action === 'add' || t.action === 'remove') &&
    (t.tagSig === undefined || typeof t.tagSig === 'string')
  );
};

/** Reads a stored queue; anything malformed is left out rather than crashing the page. */
export function parseQueue(raw: string | null): TickQueue {
  if (!raw) return EMPTY_QUEUE;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return EMPTY_QUEUE;
    const ticks = value.filter(isTick);
    return ticks.length > 0 ? ticks : EMPTY_QUEUE;
  } catch {
    return EMPTY_QUEUE;
  }
}

/**
 * Lays one tick into the ride's ticks: its own state, or (`undo`) the opposite one, used when
 * the server refuses a replayed tick so the sheet shows what the server really holds.
 */
export function applyTick<T extends Record<string, Record<string, AttendanceEntry>>>(
  map: T,
  tick: QueuedTick,
  undo = false
): T {
  const add = (tick.action === 'add') !== undo;
  const ride = { ...(map[tick.eventId] || {}) };
  if (add) ride[tick.memberId] = { name: tick.name, group: tick.group, markedAt: tick.queuedAt };
  else delete ride[tick.memberId];
  return { ...map, [tick.eventId]: ride };
}
