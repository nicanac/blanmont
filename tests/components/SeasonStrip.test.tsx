/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { seasonWeeks } from '@/app/components/home/seasonWeeks';
import SeasonStrip from '@/app/components/home/SeasonStrip';
import { projectToSheet } from '@/app/components/carte/territory';
import { sheetRoutePath } from '@/app/components/carte/SheetRoute';

const events = [
  { isoDate: '2026-03-07' }, // Sat, week of Mon 2 March
  { isoDate: '2026-03-08' }, // Sun, same week
  { isoDate: '2026-11-28' },
  { isoDate: '2026-12-05' },
  { isoDate: '2026-12-12' },
  { isoDate: '2025-12-13' }, // another season
];

describe('home season strip (52 weeks)', () => {
  const weeks = seasonWeeks(events, 2026, '2026-12-04');

  it('has one cell per week of the year, Monday first', () => {
    // 1 January 2026 is a Thursday: week 0 starts Monday 29 December 2025.
    expect(weeks).toHaveLength(53);
    expect(weeks[0].monday).toBe('2025-12-29');
    expect(weeks[0].month).toBe(0);
    expect(weeks[52].monday).toBe('2026-12-28');
  });

  it('marks ridden, next, planned and empty weeks, and this week', () => {
    const byMonday = Object.fromEntries(weeks.map((w) => [w.monday, w]));
    expect(byMonday['2026-03-02']).toMatchObject({ state: 'done', rides: 2 });
    expect(byMonday['2026-11-23'].state).toBe('done');
    expect(byMonday['2026-11-30']).toMatchObject({ state: 'next', current: true });
    expect(byMonday['2026-12-07'].state).toBe('planned');
    expect(byMonday['2026-12-14'].state).toBe('none');
    expect(weeks.filter((w) => w.current)).toHaveLength(1);
  });

  it('sums the season up for screen readers and letters the months', () => {
    render(<SeasonStrip year={2026} weeks={weeks} />);
    expect(screen.getByRole('img', { name: 'Saison 2026 : 2 semaines roulées, 2 à venir' })).toBeInTheDocument();
    expect(screen.getAllByText('déc.')).toHaveLength(1);
  });
});

describe('route on the territory sheet', () => {
  it('puts the departure at the sheet centre and 16 km east on its edge', () => {
    const centre = projectToSheet(50.62302, 4.64223);
    expect(centre.x).toBeCloseTo(50, 5);
    expect(centre.y).toBeCloseTo(50, 5);
    const east = projectToSheet(50.62302, 4.64223 + 16 / (111.32 * Math.cos((50.62302 * Math.PI) / 180)));
    expect(east.x).toBeCloseTo(100, 5);
  });

  it('turns an encoded polyline into sheet path data', () => {
    expect(sheetRoutePath('_ywsHagi[?_ibE')).toMatch(/^M\d+\.\d{2} \d+\.\d{2}L/);
    expect(sheetRoutePath('')).toBeNull();
  });
});
