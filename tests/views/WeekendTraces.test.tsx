/**
 * @vitest-environment jsdom
 */
import React, { Suspense } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import WeekendTraces, {
  StreamedWeekendTraces,
  WeekendTracesSkeleton,
  traceDayLabel,
  traceFacts,
} from '@/app/features/sondage/components/WeekendTraces';
import type { WeekendTrace } from '@/app/lib/poll-share';

// Leaflet is client-only: the dynamic MapPreview is replaced by a probe.
vi.mock('next/dynamic', () => ({
  default: () =>
    function MapProbe(props: { summaryPolyline?: string; interactive?: boolean }) {
      return (
        <div
          data-testid="trace-map"
          data-polyline={props.summaryPolyline}
          data-interactive={String(props.interactive)}
        />
      );
    },
}));

const NBSP = ' ';
const GARMIN = 'https://connect.garmin.com/app/course/532374522';

const garminTrace: WeekendTrace = {
  eventId: 'evt-sat',
  index: 0,
  label: '',
  isoDate: '2026-11-28',
  url: GARMIN,
  route: {
    name: 'NordEst Tirlemont 105km',
    distanceKm: 104.69488,
    elevationM: 523,
    polyline: '_p~iF~ps|U_ulLnnqC',
  },
};

describe('trace helpers', () => {
  it('prints the day without the year, capitalised', () => {
    expect(traceDayLabel('2026-11-28')).toBe('Samedi 28 novembre');
    expect(traceDayLabel('2026-11-29')).toBe('Dimanche 29 novembre');
  });

  it('prints distance and D+ in French units', () => {
    expect(traceFacts({ distanceKm: 104.69488, elevationM: 1523 })).toBe(
      `104,7${NBSP}km · 1${' '}523${NBSP}m D+`
    );
    expect(traceFacts({ distanceKm: 64 })).toBe(`64,0${NBSP}km`);
  });
});

describe('WeekendTraces', () => {
  it('renders nothing without trace', () => {
    const { container } = render(<WeekendTraces traces={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('prints the map, the course and its figures, and the GPX download', () => {
    render(<WeekendTraces traces={[garminTrace]} />);

    const section = screen.getByRole('region', { name: 'Tracé GPS du week-end' });
    const figure = within(section).getByRole('figure');
    expect(within(figure).getByText('Samedi 28 novembre')).toBeInTheDocument();
    expect(within(figure).getByText('NordEst Tirlemont 105km')).toBeInTheDocument();
    // Raw text: the default matcher would collapse the non-breaking spaces.
    expect(
      within(figure).getByText(`104,7${NBSP}km · 523${NBSP}m D+`, { normalizer: (t) => t })
    ).toBeInTheDocument();

    const map = within(figure).getByTestId('trace-map');
    expect(map).toHaveAttribute('data-polyline', garminTrace.route!.polyline);
    expect(map).toHaveAttribute('data-interactive', 'false');

    // Like the home page (#259): the member route downloads the Garmin course as GPX,
    // in the same tab, and the Garmin link itself never reaches the button.
    const link = within(figure).getByRole('link', {
      name: 'Télécharger le GPX · Samedi 28 novembre',
    });
    expect(link).toHaveAttribute('href', '/api/trace/evt-sat');
    expect(link).toHaveTextContent('Télécharger le GPX');
    expect(link).not.toHaveAttribute('target');
    expect(within(figure).queryByText(/Garmin Connect/)).not.toBeInTheDocument();
    expect(figure.innerHTML).not.toContain(GARMIN);
  });

  it('prints estimated durations per group when route distance is available', () => {
    render(<WeekendTraces traces={[garminTrace]} />);

    const figure = screen.getByRole('figure');
    expect(within(figure).getByText('Temps estimés par groupe')).toBeInTheDocument();
    expect(within(figure).getByText('Allure moyenne incluant le dénivelé')).toBeInTheDocument();

    expect(within(figure).getByText('GR1 · Sportif')).toBeInTheDocument();
    expect(within(figure).getByText('3h50')).toBeInTheDocument();
    expect(within(figure).getByText(`30${NBSP}km/h`, { normalizer: (t) => t })).toBeInTheDocument();

    expect(within(figure).getByText('GR2 · Régulier')).toBeInTheDocument();
    expect(within(figure).getByText('4h18')).toBeInTheDocument();
    expect(within(figure).getByText(`26,5${NBSP}km/h`, { normalizer: (t) => t })).toBeInTheDocument();

    expect(within(figure).getByText('GR3 · Intermédiaire')).toBeInTheDocument();
    expect(within(figure).getByText('4h37')).toBeInTheDocument();
    expect(within(figure).getByText(`24,5${NBSP}km/h`, { normalizer: (t) => t })).toBeInTheDocument();

    expect(within(figure).getByText('GR4 · Convivial')).toBeInTheDocument();
    expect(within(figure).getByText('5h00')).toBeInTheDocument();
    expect(within(figure).getByText(`22,5${NBSP}km/h`, { normalizer: (t) => t })).toBeInTheDocument();
  });

  it('prints estimated durations without climb mention when elevation is missing', () => {
    render(
      <WeekendTraces
        traces={[
          {
            eventId: 'evt-flat',
  index: 0,
  label: '',
            isoDate: '2026-11-28',
            url: GARMIN,
            route: {
              name: 'Boucle plate',
              distanceKm: 64,
              polyline: '_p~iF~ps|U_ulLnnqC',
            },
          },
        ]}
      />
    );

    const figure = screen.getByRole('figure');
    expect(within(figure).getByText('Temps estimés par groupe')).toBeInTheDocument();
    expect(within(figure).getByText('Allure moyenne')).toBeInTheDocument();
    expect(within(figure).queryByText(/dénivelé/)).not.toBeInTheDocument();
    expect(within(figure).getByText('2h08')).toBeInTheDocument();
    expect(within(figure).getByText('2h25')).toBeInTheDocument();
  });

  it('drops the button of a trace whose link sits in a group row', () => {
    render(
      <WeekendTraces traces={[{ ...garminTrace, index: 0 }]} linkedKeys={new Set(['evt-sat-0'])} />
    );
    expect(screen.getByRole('figure')).toBeInTheDocument();
    expect(screen.getByText('NordEst Tirlemont 105km')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('links the map and the course name to the route page when the trace is in the catalogue', () => {
    render(<WeekendTraces traces={[{ ...garminTrace, traceId: 'trace-123' }]} />);
    const figure = screen.getByRole('figure');
    const hrefs = within(figure)
      .getAllByRole('link', { hidden: true })
      .map((a) => a.getAttribute('href'));
    // The map overlay and the title both open the catalogue page; the GPX button stays.
    expect(hrefs.filter((h) => h === '/traces/trace-123')).toHaveLength(2);
    expect(hrefs).toContain('/api/trace/evt-sat');
    expect(
      within(figure).getByRole('link', { name: /NordEst Tirlemont 105km/ })
    ).toHaveAttribute('href', '/traces/trace-123');
  });

  it('adds no route-page link to a trace outside the catalogue', () => {
    render(<WeekendTraces traces={[garminTrace]} />);
    const hrefs = screen
      .getAllByRole('link', { hidden: true })
      .map((a) => a.getAttribute('href'));
    expect(hrefs.some((h) => h?.startsWith('/traces/'))).toBe(false);
  });

  it('encodes the event id in the member link', () => {
    render(<WeekendTraces traces={[{ ...garminTrace, eventId: 'sortie 1/2' }]} />);
    expect(screen.getByRole('link', { name: /Télécharger le GPX/ })).toHaveAttribute(
      'href',
      '/api/trace/sortie%201%2F2'
    );
  });

  it('falls back to the day and the download when the trace cannot be drawn', () => {
    render(
      <WeekendTraces
        traces={[
          {
            eventId: 'evt-sun',
  index: 0,
  label: '',
            isoDate: '2026-11-29',
            url: 'https://www.strava.com/routes/1',
            route: null,
          },
        ]}
      />
    );

    expect(screen.queryByTestId('trace-map')).not.toBeInTheDocument();
    expect(screen.queryByText('Temps estimés par groupe')).not.toBeInTheDocument();
    expect(screen.getByText('Dimanche 29 novembre')).toBeInTheDocument();
    // Every source goes through the member route, which redirects to Strava/Komoot pages.
    expect(
      screen.getByRole('link', { name: 'Télécharger le GPX · Dimanche 29 novembre' })
    ).toHaveAttribute('href', '/api/trace/evt-sun');
  });

  it('lists the Saturday and Sunday traces under a plural heading', () => {
    render(
      <WeekendTraces
        traces={[
          garminTrace,
          { eventId: 'evt-sun',
  index: 0,
  label: '', isoDate: '2026-11-29', url: 'https://example.org/dimanche.gpx' },
        ]}
      />
    );

    expect(screen.getByRole('heading', { name: 'Tracés GPS du week-end' })).toBeInTheDocument();
    expect(screen.getAllByRole('figure')).toHaveLength(2);
    expect(
      screen.getByRole('link', { name: 'Télécharger le GPX · Samedi 28 novembre' })
    ).toHaveAttribute('href', '/api/trace/evt-sat');
    expect(
      screen.getByRole('link', { name: 'Télécharger le GPX · Dimanche 29 novembre' })
    ).toHaveAttribute('href', '/api/trace/evt-sun');
  });
});

describe('WeekendTracesSkeleton (maps still being resolved)', () => {
  const pending: WeekendTrace = { eventId: 'evt-sat', index: 0, label: 'GR1', isoDate: '2026-11-28', url: GARMIN, drawable: true };

  it('prints the known parts for real: heading, day, group and the GPX download', () => {
    render(<WeekendTracesSkeleton traces={[pending]} />);
    const section = screen.getByRole('region', { name: 'Tracé GPS du week-end' });
    expect(within(section).getByText(/Samedi 28 novembre/)).toBeDefined();
    expect(within(section).getByText('GR1')).toBeDefined();
    expect(
      within(section).getByRole('link', { name: /Télécharger le GPX · Samedi 28 novembre · GR1/ }).getAttribute('href')
    ).toBe('/api/trace/evt-sat');
  });

  it('is busy, says so to screen readers and hides the placeholders', () => {
    const { container } = render(<WeekendTracesSkeleton traces={[pending]} />);
    const region = container.querySelector('[aria-busy="true"]')!;
    expect(region.className).toContain('sheet-skeleton');
    expect(within(region as HTMLElement).getByText('Chargement des cartes des tracés…').className).toContain('sr-only');
    // Map, name, facts, duration label + 4 duration cells, all decorative.
    const placeholders = region.querySelectorAll('.skeleton-map, .skeleton-line, .skeleton-block');
    expect(placeholders).toHaveLength(8);
    placeholders.forEach((el) => expect(el.getAttribute('aria-hidden')).toBe('true'));
    expect(region.querySelector('.skeleton-map')!.className).toContain('h-56');
  });

  it('reserves no map for a link the server never draws (Strava)', () => {
    const { container } = render(
      <WeekendTracesSkeleton traces={[{ ...pending, url: 'https://www.strava.com/routes/1', drawable: false }]} />
    );
    expect(container.querySelector('.skeleton-map, .skeleton-line, .skeleton-block')).toBeNull();
    expect(screen.getByRole('link', { name: /Télécharger le GPX/ })).toBeDefined();
  });

  it('leaves the download to the group row when it already sits there', () => {
    render(<WeekendTracesSkeleton traces={[pending]} linkedKeys={new Set(['evt-sat-0'])} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('renders nothing without trace', () => {
    const { container } = render(<WeekendTracesSkeleton traces={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('StreamedWeekendTraces', () => {
  it('shows the skeleton, then the map and figures developing in when the routes arrive', async () => {
    let resolve!: (traces: WeekendTrace[]) => void;
    const routes = new Promise<WeekendTrace[]>((r) => (resolve = r));
    const pending: WeekendTrace = { ...garminTrace, index: 0, label: '', route: undefined, drawable: true };
    let container!: HTMLElement;
    // Suspense with use() commits only inside an async act.
    await act(async () => {
      ({ container } = render(
        <Suspense fallback={<WeekendTracesSkeleton traces={[pending]} />}>
          <StreamedWeekendTraces routes={routes} />
        </Suspense>
      ));
    });
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByTestId('trace-map')).toBeNull();

    await act(async () => {
      resolve([{ ...garminTrace, index: 0, label: '' }]);
      await routes;
    });

    const map = screen.getByTestId('trace-map');
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    expect(map.closest('.sheet-reveal')).not.toBeNull();
    expect(screen.getByText('NordEst Tirlemont 105km').className).toContain('sheet-reveal');
    // The day was already there: it does not develop in again.
    expect(screen.getByText('Samedi 28 novembre').closest('.sheet-reveal')).toBeNull();
  });
});
