/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import TraceList from '@/app/features/traces/components/TraceList';
import TraceCard from '@/app/features/traces/components/TraceCard';
import type { Trace } from '@/app/types';

vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _fill, unoptimized: _unoptimized, priority: _priority, ...props }: any) => (
    <img src={src} alt={alt} {...props} />
  ),
}));
// The cartouche prints the territory sheet: not under test here.
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));

function trace(over: Partial<Trace>): Trace {
  return { id: 'x', name: 'Boucle', distance: 100, elevation: 900, surface: 'Road', quality: 3, description: '', ...over };
}

// Shapes taken from the live catalogue.
const traces: Trace[] = [
  trace({ id: 't1', name: 'Jett vers gembloux', createdAt: '2025-03-01', distance: 95, elevation: 476, surface: '4 - good', rating: '⭐⭐⭐', direction: '← Ouest', start: 'Roux-miroir', end: 'Roux-miroir', photoUrl: 'https://tourpic-vector.maps.komoot.net/a.jpg' }),
  trace({ id: 't2', name: 'vers zolder', createdAt: '2025-01-01', distance: 150, elevation: 0, surface: '6 - very good -> excellent', rating: '⭐⭐⭐⭐⭐', direction: '↗ Nord Ouest', start: 'Blanmont', end: 'Blanmont', lastDone: '2025-12-20' }),
  trace({ id: 't3', name: 'stockeu_c_te_de_wanne', createdAt: '2025-05-01', distance: 148.6574011835993, elevation: 0, surface: 'Road', status: 'To rate', direction: 'North', photoUrl: '//static.garmincdn.com/logo.png' }),
  trace({ id: 't4', name: 'Pittoresque', createdAt: '2025-02-01', distance: 189, elevation: 2501, surface: '5 - good -> very good', rating: '⭐⭐⭐⭐', direction: '↗ Nord Ouest', start: 'Achêne', end: 'Blanmont' }),
];

const cardNames = (): string[] =>
  within(screen.getByRole('region', { name: /parcours/i }))
    .getAllByRole('heading', { level: 3 })
    .map((h) => h.textContent ?? '');

describe('Trace catalogue (/traces)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/traces');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('prints French labels and fr-BE numbers, never the raw stored values', () => {
    render(<TraceList initialTraces={traces} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/les parcours du peloton/i);
    expect(screen.getByText('148,7')).toBeInTheDocument();
    expect(screen.getByText('2 501')).toBeInTheDocument();
    expect(screen.queryByText(/148\.657/)).not.toBeInTheDocument();
    expect(screen.queryByText(/very good|North|4 - good/)).not.toBeInTheDocument();
    expect(screen.getByText('Stockeu c te de wanne')).toBeInTheDocument();
    // Unknown elevations read as a dash, not "0 m D+".
    expect(screen.getAllByText('non renseigné').length).toBeGreaterThan(0);
    // The Garmin logo is not used as a route picture.
    expect(document.querySelector('img[src*="garmincdn"]')).toBeNull();
  });

  it('sorts the newest added routes first by default', () => {
    render(<TraceList initialTraces={traces} />);
    expect(cardNames()).toEqual(['Stockeu c te de wanne', 'Jett vers gembloux', 'Pittoresque', 'Vers zolder']);
  });

  it('still offers the best rated order from the sort menu', async () => {
    const user = userEvent.setup();
    render(<TraceList initialTraces={traces} />);
    await user.selectOptions(screen.getByRole('combobox', { name: /trier/i }), 'note');
    expect(cardNames()).toEqual(['Vers zolder', 'Pittoresque', 'Jett vers gembloux', 'Stockeu c te de wanne']);
    expect(window.location.search).toBe('?tri=note');
  });

  it('filters by departure, shows a removable chip and counts the result', async () => {
    const user = userEvent.setup();
    render(<TraceList initialTraces={traces} />);

    const sidebar = screen.getByRole('complementary', { name: 'Filtres' });
    await user.click(within(sidebar).getByRole('checkbox', { name: /achêne/i }));

    expect(cardNames()).toEqual(['Pittoresque']);
    expect(screen.getByRole('heading', { level: 2, name: '1 parcours' })).toBeInTheDocument();
    expect(screen.getByText('sur 4')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retirer le filtre Départ Achêne' }));
    expect(cardNames()).toHaveLength(4);
  });

  it('filters by compass direction and by distance band', async () => {
    const user = userEvent.setup();
    render(<TraceList initialTraces={traces} />);
    const sidebar = screen.getByRole('complementary', { name: 'Filtres' });

    await user.click(within(sidebar).getByRole('button', { name: 'Nord-Ouest, 2 parcours' }));
    expect(cardNames()).toEqual(['Pittoresque', 'Vers zolder']);

    await user.click(within(sidebar).getByRole('checkbox', { name: /plus de 160\s+km/i }));
    expect(cardNames()).toEqual(['Pittoresque']);
  });

  it('searches names and places without accents', async () => {
    const user = userEvent.setup();
    render(<TraceList initialTraces={traces} />);
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher' }), 'achene');
    expect(cardNames()).toEqual(['Pittoresque']);
  });

  it('tells "no match" apart and clears the filters from the empty state', async () => {
    const user = userEvent.setup();
    render(<TraceList initialTraces={traces} />);
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher' }), 'introuvable');

    expect(screen.getByText('Aucun parcours ne correspond')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(cardNames()).toHaveLength(4);
  });

  it('switches to the table view', async () => {
    const user = userEvent.setup();
    render(<TraceList initialTraces={traces} />);
    await user.click(screen.getByRole('button', { name: /liste/i }));

    const table = screen.getByRole('table', { name: 'Parcours du catalogue' });
    expect(within(table).getAllByRole('row')).toHaveLength(5);
    expect(within(table).getByText('À noter')).toBeInTheDocument();
  });

  it('restores the state from the URL and writes it back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    window.history.replaceState(null, '', '/traces?depart=blanmont&tri=distance-asc&vue=liste');
    render(<TraceList initialTraces={traces} />);

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Trier par' })).toHaveValue('distance-asc');
    expect(screen.getByRole('button', { name: 'Retirer le filtre Départ Blanmont' })).toBeInTheDocument();

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trier par' }), 'nom');
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(window.location.search).toBe('?depart=blanmont&tri=nom&vue=liste');
  });

  it('says the catalogue is empty without blaming filters (#318)', () => {
    render(<TraceList initialTraces={[]} />);
    expect(screen.getByText('Aucun parcours au catalogue')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /effacer/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/filtres/i)).not.toBeInTheDocument();
  });

  it('says the catalogue is unavailable when the read failed', () => {
    render(<TraceList initialTraces={[]} loadFailed />);
    expect(screen.getByText('Catalogue indisponible')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});

describe('TraceCard', () => {
  it('links the whole card to the route sheet and offers the GPX file via /api/traces/[id]/gpx', () => {
    render(<TraceCard trace={trace({ id: 'g1', name: 'Avec GPX', gpxUrl: 'https://example.org/a.gpx' })} />);
    expect(screen.getByRole('link', { name: 'Avec GPX' })).toHaveAttribute('href', '/traces/g1');
    expect(screen.getByRole('link', { name: /télécharger le gpx/i })).toHaveAttribute('href', '/api/traces/g1/gpx');
  });

  it('keeps a custom footer (Saturday ride vote)', () => {
    render(<TraceCard trace={trace({ gpxUrl: 'https://example.org/a.gpx' })} footer={<button type="button">Voter</button>} />);
    expect(screen.getByRole('button', { name: 'Voter' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /télécharger le gpx/i })).not.toBeInTheDocument();
  });

  it('renders /api/traces/[id]/map-image when there is no photo and falls back to SVG on error', () => {
    // Two points near Blanmont, encoded with the Google polyline algorithm.
    render(<TraceCard trace={trace({ id: 'tr-1', name: 'Tracé', polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' })} />);
    const img = document.querySelector('img[src="/api/traces/tr-1/map-image"]');
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(screen.getByRole('img', { name: 'Tracé de Tracé' })).toBeInTheDocument();
  });

  it('falls back from broken cover photoUrl to /api/traces/[id]/map-image and then SVG', () => {
    render(
      <TraceCard
        trace={trace({
          id: 'tr-2',
          name: 'Boucle Fallback',
          photoUrl: 'https://tourpic-vector.maps.komoot.net/r/big/broken.jpg',
          polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
        })}
      />
    );
    const primary = document.querySelector('img[src*="tourpic-vector.maps.komoot.net"]');
    expect(primary).not.toBeNull();
    fireEvent.error(primary!);

    const fallback = document.querySelector('img[src="/api/traces/tr-2/map-image"]');
    expect(fallback).not.toBeNull();
    fireEvent.error(fallback!);

    expect(screen.getByRole('img', { name: 'Tracé de Boucle Fallback' })).toBeInTheDocument();
  });
});
