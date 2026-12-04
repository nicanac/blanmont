/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  AttendanceStrip,
  CarreVertPodium,
  CompassRose,
  DeltaChip,
  RideCalendar,
  attendedIsoDates,
  comparableMonthIndex,
  groupRidesByMonth,
  monthlySeries,
  roseCounts,
  seasonDelta,
} from '@/app/admin/statistics/components/StatsVisuals';
import { decodeTraceLines } from '@/app/admin/statistics/components/StatsTracesMap';
import { seasonRideDates } from '@/app/components/carte/AttendanceStrip';
import type { MonthlyTimelinePoint, WeeklyTimelinePoint } from '@/app/lib/clubStatistics';
import type { Trace } from '@/app/types';

const months = (km: number[]): MonthlyTimelinePoint[] =>
  km.map((v, i) => ({
    monthIndex: i + 1,
    monthName: String(i),
    totalAttendance: v,
    eventCount: v ? 1 : 0,
    pelotonKm: v,
    pelotonElevation: 0,
  }));

const ride = (isoDate: string, count: number): WeeklyTimelinePoint => ({
  week: isoDate,
  count,
  isoDate,
  month: Number(isoDate.slice(5, 7)),
  distance: 80,
  elevation: 600,
  pelotonKm: count * 80,
});

describe('season comparison', () => {
  it('compares the running season with the same months of the previous one', () => {
    const current = months([100, 100, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const previous = months([100, 100, 50, 999, 999, 999, 999, 999, 999, 999, 999, 999]);
    expect(seasonDelta(current, previous, 'pelotonKm', 2)).toEqual({ current: 300, previous: 250, percent: 20 });
  });

  it('has no percentage when the previous season is empty', () => {
    expect(seasonDelta(months([10]), [], 'pelotonKm', 11).percent).toBeNull();
  });

  it('uses the current month for this season and December for past ones', () => {
    const now = new Date(2026, 3, 15);
    expect(comparableMonthIndex('2026', now)).toBe(3);
    expect(comparableMonthIndex('2025', now)).toBe(11);
  });

  it('cuts the sparkline series at the comparable month', () => {
    expect(monthlySeries(months([1, 2, 3, 4]), 'pelotonKm', 1)).toEqual([1, 2]);
  });

  it('prints the direction as an arrow and text, not colour alone', () => {
    render(<DeltaChip delta={{ current: 120, previous: 100, percent: 20 }} previousYear={2025} />);
    expect(screen.getByText(/vs 2025/)).toBeInTheDocument();
    expect(screen.getByText('▲')).toBeInTheDocument();
  });
});

describe('RideCalendar', () => {
  it('puts each ride in its month and totals the month', () => {
    const rides = [ride('2026-04-04', 12), ride('2026-04-11', 8), ride('2026-05-02', 5)];
    expect(groupRidesByMonth(rides)[3]).toHaveLength(2);
    render(<RideCalendar rides={rides} />);
    expect(screen.getByLabelText('avr. : 2 sorties, 20 présences')).toBeInTheDocument();
    expect(screen.getByLabelText('janv. : 0 sorties, 0 présences')).toBeInTheDocument();
  });
});

describe('CompassRose', () => {
  const distribution = [
    { direction: 'Nord (Dyle / Flandre)', count: 4 },
    { direction: 'Sud (Condroz / Meuse)', count: 2 },
    { direction: 'Centre (Brabant Wallon)', count: 1 },
  ];

  it('maps the regions onto the four cardinal petals and the centre', () => {
    const { petals, centre } = roseCounts(distribution);
    expect(petals.map((p) => [p.key, p.count])).toEqual([
      ['Nord', 4],
      ['Est', 0],
      ['Sud', 2],
      ['Ouest', 0],
    ]);
    expect(centre.count).toBe(1);
  });

  it('describes the rose for screen readers', () => {
    render(<CompassRose distribution={distribution} />);
    expect(screen.getByRole('img', { name: /Nord \(Dyle \/ Flandre\) 4/ })).toBeInTheDocument();
  });
});

describe('Carré Vert visuals', () => {
  it('reads display and ISO dates', () => {
    expect(attendedIsoDates(['4/4/2026', '2026-04-11'])).toEqual(new Set(['2026-04-04', '2026-04-11']));
  });

  it('fills one tick per ride attended', () => {
    render(<AttendanceStrip rideDates={['2026-04-04', '2026-04-11', '2026-04-18']} dates={['4/4/2026', '18/4/2026']} />);
    expect(screen.getByRole('img', { name: 'Présent à 2 sorties sur 3' })).toBeInTheDocument();
  });

  it('lists the season rides once, in order, from every member', () => {
    expect(seasonRideDates([['18/4/2026', '2025-04-04'], ['2026-04-04', '2026-04-18']], 2026)).toEqual([
      '2026-04-04',
      '2026-04-18',
    ]);
  });

  it('stretches the ticks across the drawer at the md size', () => {
    render(<AttendanceStrip rideDates={['2026-04-04', '2026-04-11']} dates={['2026-04-11']} size="md" />);
    const strip = screen.getByRole('img', { name: 'Présent à 1 sortie sur 2' });
    expect(strip.className).toContain('w-full');
    expect(strip.children).toHaveLength(2);
  });

  it('shows the podium and hides it when nobody rode', () => {
    const podium = [
      { rank: 1, name: 'Laurent', rides: 30, percent: 90 },
      { rank: 2, name: 'Alice', rides: 25, percent: 75 },
    ];
    const { rerender } = render(<CarreVertPodium podium={podium} />);
    expect(screen.getByRole('list', { name: 'Podium du Carré Vert' })).toBeInTheDocument();
    expect(screen.getByText('Laurent')).toBeInTheDocument();
    rerender(<CarreVertPodium podium={[{ rank: 1, name: 'X', rides: 0, percent: 0 }]} />);
    expect(screen.queryByRole('list', { name: 'Podium du Carré Vert' })).not.toBeInTheDocument();
  });
});

describe('decodeTraceLines', () => {
  it('keeps decodable routes and skips missing or single-point ones', () => {
    const traces = [
      { id: 'a', polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' },
      { id: 'b' },
      { id: 'c', polyline: '_ibE_ibE' },
    ] as unknown as Trace[];
    const lines = decodeTraceLines(traces);
    expect(lines).toHaveLength(1);
    expect(lines[0][0]).toEqual([38.5, -120.2]);
  });
});
