import { describe, it, expect } from 'vitest';
import { traceForGroup, traceKey } from '@/app/lib/poll-traces';
import type { WeekendTrace } from '@/app/lib/poll-share';

const trace = (label: string, index = 0): WeekendTrace => ({
  eventId: 'evt-sat',
  index,
  label,
  isoDate: '2026-11-28',
  url: `https://example.org/${index}.gpx`,
});

describe('traceKey', () => {
  it('joins the ride and the position of the trace', () => {
    expect(traceKey({ eventId: 'evt-sat', index: 2 })).toBe('evt-sat-2');
  });
});

describe('traceForGroup', () => {
  const traces = [trace('GR1 · 110 km', 0), trace('GR2− · 85 km', 1), trace('Trace 3', 2)];

  it('finds the trace labelled for the group, ignoring case and the distance suffix', () => {
    expect(traceForGroup(traces, ['GR1'])).toBe(traces[0]);
    expect(traceForGroup(traces, ['gr2'])).toBe(traces[1]);
  });

  it('does not match a longer group code', () => {
    expect(traceForGroup([trace('GR10')], ['GR1'])).toBeNull();
    expect(traceForGroup([trace('GR1+')], ['GR1'])).not.toBeNull();
  });

  it('ignores the "Groupe " prefix on either side', () => {
    expect(traceForGroup([trace('VTT')], ['Groupe VTT'])).not.toBeNull();
    expect(traceForGroup([trace('Groupe VTT · 45 km')], ['VTT'])).not.toBeNull();
  });

  it('matches any of the names given for the group', () => {
    expect(traceForGroup(traces, ['Groupe A', 'GR2'])).toBe(traces[1]);
  });

  it('returns null for a group without trace, an unlabelled trace or no name', () => {
    expect(traceForGroup(traces, ['GR3'])).toBeNull();
    expect(traceForGroup([trace('')], ['GR1'])).toBeNull();
    expect(traceForGroup(traces, [])).toBeNull();
    expect(traceForGroup(traces, ['  '])).toBeNull();
  });

  it('keeps the first trace when several carry the group', () => {
    const two = [trace('GR1 · 110 km', 0), trace('GR1 · 95 km', 1)];
    expect(traceForGroup(two, ['GR1'])).toBe(two[0]);
  });
});
