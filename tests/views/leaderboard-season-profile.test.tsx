/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import LeaderboardView from '@/app/leaderboard/LeaderboardView';
import { attendanceRow, monthTicks, profileSummary, rideAttendance } from '@/app/leaderboard/season-profile';

vi.mock('next/link', () => ({
  default: ({ children, href, prefetch: _prefetch, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('season profile data (app/leaderboard/season-profile.ts)', () => {
  const rides = ['2026-03-28', '2026-04-04', '2026-04-11'];

  it('counts the riders present at each ride, display or ISO dates alike', () => {
    const entries = [
      { dates: ['2026-03-28', '2026-04-04'] },
      { dates: ['4/4/2026'] },
      { dates: ['2025-04-04'] }, // another season: not counted
    ];
    expect(rideAttendance(entries, rides)).toEqual([1, 2, 0]);
  });

  it('aligns a rider row with the rides, column for column', () => {
    expect(attendanceRow(['2026-04-11', '2026-03-28'], rides)).toEqual([true, false, true]);
  });

  it('puts a month label under the first ride of each month', () => {
    expect(monthTicks(rides)).toEqual([
      { index: 0, label: 'mars' },
      { index: 1, label: 'avr.' },
    ]);
  });

  it('summarises the average and the first ride with the highest turnout', () => {
    expect(profileSummary([4, 9, 9, 2])).toEqual({ average: 6, peak: { count: 9, index: 1 } });
    expect(profileSummary([])).toEqual({ average: 0, peak: null });
  });
});

describe('season profile and matrix on /leaderboard', () => {
  const entries = [
    { id: 'a', name: 'Anne', group: 'A', rides: 3, dates: ['2026-04-04', '2026-04-11', '2026-04-18'] },
    { id: 'b', name: 'Bruno', group: 'A', rides: 2, dates: ['2026-04-04', '2026-04-11'] },
    { id: 'c', name: 'Cécile', group: 'B', rides: 1, dates: ['2026-04-04'] },
    { id: 'd', name: 'David', group: 'B', rides: 1, dates: ['2026-04-04'] },
  ];
  const events = [{ id: 'ev-11', isoDate: '2026-04-11', location: 'Villers-la-Ville', distances: '92' } as any];

  const renderView = () =>
    render(
      <LeaderboardView
        entries={entries}
        events={events}
        totalPossibleRides={3}
        selectedYear={2026}
        availableYears={[2026]}
        isHallOfFame={false}
        hallOfFame={[]}
        isAuthenticated={true}
      />
    );

  it('starts on the latest ride and reads another ride when it is chosen', () => {
    renderView();
    const slider = screen.getByRole('slider', { name: 'Choisir une sortie de la saison' });

    // Latest ride (18 April): one rider present.
    expect(slider).toHaveValue('2');
    expect(slider).toHaveAttribute('aria-valuetext', 'Sortie du sam. 18 avr. : 1 cycliste');

    fireEvent.change(slider, { target: { value: '1' } });
    expect(slider).toHaveAttribute('aria-valuetext', 'Sortie du sam. 11 avr., Villers-la-Ville : 2 cyclistes');
    expect(screen.getByText('Villers-la-Ville', { selector: 'dd' })).toHaveTextContent('Villers-la-Ville · 92 km');
    expect(screen.getByRole('link', { name: 'Ouvrir dans le calendrier' })).toHaveAttribute(
      'href',
      '/calendrier?date=2026-04-11&event=ev-11'
    );
  });

  it('jumps to the ride with the record turnout', () => {
    renderView();
    fireEvent.click(screen.getByRole('button', { name: /^Record : 4 cyclistes le sam\. 4 avr\./ }));
    expect(screen.getByRole('slider')).toHaveValue('0');
  });

  it('lists every ranked rider with a real button and the podium squares on every row', () => {
    renderView();
    const table = screen.getByRole('table', { name: /Classement complet du Carré Vert 2026/ });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(4);
    // The row is not a fake button: the name is a native button inside a row header.
    expect(rows[0]).not.toHaveAttribute('role', 'button');
    const anne = within(rows[0]).getByRole('button', { name: /Voir les présences de Anne, rang 1/ });
    expect(anne.tagName).toBe('BUTTON');
    // Every row, not only the podium, carries the Carré Vert squares: one per eligible ride.
    rows.forEach((row, i) => {
      const strip = within(row).getByRole('img', { name: `${entries[i].rides} sortie${entries[i].rides > 1 ? 's' : ''} sur 3` });
      const squares = Array.from(strip.children);
      expect(squares).toHaveLength(3);
      expect(squares.filter((sq) => sq.className.includes('bg-vert'))).toHaveLength(entries[i].rides);
    });

    fireEvent.click(within(rows[1]).getByRole('button'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
