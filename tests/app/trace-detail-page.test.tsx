/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

const getTrace = vi.hoisted(() => vi.fn());
const getMembers = vi.hoisted(() => vi.fn(async (): Promise<unknown[]> => []));
const getFeedbackForTrace = vi.hoisted(() => vi.fn(async (): Promise<unknown[]> => []));
const getCalendarEvents = vi.hoisted(() => vi.fn(async (): Promise<unknown[]> => []));
const getPhotoAlbums = vi.hoisted(() => vi.fn(async (): Promise<unknown[]> => []));
const feedbackListSpy = vi.hoisted(() => vi.fn());
const routeSpy = vi.hoisted(() => vi.fn());
vi.mock('@/app/lib/firebase', () => ({
  getTrace,
  getTraces: vi.fn(async () => []),
  getMembers,
  getFeedbackForTrace,
  getCalendarEvents,
  getPhotoAlbums,
}));
vi.mock('@/app/lib/weather', () => ({
  getRideWeather: vi.fn(async () => null),
  fetchWindAlong: vi.fn(async () => null),
}));
// React Bits only animates: the sections under them are what is under test.
vi.mock('@/app/components/reactbits/AnimatedContent', () => ({
  default: ({ children, distance: _d, duration: _du, stagger: _s, threshold: _t, direction: _di, reverse: _r, ...props }: any) => (
    <div {...props}>{children}</div>
  ),
}));
vi.mock('@/app/components/reactbits/CountUp', () => ({ default: ({ to }: { to: number }) => <span>{to}</span> }));
vi.mock('@/app/components/reactbits/BounceCards', () => ({ default: () => <div data-testid="fan" /> }));
vi.mock('next/navigation', async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _f, unoptimized: _u, priority: _p, ...props }: any) => <img src={src} alt={alt} {...props} />,
}));
// Client islands that read the session or load Leaflet: the page structure is what is under test.
vi.mock('@/app/features/traces/components/TraceInteractiveRoute', () => ({
  default: (props: unknown) => {
    routeSpy(props);
    return <div data-testid="route" />;
  },
}));
vi.mock('@/app/features/traces/components/TraceSharePanel', () => ({ default: () => null }));
vi.mock('@/app/features/traces/components/BackToCatalogue', () => ({ default: () => null }));
vi.mock('@/app/traces/[id]/FeedbackForm', () => ({ default: () => <form aria-label="Avis" /> }));
vi.mock('@/app/traces/[id]/FeedbackList', () => ({
  default: (props: unknown) => {
    feedbackListSpy(props);
    return <p>Aucun avis pour l’instant.</p>;
  },
}));
vi.mock('@/app/traces/[id]/AdminTraceTools', () => ({ default: () => null }));

import TraceDetailPage from '@/app/traces/[id]/page';

// A route with a stored GPX link only (no polyline, no inline GPX), like trace_01 in the audit.
const trace = {
  id: 'trace_01',
  name: 'Boucle de l’Orne et de la Thyle',
  distance: 72.4,
  elevation: 610,
  description: 'Une boucle roulante au sud de Blanmont.',
  gpxUrl: 'https://files.cc-blanmont.be/trace_01.gpx',
  mapUrl: 'https://www.komoot.com/tour/123456',
};

/** Renders the sheet and lets its streamed parts (rides, albums, reviews) settle. */
async function renderPage(): Promise<void> {
  getTrace.mockResolvedValue(trace);
  const page = await TraceDetailPage({ params: Promise.resolve({ id: 'trace_01' }) });
  // Suspense with use() commits only inside an async act.
  await act(async () => {
    render(page);
  });
}

describe('Route sheet page (#315)', () => {
  it('offers the GPX download from a stored gpxUrl', async () => {
    await renderPage();
    const link = screen.getByRole('link', { name: /Télécharger le GPX/i });
    expect(link).toHaveAttribute('href', '/api/traces/trace_01/gpx');
  });

  it('prints the description and the map link once', async () => {
    await renderPage();
    expect(screen.getAllByText(trace.description)).toHaveLength(1);
    const mapLinks = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('komoot.com'));
    expect(mapLinks).toHaveLength(1);
  });

  it('keeps the heading order h1 then h2 with no level skipped', async () => {
    await renderPage();
    const levels = screen.getAllByRole('heading').map((h) => Number(h.tagName.slice(1)));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Boucle de l’Orne et de la Thyle');
    levels.reduce((previous, level) => {
      expect(level).toBeLessThanOrEqual(previous + 1);
      return level;
    }, 0);
  });
});

describe('Route sheet: rides and albums', () => {
  const ride = (id: string, isoDate: string, over: Record<string, unknown> = {}) => ({
    id,
    isoDate,
    location: 'Blanmont',
    distances: '',
    departure: '8h30',
    address: '',
    remarks: '',
    alternative: '',
    group: 'Groupe A',
    traceId: 'trace_01',
    gpxUrl: trace.gpxUrl,
    ...over,
  });

  it('lists the calendar rides of the trace, each opening the calendar', async () => {
    getCalendarEvents.mockResolvedValueOnce([
      ride('e_past', '2025-04-12', { location: 'Église de Blanmont' }),
      ride('e_next', '2099-05-02', { location: 'Place de Chastre' }),
      ride('e_other', '2025-05-02', { traceId: 'trace_99' }),
    ]);
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Au calendrier du club' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Prochain départ' })).toBeInTheDocument();
    const calendarLinks = screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
      .filter((href) => href?.startsWith('/calendrier'));
    expect(calendarLinks).toEqual(['/calendrier?event=e_next', '/calendrier?event=e_past']);
  });

  it('says so when no ride of the calendar is linked to the trace', async () => {
    await renderPage();
    expect(screen.getByText(/Aucune sortie du calendrier du club n’est liée à ce parcours/)).toBeInTheDocument();
  });

  it('shows the albums of its rides and suggests albums from the same place', async () => {
    getCalendarEvents.mockResolvedValueOnce([ride('e_past', '2025-04-12')]);
    getPhotoAlbums.mockResolvedValueOnce([
      { id: 'alb_ride', title: 'Sortie d’avril', description: '', year: 2025, category: 'Sorties', coverUrl: 'https://x/c.jpg', photoCount: 8, createdAt: '', isPublic: true, eventId: 'e_past' },
      { id: 'alb_orne', title: 'Les bords de l’Orne', description: '', year: 2024, category: 'Sorties', coverUrl: 'https://x/d.jpg', photoCount: 3, createdAt: '' },
      { id: 'alb_none', title: 'Route inondée', description: '', year: 2024, category: 'Sorties', coverUrl: 'https://x/e.jpg', photoCount: 3, createdAt: '' },
    ]);
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Albums photo' })).toBeInTheDocument();
    const albumLinks = screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
      .filter((href) => href?.startsWith('/galerie'));
    expect(albumLinks).toEqual(['/galerie?album=alb_ride', '/galerie?album=alb_orne']);
    expect(screen.getByText('Suggestion')).toBeInTheDocument();
  });

  it('overlays live member photos onto review authors instead of keeping the stale stored copy (#528)', async () => {
    feedbackListSpy.mockClear();
    getFeedbackForTrace.mockResolvedValueOnce([
      {
        id: 'fb_1',
        traceId: 'trace_01',
        memberId: 'm-nico',
        memberName: 'Nicolas Bruyere',
        memberPhotoUrl: 'https://res.cloudinary.com/club/image/upload/v1/old.jpg',
        rating: 5,
        comment: 'Trace nickel',
      },
      {
        id: 'fb_2',
        traceId: 'trace_01',
        memberId: 'm-former',
        memberName: 'Ancien Membre',
        memberPhotoUrl: 'https://res.cloudinary.com/club/image/upload/v1/kept.jpg',
        rating: 4,
        comment: 'Bien roulant',
      },
    ]);
    getMembers.mockResolvedValueOnce([
      {
        id: 'm-nico',
        name: 'Nicolas Bruyere',
        photoUrl: 'https://res.cloudinary.com/club/image/upload/v2/new.jpg',
      },
    ]);

    await renderPage();

    expect(feedbackListSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        authors: {
          'm-nico': {
            name: 'Nicolas Bruyere',
            photoUrl: 'https://res.cloudinary.com/club/image/upload/v2/new.jpg',
          },
          'm-former': {
            name: 'Ancien Membre',
            photoUrl: 'https://res.cloudinary.com/club/image/upload/v1/kept.jpg',
          },
        },
      })
    );
  });
});

describe('Route sheet streams its slow parts behind skeletons', () => {
  /** A Firebase read that has not answered yet. */
  const never = (): Promise<never> => new Promise<never>(() => {});

  it('renders the cartouche and the route while the reviews and the calendar are still read', async () => {
    getTrace.mockResolvedValue(trace);
    getFeedbackForTrace.mockReturnValueOnce(never());
    getCalendarEvents.mockReturnValueOnce(never());
    // The page itself resolves: it only waits for the (cached) trace.
    const page = await TraceDetailPage({ params: Promise.resolve({ id: 'trace_01' }) });
    await act(async () => {
      render(page);
    });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Boucle de l’Orne et de la Thyle');
    expect(screen.getByTestId('route')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Télécharger le GPX/i })).toBeInTheDocument();
    // Each slow part holds its place with its own skeleton.
    expect(screen.getByText('Chargement des sorties du calendrier…')).toBeInTheDocument();
    expect(screen.getByText('Chargement des avis du peloton…')).toBeInTheDocument();
    expect(screen.getByText('Chargement du formulaire d’avis…')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Avis' })).not.toBeInTheDocument();
    // The section titles are known and printed for real.
    expect(screen.getByRole('heading', { name: 'Avis du peloton' })).toBeInTheDocument();
  });

  it('hands the map today’s wind as a promise, so the map never waits for Open-Meteo', async () => {
    routeSpy.mockClear();
    await renderPage();
    const { windReading } = routeSpy.mock.calls[0][0] as { windReading: unknown };
    expect(windReading).toBeInstanceOf(Promise);
    await expect(windReading).resolves.toEqual({ wind: null, arrows: [], shares: null });
  });

  it('replaces the skeletons with the real parts once read', async () => {
    await renderPage();
    expect(screen.queryByText('Chargement des avis du peloton…')).not.toBeInTheDocument();
    expect(screen.queryByText('Chargement des sorties du calendrier…')).not.toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Avis' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Au calendrier du club' })).toHaveAttribute('id', 'trace-sorties');
  });

  it('defers the long parts below the fold (reviews) until scrolled near', async () => {
    await renderPage();
    const reviews = screen.getByRole('heading', { name: 'Avis du peloton' }).closest('section');
    expect(reviews).toHaveClass('sheet-deferred');
  });
});
