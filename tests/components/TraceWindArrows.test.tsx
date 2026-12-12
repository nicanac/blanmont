/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { WindArrow } from '@/app/features/traces/lib/wind-along';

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

describe('Route sheet map: wind arrows every 10 km', () => {
  it('draws one arrow per mark, coloured by where the wind meets the riders, pointing downwind', () => {
    render(
      <TraceDetailMap
        name="Boucle"
        polyline={POLYLINE}
        wind={{ speed: 20, direction: 90, cardinal: 'E' }}
        windArrows={ARROWS}
        windShares={{ face: 25, cote: 10, dos: 15 }}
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
        wind={{ speed: 20, direction: 90, cardinal: 'E' }}
        windArrows={ARROWS}
        windShares={{ face: 25, cote: 10, dos: 15 }}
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
        wind={{ speed: 20, direction: 90, cardinal: 'E' }}
        windArrows={ARROWS}
        windShares={{ face: 25, cote: 10, dos: 15 }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Vent' }));
    expect(screen.queryAllByTestId('wind-arrow')).toHaveLength(0);
    expect(screen.queryByRole('list', { name: /Vent sur le parcours/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Vent d’est · 20/)).toBeInTheDocument();
  });

  it('keeps the outbound hint when there are no arrows', () => {
    render(
      <TraceDetailMap name="Boucle" polyline={POLYLINE} wind={{ speed: 20, direction: 90, cardinal: 'E' }} routeBearing={90} />
    );
    expect(screen.queryAllByTestId('wind-arrow')).toHaveLength(0);
    expect(screen.getByText(/de face à l’aller/)).toBeInTheDocument();
  });
});
