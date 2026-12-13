import { beforeEach, describe, expect, it, vi } from 'vitest';
import polylineCodec from '@mapbox/polyline';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as tracesModule from '@/app/lib/firebase/traces';
import { loadPlannerTraceAction, planRouteAction } from '@/app/admin/traces/planificateur/actions';
import type { Trace } from '@/app/types';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

const line: [number, number][] = [
  [50.62302, 4.64223],
  [50.63, 4.64223],
  [50.64, 4.64223],
];

describe('route planner actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin', isAdmin: true } as never);
  });

  it('need the traces section', async () => {
    const guard = vi.spyOn(adminAccessModule, 'requireSectionAccess').mockRejectedValue(new Error('Accès refusé'));
    await expect(planRouteAction({})).rejects.toThrow('Accès refusé');
    await expect(loadPlannerTraceAction('abc')).rejects.toThrow('Accès refusé');
    expect(guard).toHaveBeenCalledWith('traces');
  });

  it('answer a bad plan request with a French reason, without calling out', async () => {
    const network = vi.spyOn(globalThis, 'fetch');
    expect(await planRouteAction({ date: 'demain' })).toMatchObject({ ok: false });
    expect(network).not.toHaveBeenCalled();
  });

  it('refuse a trace id that is not one', async () => {
    const getTrace = vi.spyOn(tracesModule, 'getTrace');
    for (const id of [42, '', 'a/b', 'x'.repeat(300)]) {
      expect(await loadPlannerTraceAction(id)).toEqual({ ok: false, error: 'Parcours inconnu.' });
    }
    expect(getTrace).not.toHaveBeenCalled();
  });

  it('load a catalogue trace with its elevations along the line', async () => {
    vi.spyOn(tracesModule, 'getTrace').mockResolvedValue({
      id: 't1',
      name: 'Les Mazuis',
      distance: 2.2,
      elevation: 35,
      polyline: polylineCodec.encode(line),
      elevationProfile: [
        [0, 120],
        [2.2, 150],
      ],
    } as Trace);
    const res = await loadPlannerTraceAction('t1');
    expect(res).toMatchObject({ ok: true, name: 'Les Mazuis', ascentM: 35, distanceKm: 2.2 });
    if (!res.ok) return;
    expect(res.ele).toHaveLength(3);
    expect(res.ele?.[0]).toBe(120);
    expect(res.ele?.[2]).toBe(150);
  });

  it('say when a trace has no line', async () => {
    vi.spyOn(tracesModule, 'getTrace').mockResolvedValue({ id: 't2', name: 'Sans tracé', distance: 60 } as Trace);
    expect(await loadPlannerTraceAction('t2')).toEqual({ ok: false, error: 'Ce parcours n’a pas de tracé enregistré.' });
    vi.spyOn(tracesModule, 'getTrace').mockResolvedValue(null);
    expect(await loadPlannerTraceAction('gone')).toEqual({ ok: false, error: 'Ce parcours n’existe plus dans le catalogue.' });
  });
});
