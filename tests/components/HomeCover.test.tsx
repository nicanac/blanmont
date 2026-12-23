/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import HomeCover from '@/app/components/home/HomeCover';
import type { ScheduledRideInfo } from '@/app/lib/firebase/calendar';
import type { RideWeather } from '@/app/lib/weather';
import type { HeroSettings, WeekendPoll } from '@/app/types';

const sampleRide: ScheduledRideInfo = {
  isoDate: '2026-09-27',
  dateFormatted: 'Dimanche 27 Septembre 2026',
  location: 'Blanmont',
  departure: '09h00',
  distances: '85 km',
  address: 'Place de la Féchère, 1450 Chastre',
  remarks: '',
  gpxUrl: '/api/trace/evt-1',
  isCustomEvent: false,
};

const sampleWeather: RideWeather = {
  date: '2026-05-16',
  icon: 'sun',
  windDescription: '',
  isAvailable: true,
  temperature: 18,
  condition: 'Éclaircies',
  weatherCode: 2,
  precipitationProb: 10,
  windSpeed: 15,
  windDirection: 225,
  windCardinal: 'SO',
};

const sampleSettings: HeroSettings = {
  badge: 'Peloton CC Saint-Martin · Blanmont',
  slides: [{ id: 's1', url: '/images/slide-1.jpg', alt: 'Peloton' }],
  cards: [
    { id: 'c1', icon: 'calendar', label: 'Sorties', value: 'Samedi & Dimanche' },
    { id: 'c2', icon: 'pin', label: 'Rassemblement', value: 'Place de la Féchère' },
  ],
};

const sampleSchedule = {
  saturday: { value: '13h00', detail: '· Route' },
  sunday: { value: '9h00', detail: '· Route & VTT' },
};

const samplePoll: WeekendPoll = {
  id: 'poll-1',
  title: 'Sortie du 27 Septembre',
  weekendIsoDate: '2026-09-27',
  status: 'active',
  createdAt: '2026-09-21T08:00:00Z',
};

describe('HomeCover Component (app/components/home/HomeCover.tsx)', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('renders the cartouche header with geodetic coordinates and next departure indicator', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
      />
    );

    // Next departure indicator
    expect(screen.getByText(/Prochain départ/i)).toBeInTheDocument();

    // Title reads as one sentence: day, then the departure hour
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Départ\s+Dimanche 27 septembre\s+à\s+09h00/i
    );
    expect(screen.getByText(/Place de Blanmont/i)).toBeInTheDocument();
  });

  it('draws the member’s route on both sheets and its elevation line in the cartouche', () => {
    const { container } = render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
        route={{
          name: 'Boucle de la Thyle',
          distanceKm: 82,
          elevationM: 640,
          // Two points near the Place de la Féchère.
          polyline: '_ywsHagi[?_ibE',
          profile: [
            [0, 120],
            [82, 160],
          ],
        }}
      />
    );
    expect(container.querySelectorAll('path.stroke-brand-vif')).toHaveLength(2);
    // Each route sits on a flat route-red casing (two translucent strokes), not a paper halo.
    const casing = container.querySelectorAll('path[data-casing]');
    expect(casing).toHaveLength(4);
    casing.forEach((p) => expect(p.getAttribute('class')).toMatch(/stroke-brand-vif\/\d+/));
    expect(container.querySelector('path.stroke-\\(--map-paper\\)')).toBeNull();
    expect(screen.getByText('Profil · Boucle de la Thyle')).toBeInTheDocument();
    expect(screen.getByText('82 km · 640 m D+')).toBeInTheDocument();
  });

  it('draws no route for a guest', () => {
    const { container } = render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
      />
    );
    expect(container.querySelector('path.stroke-brand-vif')).toBeNull();
    expect(container.querySelector('path[data-casing]')).toBeNull();
    expect(screen.queryByText(/^Profil/)).toBeNull();
  });

  it('leaves the map credits to the footer (#457)', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
      />
    );
    expect(screen.queryByText(/OpenStreetMap/)).toBeNull();
  });

  it('replaces the stored Samedi/Dimanche/Allures cards with the seasonal schedule and configured groups', () => {
    const cards = [
      { id: 'card-2', icon: 'calendar', label: 'Samedi', value: '8h30', detail: '' },
      { id: 'card-3', icon: 'calendar', label: 'Dimanche', value: '10h', detail: '' },
      { id: 'card-4', icon: 'group', label: 'Allures', value: 'Groupes A, B, C & VTT', detail: '' },
    ] as HeroSettings['cards'];
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={{ ...sampleSettings, cards }}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={null}
        ridersAnnounced={0}
      />
    );
    expect(screen.getByText('13h00')).toBeInTheDocument();
    expect(screen.getByText('9h00')).toBeInTheDocument();
    expect(screen.getByText('GR1, GR2 & VTT')).toBeInTheDocument();
    expect(screen.queryByText(/Groupes A, B, C/)).not.toBeInTheDocument();
  });

  it('lets the Allures value wrap instead of cutting it with an ellipsis (#346)', () => {
    const cards = [
      { id: 'card-4', icon: 'group', label: 'Allures', value: 'x', detail: '' },
    ] as HeroSettings['cards'];
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={{ ...sampleSettings, cards }}
        schedule={sampleSchedule}
        groupNames="GR1, GR2, GR3, GR4 & VTT"
        activePoll={null}
        ridersAnnounced={0}
      />
    );
    const value = screen.getByText('GR1, GR2, GR3, GR4 & VTT');
    expect(value.className).not.toContain('truncate');
    expect(value.previousElementSibling?.className).not.toContain('truncate');
  });

  it('renders weather and wind telemetry in the cartouche', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
      />
    );

    expect(screen.getByText(/Au départ · 09h00/i)).toBeInTheDocument();
    expect(screen.getByText('Météo', { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByText(/18\s°C/)).toBeInTheDocument();
    expect(screen.getByText('Vent', { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByText(/15\skm\/h/)).toBeInTheDocument();
    expect(screen.getByText('Du sud-ouest')).toBeInTheDocument();
    expect(screen.getByText(/Partir face au vent, vers le sud-ouest/)).toBeInTheDocument();
  });

  it('says that the forecast is missing when it failed to load, not that it is too early', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={null}
        ridersAnnounced={0}
      />
    );

    expect(screen.getByText('Prévisions indisponibles pour le moment')).toBeInTheDocument();
    expect(screen.queryByText('Prévisions disponibles à J-14')).toBeNull();
  });

  it('says when the forecast is not out yet', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={{ isAvailable: false } as never}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={null}
        ridersAnnounced={0}
      />
    );

    expect(screen.getByText('Prévisions disponibles à J-14')).toBeInTheDocument();
    expect(screen.getByText('À venir')).toBeInTheDocument();
  });

  it('renders the action buttons and announced riders count', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
      />
    );

    expect(screen.getByRole('link', { name: /Je roule ce week-end/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Télécharger le GPX/i })).toBeInTheDocument();
    expect(screen.getByText(/12/i)).toBeInTheDocument();
    expect(screen.getByText(/déjà annoncés/i)).toBeInTheDocument();
  });

  it('keeps the riders and meeting place beside a short hour on every screen size, under the action for a long one (#473)', () => {
    const renderWith = (departure: string): HTMLElement => {
      const { unmount } = render(
        <HomeCover
          nextRide={{ ...sampleRide, departure }}
          weather={sampleWeather}
          heroSettings={sampleSettings}
          schedule={sampleSchedule}
          groupNames="GR1, GR2 & VTT"
          activePoll={samplePoll}
          ridersAnnounced={8}
        />
      );
      const note = screen.getByText(/déjà annoncés/i).closest('div') as HTMLElement;
      unmount();
      return note;
    };

    // Short hour: a grid cell next to the hour, with no large-screen reset to the stacked layout.
    const beside = renderWith('13h');
    expect(beside).toHaveClass('col-start-2', 'row-start-2');
    expect(beside.className).not.toMatch(/lg:contents/);

    // Long hour ("08h15"): no room beside it, the note stays in the stacked flow.
    expect(renderWith('08h15')).not.toHaveClass('col-start-2');
  });

  it('aligns the riders line with the meeting place: same icon column, type size and leading', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={8}
      />
    );

    const riders = screen.getByText(/déjà annoncés/i).closest('p') as HTMLElement;
    const place = riders.nextElementSibling as HTMLElement;
    expect(place.tagName).toBe('P');

    // Both rows start with a fixed-width icon column (dot / pin), so the texts share one left edge.
    const column = (row: HTMLElement): HTMLElement => row.firstElementChild as HTMLElement;
    expect(column(riders).className).toBe(column(place).className);
    expect(column(riders)).toHaveClass('w-4', 'sm:w-[1.125rem]', 'h-lh');

    // Same type size and leading, so the lines have the same pitch.
    for (const cls of ['text-[13px]', 'leading-snug', 'sm:text-base', 'items-start']) {
      expect(riders).toHaveClass(cls);
      expect(place).toHaveClass(cls);
    }
  });

  it('puts a short "Je roule" button right under the title, before the weather (#359)', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
      />
    );

    const cta = screen.getByRole('link', { name: /Je roule ce week-end/i });
    // The visible label is short; the accessible name keeps the full wording.
    expect(cta.textContent?.trim()).toBe('Je roule');

    const title = screen.getByRole('heading', { level: 1 });
    const gpx = screen.getByRole('link', { name: 'Télécharger le GPX' });
    const weather = screen.getByText('Météo', { selector: 'dt' });
    expect(title.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The GPX download sits right beside the action, ahead of the conditions.
    expect(cta.compareDocumentPosition(gpx) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(gpx.compareDocumentPosition(weather) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('turns the action into « Ma réponse » once the member has answered the poll', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={4}
        hasVoted
      />
    );

    const cta = screen.getByRole('link', { name: /Ma réponse/i });
    expect(cta.textContent?.trim()).toBe('Ma réponse');
    expect(cta).toHaveAttribute('href', '/sondage');
    expect(screen.queryByRole('link', { name: /Je roule/i })).toBeNull();
  });

  it('stretches « Ma réponse » and the traces to the content width at every size (#410)', () => {
    render(
      <HomeCover
        nextRide={{
          ...sampleRide,
          traceLabel: 'GR1',
          extraTraces: [{ gpxUrl: '/api/trace/evt-1?t=1', label: 'GR2' }],
        }}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={4}
        hasVoted
      />
    );

    const cta = screen.getByRole('link', { name: /Ma réponse/i });
    const traces = screen.getByRole('group', { name: 'Traces GPX' });
    // One column: each piece spans the content width, so both edges line up with the boxes below.
    expect(cta.parentElement).toBe(traces.parentElement);
    expect(cta.parentElement).toHaveClass('grid');
    expect(cta.parentElement).not.toHaveClass('max-w-md');
    for (const piece of [cta, traces]) {
      expect(piece).toHaveClass('w-full');
      expect(piece).not.toHaveClass('lg:grow-0');
    }
    expect(cta).toHaveClass('justify-center');
  });

  it('keeps « Ma réponse » off the calendar action when the poll is closed', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={null}
        ridersAnnounced={0}
        hasVoted
      />
    );
    expect(screen.queryByRole('link', { name: /Ma réponse/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Voir le calendrier/i })).toBeInTheDocument();
  });

  it('shows every trace beside the action and keeps the group legend free of downloads', () => {
    render(
      <HomeCover
        nextRide={{
          ...sampleRide,
          traceLabel: 'GR1',
          extraTraces: [{ gpxUrl: '/api/trace/evt-1?t=1', label: 'GR2' }],
        }}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={3}
      />
    );

    const traces = screen.getByRole('group', { name: 'Traces GPX' });
    expect(within(traces).getByRole('link', { name: 'Télécharger le GPX · GR1' })).toHaveAttribute(
      'href',
      '/api/trace/evt-1'
    );
    expect(within(traces).getByRole('link', { name: 'Télécharger le GPX · GR2' })).toHaveAttribute(
      'href',
      '/api/trace/evt-1?t=1'
    );

    const legend = screen.getByRole('list', { name: /^Groupes · 85\s+km$/ });
    expect(within(legend).getAllByRole('listitem')).toHaveLength(6);
    expect(within(legend).queryAllByRole('link')).toHaveLength(0);
  });

  it('prints the announced riders per group in the groups list when the poll is open', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={5}
        groupCounts={{ A: 4, B: 1 }}
      />
    );
    const list = screen.getByRole('list', { name: /Groupes/i });
    expect(within(list).getAllByText(/annoncé/)).toHaveLength(6);
    expect(list.textContent).toMatch(/4\s+annoncés/);
  });

  it('prints no group counts when the poll is closed', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={null}
        ridersAnnounced={0}
        groupCounts={{ A: 4 }}
      />
    );
    const list = screen.getByRole('list', { name: /Groupes/i });
    expect(within(list).queryByText(/annoncé/)).toBeNull();
  });

  it('renders calendar CTA when poll is inactive', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={null}
        ridersAnnounced={0}
      />
    );

    expect(screen.getByRole('link', { name: /Voir le calendrier/i })).toBeInTheDocument();
  });

  it('renders lower sheet margin with cards and scale bar', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={sampleWeather}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={samplePoll}
        ridersAnnounced={12}
      />
    );

    expect(screen.getByText('Sorties')).toBeInTheDocument();
    expect(screen.getByText('Samedi & Dimanche')).toBeInTheDocument();
    expect(screen.getByText('Rassemblement')).toBeInTheDocument();
  });

  it('links the trace through its member link, in the same tab (#246, #252)', () => {
    render(
      <HomeCover
        nextRide={sampleRide}
        weather={null}
        heroSettings={sampleSettings}
        schedule={sampleSchedule}
        groupNames="GR1, GR2 & VTT"
        activePoll={null}
        ridersAnnounced={0}
      />
    );

    const link = screen.getByRole('link', { name: /Télécharger le GPX/i });
    expect(link.getAttribute('href')).toBe('/api/trace/evt-1');
    expect(link.getAttribute('target')).toBeNull();
  });

  it('prints the departure as the page h1 on the home, and as an h2 under « Mon tableau » in the app', () => {
    const props = {
      nextRide: sampleRide,
      weather: sampleWeather,
      heroSettings: sampleSettings,
      schedule: sampleSchedule,
      groupNames: 'GR1, GR2 & VTT',
      activePoll: samplePoll,
      ridersAnnounced: 0,
    };
    const { unmount } = render(<HomeCover {...props} />);
    expect(screen.getByRole('heading', { level: 1, name: /Prochain départ/ })).toBeInTheDocument();
    unmount();
    render(<HomeCover {...props} titleAs="h2" />);
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Prochain départ/ })).toBeInTheDocument();
  });
});
