/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import SeasonTimetable from '@/app/components/home/SeasonTimetable';
import type { CalendarEvent } from '@/app/types';

const sampleEvents: CalendarEvent[] = [
  {
    remarks: '',
    alternative: '',
    group: '',
    id: 'event-1',
    isoDate: '2026-09-26',
    departure: '08h30',
    location: 'Blanmont',
    distances: '75 / 85 km',
    address: 'Place de la Féchère, 1450 Chastre',
  },
  {
    address: '',
    remarks: '',
    alternative: '',
    group: '',
    id: 'event-2',
    isoDate: '2026-09-27',
    departure: '09h00',
    location: 'Villers-la-Ville',
    distances: '65 km',
    gpxUrl: 'https://example.com/route.gpx',
  },
];

describe('SeasonTimetable Component (app/components/home/SeasonTimetable.tsx)', () => {
  it('returns null if there are no upcoming events', () => {
    const { container } = render(<SeasonTimetable events={[]} totalThisSeason={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders section title, season count, and event rows', () => {
    render(<SeasonTimetable events={sampleEvents} totalThisSeason={42} />);

    expect(
      screen.getByRole('heading', { level: 2, name: /Les prochaines sorties/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/42 sorties au programme cette saison/i)).toBeInTheDocument();

    expect(screen.getByText('Blanmont')).toBeInTheDocument();
    expect(screen.getByText('Villers-la-Ville')).toBeInTheDocument();
    expect(screen.getAllByText('75 / 85 km').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('08h30')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Tout le calendrier/i })).toHaveAttribute(
      'href',
      '/calendrier'
    );
  });

  it('keeps the month with the day in the date cell, not beside the place (#346)', () => {
    const { container } = render(<SeasonTimetable events={sampleEvents} totalThisSeason={2} />);
    const first = container.querySelector('li a')!;
    const dateCell = first.firstElementChild as HTMLElement;
    expect(dateCell.textContent).toMatch(/26\s*sept/i);
    // The month cell is visible on phones too (no `hidden`).
    const month = dateCell.lastElementChild as HTMLElement;
    expect(month.className.split(' ')).not.toContain('hidden');
    expect(first.textContent).not.toContain('Blanmont · ');
  });
});
