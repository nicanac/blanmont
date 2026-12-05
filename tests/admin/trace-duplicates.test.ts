import { describe, it, expect, vi, beforeEach } from 'vitest';
import polylineCodec from '@mapbox/polyline';
import { findSimilarTraces, normalizeTraceName, polylineStart } from '@/app/features/admin/trace-duplicates';

vi.mock('@/app/lib/auth/admin-access', () => ({ requireSectionAccess: vi.fn() }));
vi.mock('@/app/lib/firebase/traces', () => ({ getTraces: vi.fn() }));
vi.mock('@/app/lib/trace-link-prefill', () => ({ prefillTraceFromLink: vi.fn() }));
vi.mock('@/app/import/strava/actions', () => ({ getStravaAuthLink: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: vi.fn() }));

import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { getTraces } from '@/app/lib/firebase/traces';
import { findSimilarTracesAction } from '@/app/admin/add-trace/actions';

const BLANMONT: [number, number] = [50.6231, 4.6422];
const line = (start: [number, number]): string => polylineCodec.encode([start, [start[0] + 0.05, start[1] + 0.05]]);

const catalogue = [
  { id: 'a', name: 'La Boucle de Perwez', distance: 82, polyline: line(BLANMONT) },
  { id: 'b', name: 'Vers le Cauberg', distance: 210, startCoords: BLANMONT },
  { id: 'c', name: 'Tirlemont', distance: 104.5, startCoords: [50.8, 4.9] as [number, number] },
];

describe('findSimilarTraces', () => {
  it('matches names regardless of accents, case and punctuation', () => {
    expect(normalizeTraceName('  La Boucle-de PERWEZ ! ')).toBe('la boucle de perwez');
    expect(normalizeTraceName('Écaussinnes')).toBe('ecaussinnes');
    expect(findSimilarTraces({ name: 'la boucle de perwez' }, catalogue)).toEqual([
      { id: 'a', name: 'La Boucle de Perwez', distanceKm: 82, reason: 'name' },
    ]);
  });

  it('matches the same departure with nearly the same length (3 % or 1 km)', () => {
    const near: [number, number] = [50.6251, 4.6422]; // about 220 m north
    expect(findSimilarTraces({ name: 'Nouveau', distanceKm: 83, start: near }, catalogue).map((t) => t.id)).toEqual(['a']);
    expect(findSimilarTraces({ name: 'Nouveau', distanceKm: 205, start: near }, catalogue).map((t) => t.id)).toEqual(['b']);
    // Too long, or too far from the departure: no match.
    expect(findSimilarTraces({ name: 'Nouveau', distanceKm: 95, start: near }, catalogue)).toEqual([]);
    expect(findSimilarTraces({ name: 'Nouveau', distanceKm: 82, start: [50.7, 4.7] }, catalogue)).toEqual([]);
  });

  it('ignores names too short to mean anything, and undecodable polylines', () => {
    expect(findSimilarTraces({ name: 'A' }, [{ id: 'x', name: 'a', distance: 10 }])).toEqual([]);
    expect(polylineStart('')).toBeNull();
    expect(polylineStart(line(BLANMONT))).toEqual(BLANMONT);
  });
});

describe('findSimilarTracesAction', () => {
  beforeEach(() => {
    vi.mocked(requireSectionAccess).mockReset();
    vi.mocked(getTraces).mockReset();
    vi.mocked(getTraces).mockResolvedValue(catalogue as never);
  });

  it('is limited to the Traces section and reads the catalogue', async () => {
    vi.mocked(requireSectionAccess).mockRejectedValueOnce(new Error('Accès refusé'));
    await expect(findSimilarTracesAction({ name: 'Tirlemont' })).rejects.toThrow('Accès refusé');
    expect(requireSectionAccess).toHaveBeenCalledWith('traces');

    expect(await findSimilarTracesAction({ name: 'Tirlemont' })).toEqual([
      { id: 'c', name: 'Tirlemont', distanceKm: 104.5, reason: 'name' },
    ]);
  });

  it('answers nothing for malformed input', async () => {
    expect(await findSimilarTracesAction(null)).toEqual([]);
    expect(await findSimilarTracesAction({ start: [999, 4] })).toEqual([]);
    expect(getTraces).not.toHaveBeenCalled();
  });
});
