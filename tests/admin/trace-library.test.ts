import { describe, expect, it } from 'vitest';
import { filterTraceRows, toTraceLibraryRow } from '@/app/admin/traces/components/trace-library';
import type { Trace } from '@/app/types';

const trace = (over: Partial<Trace>): Trace =>
  ({ id: 'x', name: 'X', distance: 0, surface: '', quality: 0, description: '', ...over }) as Trace;

describe('toTraceLibraryRow', () => {
  it('keeps what the list shows and maps status and terrain to French', () => {
    expect(
      toTraceLibraryRow(trace({ id: 't', name: ' Blanmont Namur ', start: 'Blanmont', end: 'Namur', distance: 87, elevation: 508, surfaceType: 'gravel', status: 'In Progress' }))
    ).toEqual({ id: 't', name: 'Blanmont Namur', route: 'Blanmont → Namur', distanceKm: 87, elevationM: 508, terrain: 'Gravier', status: 'progress' });
  });

  it('reads old records: no name, zero distance, unknown status, legacy surface', () => {
    const row = toTraceLibraryRow(trace({ name: '', distance: 0, surface: 'Road', status: 'Whatever', start: 'Blanmont' }));
    expect(row).toMatchObject({ name: 'Parcours sans nom', route: 'Blanmont', distanceKm: null, elevationM: null, terrain: 'Route', status: 'unknown' });
  });
});

describe('filterTraceRows', () => {
  const rows = [
    toTraceLibraryRow(trace({ id: 'a', name: 'Boucle d’Écaussinnes', start: 'Blanmont', end: 'Blanmont' })),
    toTraceLibraryRow(trace({ id: 'b', name: 'Blanmont Namur', start: 'Blanmont', end: 'Namur' })),
  ];

  it('returns every row for an empty query', () => {
    expect(filterTraceRows(rows, '  ')).toHaveLength(2);
  });

  it('matches every word in the name or the places, without accents', () => {
    expect(filterTraceRows(rows, 'ECAUS').map((r) => r.id)).toEqual(['a']);
    expect(filterTraceRows(rows, 'blanmont namur').map((r) => r.id)).toEqual(['b']);
    expect(filterTraceRows(rows, 'namur ecaus')).toEqual([]);
  });
});
