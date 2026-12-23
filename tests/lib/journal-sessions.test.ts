import { describe, expect, it } from 'vitest';
import { elapsed, splitSessions } from '@/app/lib/logging/sessions';
import type { ActivityLog } from '@/app/types/logging';

const at = (iso: string): ActivityLog => ({ id: iso, timestamp: iso, timestampMs: Date.parse(iso) }) as ActivityLog;

describe('splitSessions', () => {
  it('starts a new session after half an hour without an event', () => {
    const sessions = splitSessions([
      at('2026-12-22T18:00:00Z'),
      at('2026-12-20T09:20:00Z'),
      at('2026-12-20T09:00:00Z'),
      at('2026-12-20T09:50:00Z'),
      at('2026-12-20T10:20:01Z'),
    ]);
    expect(sessions.map((s) => s.map((l) => l.id.slice(8, 16)))).toEqual([
      ['20T09:00', '20T09:20', '20T09:50'],
      ['20T10:20'],
      ['22T18:00'],
    ]);
  });

  it('has no session without events', () => {
    expect(splitSessions([])).toEqual([]);
  });
});

describe('elapsed', () => {
  it('reads in seconds, minutes, then hours', () => {
    expect(elapsed(45_000)).toBe('45 s');
    expect(elapsed(12 * 60_000 + 5_000)).toBe('12 min 05 s');
    expect(elapsed(80 * 60_000)).toBe('1 h 20 min');
  });
});
