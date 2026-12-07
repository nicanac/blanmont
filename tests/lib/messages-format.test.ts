import { describe, expect, it } from 'vitest';
import { formatDayHeading, formatMessageStamp, formatMessageTime, messageDay } from '@/app/lib/messages/format';

// 2026-12-07 10:30 in Brussels (UTC+1 in winter).
const now = new Date('2026-12-07T09:30:00Z');

describe('messaging dates (Brussels time)', () => {
  it('shows the hour today, the day this year, the year before', () => {
    expect(formatMessageStamp('2026-12-07T13:05:00Z', now)).toBe('14:05');
    expect(formatMessageStamp('2026-03-03T10:00:00Z', now)).toMatch(/^3 mars?\.?$/);
    expect(formatMessageStamp('2025-12-03T10:00:00Z', now)).toMatch(/2025$/);
    expect(formatMessageStamp('not a date', now)).toBe('');
  });

  it('puts a message sent at 23:30 UTC on the next Brussels day', () => {
    expect(messageDay('2026-12-06T23:30:00Z')).toBe('2026-12-07');
    expect(formatMessageTime('2026-12-06T23:30:00Z')).toBe('00:30');
  });

  it('names today and yesterday, then the full date', () => {
    expect(formatDayHeading('2026-12-07', now)).toBe('Aujourd’hui');
    expect(formatDayHeading('2026-12-06', now)).toBe('Hier');
    expect(formatDayHeading('2026-11-30', now)).toBe('Lundi 30 novembre 2026');
  });
});
