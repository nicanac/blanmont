// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CalendarEvent } from '@/app/types';

// Two points around Blanmont (encoded polyline, precision 5), as in the kit test.
const LINE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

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

const catalogue = vi.fn();
vi.mock('@/app/lib/firebase/calendar', () => ({
  getCalendarEvents: async () => [
    ride('linked', '2999-06-12', { traceId: 't1', gpxUrl: 'https://example.org/a.gpx' }),
    ride('open', '2999-06-19'),
  ],
}));
vi.mock('@/app/lib/firebase/traces', () => ({ getTraceCatalogue: () => catalogue() }));
vi.mock('@/app/admin/events/components/EventsHeader', () => ({ default: () => null }));
vi.mock('@/app/admin/events/components/DeleteEventButton', () => ({ default: () => null }));

afterEach(() => catalogue.mockReset());

/** Route thumbnails of the ledger (64 × 48 drawings). */
const thumbs = (root: HTMLElement): Element[] =>
  Array.from(root.querySelectorAll('svg')).filter(
    (svg) => svg.getAttribute('viewBox') === '0 0 64 48'
  );

describe('/admin/events route thumbnails', () => {
  it('draws the catalogue route of a ride that follows one, and only that one', async () => {
    catalogue.mockResolvedValue({
      traces: [{ id: 't1', name: 'Boucle de Perwez', polyline: LINE }],
      failed: false,
    });
    const { default: AdminEventsPage } = await import('@/app/admin/events/page');
    const { container } = render(await AdminEventsPage());
    expect(screen.getByText('Lieu linked')).toBeInTheDocument();
    // One thumbnail: the ride with a catalogue trace. It is decorative (the place is printed beside it).
    const drawn = thumbs(container);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toHaveAttribute('aria-hidden', 'true');
  });

  it('keeps the rides list when the catalogue cannot be read', async () => {
    catalogue.mockRejectedValue(new Error('down'));
    const { default: AdminEventsPage } = await import('@/app/admin/events/page');
    const { container } = render(await AdminEventsPage());
    expect(screen.getByText('Lieu open')).toBeInTheDocument();
    expect(thumbs(container)).toHaveLength(0);
  });
});
