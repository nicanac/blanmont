// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CarreVertSeasonGrid from '@/app/admin/carre-vert/components/CarreVertSeasonGrid';
import type { CalendarEvent } from '@/app/types';

const ride = (id: string, isoDate: string, location: string): CalendarEvent => ({
  id,
  isoDate,
  location,
  distances: '',
  departure: '',
  address: '',
  remarks: '',
  alternative: '',
  group: '',
});

const events = [ride('sat', '2026-03-07', 'Blanmont'), ride('wed', '2026-03-11', 'Perwez')];
const members = [
  { id: 'm1', name: 'Anne', group: 'A' },
  { id: 'm2', name: 'Bruno', group: 'B' },
];

function setup(onSelectEvent = vi.fn()) {
  render(
    <CarreVertSeasonGrid
      events={events}
      members={members}
      attendanceMap={{ sat: { m1: {} } }}
      today="2026-03-09"
      selectedEventId={null}
      onSelectEvent={onSelectEvent}
    />
  );
  return onSelectEvent;
}

describe('Carré Vert season grid (admin)', () => {
  it('is a table with a row per member and a reading per cell', () => {
    setup();
    expect(screen.getByRole('table', { name: /Présences de la saison 2026/ })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Anne' })).toBeInTheDocument();
    expect(screen.getByText('7 mars : présent')).toBeInTheDocument();
    expect(screen.getByText('11 mars : à venir')).toBeInTheDocument();
  });

  it('shows each member’s count against the annual maximum', () => {
    setup();
    const bar = screen.getByRole('progressbar', { name: 'Carrés de Anne' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '2');
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('hides members never present until the filter is lifted', () => {
    setup();
    expect(screen.queryByRole('rowheader', { name: 'Bruno' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Présents au moins une fois'));
    expect(screen.getByRole('rowheader', { name: 'Bruno' })).toBeInTheDocument();
  });

  it('opens a ride’s attendance sheet from its column head', () => {
    const onSelect = setup();
    fireEvent.click(screen.getByRole('button', { name: /11 mars, Perwez \(semaine\)/ }));
    expect(onSelect).toHaveBeenCalledWith('wed');
  });
});
