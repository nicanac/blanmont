import { describe, it, expect, vi } from 'vitest';

// The pages only need their metadata here: stub what they read from Firebase.
const getTrace = vi.hoisted(() => vi.fn());
vi.mock('@/app/lib/firebase', () => ({
  getTrace,
  getTraces: vi.fn(async () => []),
  getTraceCatalogue: vi.fn(async () => []),
  getMembers: vi.fn(async () => []),
  getFeedbackForTrace: vi.fn(async () => []),
}));
vi.mock('@/app/lib/firebase/calendar', () => ({ getCalendarEvents: vi.fn(), getNextScheduledRide: vi.fn() }));
vi.mock('@/app/lib/firebase/attendance', () => ({ getAllAttendance: vi.fn() }));
vi.mock('@/app/lib/firebase/event-reviews', () => ({ getAllEventReviews: vi.fn() }));
vi.mock('@/app/lib/firebase/group-settings', () => ({ getCachedGroupSettings: vi.fn() }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsByEvent: vi.fn() }));
vi.mock('@/app/lib/weather', () => ({ getRideWeather: vi.fn() }));

import { metadata as calendarMetadata } from '@/app/calendrier/page';
import { metadata as clubMetadata } from '@/app/le-club/page';
import { metadata as tracesMetadata } from '@/app/traces/page';
import { generateMetadata as traceMetadata } from '@/app/traces/[id]/page';

/** The root layout appends "| CC Saint-Martin Blanmont" to a string title. */
describe('page titles (#313, WCAG 2.4.2)', () => {
  it('gives each public page its own title, starting with its H1', () => {
    expect(calendarMetadata.title).toBe('Calendrier des sorties');
    expect(clubMetadata.title).toBe('L’esprit du peloton');
    expect(tracesMetadata.title).toBe('Les parcours du peloton');
    const titles = [calendarMetadata.title, clubMetadata.title, tracesMetadata.title];
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('carries a description on the pages it titles', () => {
    for (const meta of [calendarMetadata, clubMetadata, tracesMetadata]) {
      expect(String(meta.description).length).toBeGreaterThan(40);
    }
  });

  it('titles a route page with the route name', async () => {
    getTrace.mockResolvedValueOnce({
      id: 'trace_01',
      name: 'Boucle de l’Orne et de la Thyle',
      distance: 72.4,
      elevation: 610,
    });
    const meta = await traceMetadata({ params: Promise.resolve({ id: 'trace_01' }) });
    expect(meta.title).toBe('Boucle de l’Orne et de la Thyle');
    // "72,4 km · 610 m D+", units glued to their figure.
    expect(String(meta.description)).toContain('72,4\u00a0km · 610\u00a0m\u00a0D+');
    expect(String(meta.description)).toContain('Boucle de l’Orne et de la Thyle\u00a0:');
  });

  it('titles an unknown route as missing', async () => {
    getTrace.mockResolvedValueOnce(null);
    const meta = await traceMetadata({ params: Promise.resolve({ id: 'nope' }) });
    expect(meta.title).toBe('Parcours introuvable');
  });
});
