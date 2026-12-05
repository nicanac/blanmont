// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  EMPTY_QUEUE,
  applyTick,
  dropEntry,
  dropRider,
  enqueueTick,
  overlayPending,
  parseQueue,
  pendingForEvent,
  replayOutcome,
  tickRequestBody,
  type QueuedTick,
} from '@/app/admin/pointage-express/lib/tick-queue';
import { TICK_QUEUE_KEY, readTickQueue, updateTickQueue } from '@/app/admin/pointage-express/lib/tick-queue-store';

const tick = (memberId: string, action: 'add' | 'remove', queuedAt: string, extra: Partial<QueuedTick> = {}): QueuedTick => ({
  eventId: 'ev1',
  isoDate: '2026-12-05',
  memberId,
  name: `Coureur ${memberId}`,
  group: 'A',
  action,
  queuedAt,
  ...extra,
});

describe('offline check-in queue', () => {
  it('keeps one tick per rider and ride, the newest at the end', () => {
    let q = enqueueTick(EMPTY_QUEUE, tick('m1', 'add', 't1'));
    q = enqueueTick(q, tick('m2', 'add', 't2'));
    q = enqueueTick(q, tick('m1', 'remove', 't3'));
    expect(q.map((t) => `${t.memberId}:${t.action}`)).toEqual(['m2:add', 'm1:remove']);
    expect(dropRider(q, 'ev1', 'm2').map((t) => t.memberId)).toEqual(['m1']);
  });

  it('drops only the entry that was sent, not a newer tick of the same rider', () => {
    const sent = tick('m1', 'add', 't1');
    const newer = tick('m1', 'remove', 't2');
    expect(dropEntry([newer], sent)).toEqual([newer]);
    expect(dropEntry([sent], sent)).toEqual([]);
  });

  it('lays waiting ticks over the ride list, so an offline tick survives a reload', () => {
    const server = { m2: { name: 'B', group: 'B', markedAt: 'x' } };
    const pending = pendingForEvent([tick('m1', 'add', 't1'), tick('m2', 'remove', 't2'), tick('m3', 'add', 't3', { eventId: 'ev2' })], 'ev1');
    const view = overlayPending(server, pending);
    expect(Object.keys(view)).toEqual(['m1']);
    expect(view.m1.markedAt).toBe('t1');
    expect(overlayPending(server, new Map())).toBe(server);
  });

  it('replays the target state with the tag signature, never a toggle', () => {
    expect(tickRequestBody(tick('m1', 'remove', 't1'))).toEqual({
      eventId: 'ev1',
      isoDate: '2026-12-05',
      memberId: 'm1',
      name: 'Coureur m1',
      group: 'A',
      action: 'remove',
    });
    expect(tickRequestBody(tick('m1', 'add', 't1', { tagSig: 'sig' }))).toMatchObject({ source: 'tag', tagSig: 'sig' });
  });

  it('keeps a tick for a network, session or server failure and drops a refused one', () => {
    expect(replayOutcome(200)).toBe('sent');
    expect(replayOutcome(401)).toBe('retry-later');
    expect(replayOutcome(503)).toBe('retry-later');
    expect(replayOutcome(429)).toBe('retry-later');
    expect(replayOutcome(403)).toBe('refused');
    expect(replayOutcome(400)).toBe('refused');
  });

  it('applies a tick, or its opposite when the server refused it', () => {
    const map = { ev1: { m1: { name: 'A', group: 'A', markedAt: 'x' } } };
    expect(applyTick(map, tick('m1', 'remove', 't')).ev1).toEqual({});
    expect(applyTick(map, tick('m2', 'add', 't'), true).ev1).not.toHaveProperty('m2');
    expect(applyTick(map, tick('m1', 'remove', 't'), true).ev1.m1.markedAt).toBe('t');
  });

  it('ignores a malformed stored queue', () => {
    expect(parseQueue('not json')).toBe(EMPTY_QUEUE);
    expect(parseQueue('{"a":1}')).toBe(EMPTY_QUEUE);
    expect(parseQueue(JSON.stringify([{ memberId: 'x' }, tick('m1', 'add', 't')]))).toHaveLength(1);
  });
});

describe('queue store', () => {
  beforeEach(() => localStorage.clear());

  it('persists the queue in localStorage and removes the key once empty', () => {
    updateTickQueue((q) => enqueueTick(q, tick('m1', 'add', 't1')));
    expect(JSON.parse(localStorage.getItem(TICK_QUEUE_KEY) ?? '[]')).toHaveLength(1);
    expect(readTickQueue()).toBe(readTickQueue()); // stable snapshot for useSyncExternalStore
    updateTickQueue(() => []);
    expect(localStorage.getItem(TICK_QUEUE_KEY)).toBeNull();
    expect(readTickQueue()).toBe(EMPTY_QUEUE);
  });
});
