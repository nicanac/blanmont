import { describe, expect, it } from 'vitest';
import { rideRoutes } from '@/app/calendrier/ride-routes';

describe('rideRoutes', () => {
  it('keeps only the catalogue traces a ride follows that have a polyline', () => {
    const routes = rideRoutes(
      [{ traceId: 't-perwez' }, { traceId: 't-nopoly' }, { traceId: undefined }, { traceId: 't-perwez' }],
      [
        { id: 't-perwez', name: 'Boucle de Perwez', polyline: ' abc ' },
        { id: 't-nopoly', name: 'Sans tracé', polyline: '' },
        { id: 't-other', name: 'Pas au calendrier', polyline: 'xyz' },
      ]
    );
    expect(routes).toEqual({ 't-perwez': { name: 'Boucle de Perwez', polyline: 'abc' } });
  });

  it('is empty without a catalogue', () => {
    expect(rideRoutes([{ traceId: 't-perwez' }], [])).toEqual({});
  });
});
