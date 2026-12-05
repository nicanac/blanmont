// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { eventsSeasonMonths } from '@/app/admin/events/components/events-season';
import EventsSeasonGrid from '@/app/admin/events/components/EventsSeasonGrid';
import type { CalendarEvent } from '@/app/types';

const ride = (id: string, isoDate: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  isoDate,
  location: `Lieu ${id}`,
  distances: '',
  departure: '',
  address: '',
  remarks: '',
  alternative: '',
  group: '',
  ...extra,
});

const events = [
  ride('feb-linked', '2026-02-14', { gpxUrl: 'https://example.org/a.gpx' }),
  ride('feb-past', '2026-02-07'),
  ride('dec-open', '2026-12-12'),
  ride('dec-linked', '2026-12-05', { extraTraces: [{ gpxUrl: 'https://example.org/b.gpx' }] }),
  ride('other-year', '2025-12-13'),
];

describe('/admin/events season months', () => {
  const months = eventsSeasonMonths(events, 2026, '2026-12-05');

  it('gives twelve months, rides of the year only, in date order', () => {
    expect(months).toHaveLength(12);
    expect(months[1].ticks.map((t) => t.id)).toEqual(['feb-past', 'feb-linked']);
    expect(months[11].ticks.map((t) => t.id)).toEqual(['dec-linked', 'dec-open']);
    expect(months.flatMap((m) => m.ticks).some((t) => t.id === 'other-year')).toBe(false);
  });

  it('marks trace coverage: linked, GPX to link (to come, today included), past without trace', () => {
    expect(months[1].ticks.map((t) => t.state)).toEqual(['past', 'linked']);
    expect(months[11].ticks.map((t) => t.state)).toEqual(['linked', 'to-link']);
    expect(months[11].toLink).toBe(1);
    expect(eventsSeasonMonths([ride('today', '2026-12-05')], 2026, '2026-12-05')[11].toLink).toBe(
      1
    );
  });

  it('draws each ride as a link to its editor, named with its coverage', () => {
    render(<EventsSeasonGrid months={months} currentMonth={12} />);
    const open = screen.getByRole('link', { name: /Lieu dec-open : GPX à lier/ });
    expect(open).toHaveAttribute('href', '/admin/events/dec-open/edit');
    expect(
      screen.getByRole('link', { name: /Lieu feb-past : passée sans trace/ })
    ).toBeInTheDocument();
    expect(screen.getByText('1 GPX à lier')).toBeInTheDocument();
    expect(screen.getByText('Décembre').closest('li')).toHaveAttribute('aria-current', 'date');
  });
});
