/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('leaflet/dist/leaflet.css', () => ({}));
vi.mock('leaflet', () => ({
  default: {
    latLngBounds: (pts: unknown) => pts,
  },
}));
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div data-testid="leaflet-map" className={className} aria-label={props['aria-label']}>
      {children}
    </div>
  ),
  TileLayer: () => null,
  Polyline: () => null,
  CircleMarker: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useMap: () => ({
    fitBounds: vi.fn(),
    setView: vi.fn(),
    getPanes: () => ({ overlayPane: document.createElement('div') }),
    once: vi.fn(),
    off: vi.fn(),
  }),
}));
vi.mock('@/app/components/carte/WindField', () => ({
  default: ({ className }: { className?: string }) => <canvas data-testid="wind-field" className={className} />,
}));
vi.mock('@/app/hooks/useDarkSheet', () => ({ useDarkSheet: () => false }));
vi.mock('@/app/lib/inks', () => ({
  inkColor: () => '#111111',
  sheetInk: () => 'ink',
}));

import TraceDetailMap from '@/app/features/traces/components/TraceDetailMap';
import TraceCatalogueMap from '@/app/features/traces/components/TraceCatalogueMap';
import { buildEntries } from '@/app/features/traces/lib/catalogue';

// Encoded 2-point polyline around Blanmont.
const POLYLINE = '}|gtHqg_[@??_ibE_ibE';

describe('Trace map stacking contexts (#527)', () => {
  it('isolates TraceDetailMap overlays and Leaflet panes at z-0 so they stay beneath the sticky navbar', () => {
    const { container } = render(
      <TraceDetailMap
        name="Boucle de Blanmont"
        polyline={POLYLINE}
        windReading={{ wind: { speed: 12, direction: 180, cardinal: 'S' }, arrows: [], shares: null }}
        routeBearing={90}
      />
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveClass('relative', 'isolate', 'z-0');
    expect(wrapper).toContainElement(screen.getByRole('group', { name: 'Contrôles de la carte' }));
    expect(wrapper).toContainElement(screen.getByTestId('wind-field'));
  });

  it('isolates TraceCatalogueMap tile switcher and Leaflet panes at z-0', () => {
    const entries = buildEntries([
      {
        id: 't1',
        name: 'Boucle',
        distance: 80,
        elevation: 600,
        surface: 'Road',
        quality: 4,
        description: '',
        polyline: POLYLINE,
      },
    ]);

    render(<TraceCatalogueMap entries={entries} />);
    const map = screen.getByTestId('leaflet-map');
    const wrapper = map.parentElement as HTMLElement;
    expect(wrapper).toHaveClass('relative', 'isolate', 'z-0');
  });
});
