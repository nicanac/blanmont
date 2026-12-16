/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { RouteWindReading, WindArrow } from '@/app/features/traces/lib/wind-along';

vi.mock('leaflet/dist/leaflet.css', () => ({}));
vi.mock('leaflet', () => ({
  default: {
    latLngBounds: (pts: unknown) => pts,
    divIcon: (opts: { html: string; className: string }) => opts,
  },
}));
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children?: React.ReactNode }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: () => null,
  Polyline: () => null,
  CircleMarker: () => null,
  // A wind arrow: its icon's SVG and its tooltip text, as Leaflet would show them.
  Marker: ({ icon, children }: { icon: { html: string; className: string }; children?: React.ReactNode }) => (
    <div data-testid="wind-arrow" className={icon.className}>
      <span dangerouslySetInnerHTML={{ __html: icon.html }} />
      {children}
    </div>
  ),
  Tooltip: ({ children }: { children?: React.ReactNode }) => <span role="tooltip">{children}</span>,
  useMap: () => ({
    fitBounds: vi.fn(),
    setView: vi.fn(),
    getPanes: () => ({ overlayPane: document.createElement('div') }),
    once: vi.fn(),
    off: vi.fn(),
  }),
}));
vi.mock('@/app/components/carte/WindField', () => ({ default: () => null }));
vi.mock('@/app/hooks/useDarkSheet', () => ({ useDarkSheet: () => false }));
vi.mock('@/app/lib/inks', () => ({ inkColor: () => '#111111', sheetInk: () => 'ink' }));

import TraceDetailMap from '@/app/features/traces/components/TraceDetailMap';

const POLYLINE = '}|gtHqg_[@??_ibE_ibE';

const arrow = (over: Partial<WindArrow>): WindArrow => ({
  km: 10,
  lat: 50.6,
  lon: 4.6,
  heading: 90,
  fromDeg: 90,
  speedKmh: 20,
  hour: 9,
  side: 'face',
  hand: null,
  headKmh: 20,
  ...over,
});

const ARROWS = [
  arrow({ km: 10 }),
  arrow({ km: 20, hour: 10, heading: 0, side: 'cote', hand: 'droite', headKmh: 0 }),
  arrow({ km: 30, hour: 10, heading: 270, side: 'dos', headKmh: -20 }),
];

/** Today's wind as the page hands it to the map once read. */
const READING = {
  wind: { speed: 20, direction: 90, cardinal: 'E' },
  arrows: ARROWS,
  shares: { face: 25, cote: 10, dos: 15 },
};

describe('Route sheet map: wind arrows every 10 km', () => {
  it('draws one arrow per mark, coloured by where the wind meets the riders, pointing downwind', () => {
    render(
      <TraceDetailMap
        name="Boucle"
        polyline={POLYLINE}
        windReading={READING}
      />
    );
    const marks = screen.getAllByTestId('wind-arrow');
    expect(marks).toHaveLength(3);
    expect(marks.map((m) => m.querySelector('circle')?.getAttribute('class'))).toEqual([
      expect.stringContaining('fill-brand'),
      expect.stringContaining('fill-ambre'),
      expect.stringContaining('fill-vert'),
    ]);
    // An east wind blows towards the west: the arrow turns to 270°.
    expect(marks[0].querySelector('path')).toHaveAttribute('transform', 'rotate(270 12 12)');
    expect(marks[0].querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(within(marks[1]).getByRole('tooltip')).toHaveTextContent(
      'Km 20 · vers 10 h · vent d’est, 20 km/h · de côté, par la droite'
    );
  });

  it('spells the kilometres in the face, from the side and in the back, not by colour alone', () => {
    render(
      <TraceDetailMap
        name="Boucle"
        polyline={POLYLINE}
        windReading={READING}
      />
    );
    const legend = screen.getByRole('list', { name: 'Vent sur le parcours, départ 9 h' });
    expect(within(legend).getAllByRole('listitem').map((li) => li.textContent?.replace(/\u00a0/g, ' '))).toEqual([
      'De face : 25 km',
      'De côté : 10 km',
      'Dans le dos : 15 km',
    ]);
    // The outbound one-liner gives way to the kilometre reading.
    expect(screen.queryByText(/à l’aller/)).not.toBeInTheDocument();
  });

  it('hides the arrows and their legend with the wind toggle', () => {
    render(
      <TraceDetailMap
        name="Boucle"
        polyline={POLYLINE}
        windReading={READING}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Vent' }));
    expect(screen.queryAllByTestId('wind-arrow')).toHaveLength(0);
    expect(screen.queryByRole('list', { name: /Vent sur le parcours/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Vent d’est · 20/)).toBeInTheDocument();
  });

  it('keeps the outbound hint when there are no arrows', () => {
    render(
      <TraceDetailMap
        name="Boucle"
        polyline={POLYLINE}
        windReading={{ wind: { speed: 20, direction: 90, cardinal: 'E' }, arrows: [], shares: null }}
        routeBearing={90}
      />
    );
    expect(screen.queryAllByTestId('wind-arrow')).toHaveLength(0);
    expect(screen.getByText(/de face à l’aller/)).toBeInTheDocument();
  });
});

describe('Route sheet map: today’s wind streams in over a map already drawn', () => {
  it('draws the map at once and holds the toggle and the legend until the forecast lands', async () => {
    let resolve!: (reading: RouteWindReading) => void;
    const pending = new Promise<RouteWindReading>((r) => (resolve = r));
    await act(async () => {
      render(<TraceDetailMap name="Boucle" polyline={POLYLINE} windReading={pending} />);
    });

    // The map and its own controls do not wait for Open-Meteo.
    expect(screen.getByTestId('leaflet-map')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recentrer/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vent' })).not.toBeInTheDocument();
    expect(screen.getByText('Chargement du vent du jour…')).toHaveClass('sr-only');
    expect(screen.queryAllByTestId('wind-arrow')).toHaveLength(0);

    await act(async () => resolve(READING));
    expect(screen.getByRole('button', { name: 'Vent' })).toBeInTheDocument();
    expect(screen.getAllByTestId('wind-arrow')).toHaveLength(3);
    expect(screen.getByText(/Vent d’est · 20/)).toBeInTheDocument();
    expect(screen.queryByText('Chargement du vent du jour…')).not.toBeInTheDocument();
  });

  it('leaves nothing of the wind when today’s forecast is unavailable', async () => {
    await act(async () => {
      render(
        <TraceDetailMap
          name="Boucle"
          polyline={POLYLINE}
          windReading={Promise.resolve({ wind: null, arrows: [], shares: null })}
        />
      );
    });
    expect(screen.queryByRole('button', { name: 'Vent' })).not.toBeInTheDocument();
    expect(screen.queryByText('Chargement du vent du jour…')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Vent /)).not.toBeInTheDocument();
  });
});
