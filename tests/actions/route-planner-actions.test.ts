import { beforeEach, describe, expect, it, vi } from 'vitest';
import polylineCodec from '@mapbox/polyline';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as tracesModule from '@/app/lib/firebase/traces';
import { loadPlannerTraceAction, planRouteAction, routeLegAction, savePlannerTraceAction } from '@/app/admin/traces/planificateur/actions';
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
    await expect(routeLegAction({})).rejects.toThrow('Accès refusé');
    await expect(savePlannerTraceAction({})).rejects.toThrow('Accès refusé');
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

  describe('savePlannerTraceAction', () => {
    const stop = { id: 'node/12', kind: 'cafe', name: 'Chez Léa', lat: 50.63, lon: 4.64 };
    const stored = { id: 't1', name: 'Les Mazuis', distance: 60, direction: 'Nord', polyline: polylineCodec.encode(line) } as Trace;

    it('saves the stops alone when the line was not edited', async () => {
      vi.spyOn(tracesModule, 'getTrace').mockResolvedValue(stored);
      const update = vi.spyOn(tracesModule, 'updateTrace').mockResolvedValue({ success: true });
      expect(await savePlannerTraceAction({ id: 't1', keyPoints: [stop] })).toEqual({ ok: true });
      expect(update).toHaveBeenCalledWith('t1', { keyPoints: [stop] });
    });

    it('saves an edited line with its figures, marks it and keeps the direction', async () => {
      vi.spyOn(tracesModule, 'getTrace').mockResolvedValue(stored);
      const update = vi.spyOn(tracesModule, 'updateTrace').mockResolvedValue({ success: true });
      const edited = { polyline: polylineCodec.encode([...line, [50.65, 4.65]]), distance: 61.2, elevation: 410, elevationProfile: null };
      expect(await savePlannerTraceAction({ id: 't1', keyPoints: [], line: edited })).toEqual({ ok: true });
      expect(update.mock.calls[0][1]).toMatchObject({ ...edited, keyPoints: [], direction: 'Nord', lineEditedAt: expect.stringMatching(/^\d{4}-/) });
    });

    it('writes nothing for a bad stop, a bad id or a trace that is gone', async () => {
      vi.spyOn(tracesModule, 'getTrace').mockResolvedValue(null);
      const update = vi.spyOn(tracesModule, 'updateTrace');
      expect(await savePlannerTraceAction({ id: 't1', keyPoints: [{ ...stop, name: ' ' }] })).toMatchObject({ ok: false });
      expect(await savePlannerTraceAction({ id: 'a/b', keyPoints: [] })).toMatchObject({ ok: false });
      expect(await savePlannerTraceAction({ id: 't1', keyPoints: [stop] })).toEqual({ ok: false, error: 'Ce parcours n’existe plus dans le catalogue.' });
      expect(update).not.toHaveBeenCalled();
    });
  });

  it('say when a trace has no line', async () => {
    vi.spyOn(tracesModule, 'getTrace').mockResolvedValue({ id: 't2', name: 'Sans tracé', distance: 60 } as Trace);
    expect(await loadPlannerTraceAction('t2')).toEqual({ ok: false, error: 'Ce parcours n’a pas de tracé enregistré.' });
    vi.spyOn(tracesModule, 'getTrace').mockResolvedValue(null);
    expect(await loadPlannerTraceAction('gone')).toEqual({ ok: false, error: 'Ce parcours n’existe plus dans le catalogue.' });
  });
});
