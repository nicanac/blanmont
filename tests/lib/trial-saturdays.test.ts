import { describe, it, expect } from 'vitest';
import { nextSaturdays, saturdayLabel, trialSaturdays } from '@/app/lib/trial-saturdays';

describe('trial Saturdays for /rejoindre', () => {
  it('gives the next three Saturdays strictly after today', () => {
    expect(nextSaturdays('2026-12-05')).toEqual(['2026-12-12', '2026-12-19', '2026-12-26']); // a Saturday
    expect(nextSaturdays('2026-12-07')).toEqual(['2026-12-12', '2026-12-19', '2026-12-26']); // a Monday
    expect(nextSaturdays('2026-12-31', 2)).toEqual(['2027-01-02', '2027-01-09']);
    expect(nextSaturdays('pas une date')).toEqual([]);
  });

  it('labels a Saturday in French', () => {
    expect(saturdayLabel('2026-12-12')).toMatch(/^sam\.? 12 déc\.?$/);
  });

  it('takes the departure from the season of that Saturday', () => {
    const [winter] = trialSaturdays(['2026-12-12']);
    expect(winter).toMatchObject({ departure: '13h00', meeting: '12h45', ride: null, wind: null, riders: null });
    const [summer] = trialSaturdays(['2026-07-11']);
    expect(summer.departure).toBe('8h30');
  });

  it('adds the planned ride, the wind and the poll count only for the days they cover', () => {
    const days = trialSaturdays(['2026-12-12', '2026-12-19'], {
      events: [{ isoDate: '2026-12-19', location: 'Boucle de Perwez', distances: '75 km', departure: '13h00' }],
      wind: { '2026-12-12': { cardinal: 'SO', kmh: 18 } },
      poll: { weekendIsoDate: '2026-12-12', saturdayRiders: 9 },
    });
    expect(days[0]).toMatchObject({ wind: { cardinal: 'SO', kmh: 18 }, riders: 9, ride: null });
    expect(days[1]).toMatchObject({ wind: null, riders: null, ride: { location: 'Boucle de Perwez', distances: '75 km' } });
  });
});
