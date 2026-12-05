/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import polylineCodec from '@mapbox/polyline';
import TracePreviewForm from '@/app/features/import/components/TracePreviewForm';

const similarAction = vi.hoisted(() => vi.fn(async (_input: unknown) => [] as unknown[]));
vi.mock('@/app/admin/add-trace/actions', () => ({ findSimilarTracesAction: similarAction }));

// Leaflet needs a real browser: the map is not under test here.
vi.mock('next/dynamic', () => ({
  default: () =>
    function MapStub() {
      return <div data-testid="map-preview" />;
    },
}));

const gpxPreview = {
  name: 'NordEst_Tirlemont_105km',
  distance: 104501.5948720771, // metres, as summed from the GPX points
  total_elevation_gain: 796,
  map: { summary_polyline: '_p~iF~ps|U_ulLnnqC' },
  total_photo_count: 0,
};

describe('TracePreviewForm (#254)', () => {
  it('creates the trace in the club database, never "in Notion"', () => {
    render(<TracePreviewForm data={gpxPreview} onImport={vi.fn()} isLoading={false} />);

    expect(screen.getByRole('button', { name: 'Créer le parcours' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/notion/i);
  });

  it('rounds the GPX distance to 0.1 km and sends the reviewed values', () => {
    const onImport = vi.fn().mockResolvedValue(undefined);
    render(<TracePreviewForm data={gpxPreview} onImport={onImport} isLoading={false} />);

    expect((screen.getByDisplayValue('104.5') as HTMLInputElement).type).toBe('number');

    fireEvent.click(screen.getByRole('button', { name: 'Créer le parcours' }));

    expect(onImport).toHaveBeenCalledWith({
      name: 'NordEst_Tirlemont_105km',
      direction: 'North',
      surface: 'Road',
      rating: '⭐⭐⭐',
      distance: 104.5,
      elevation: 796,
      description: '',
    });
  });

  it('shows the pending state while the trace is saved', () => {
    render(<TracePreviewForm data={gpxPreview} onImport={vi.fn()} isLoading />);
    const button = screen.getByRole('button', { name: 'Création en cours...' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('auto-selects South-West from a SW polyline and defaults to empty when polyline is absent', () => {
    const onImportSw = vi.fn().mockResolvedValue(undefined);
    const swPolyline = polylineCodec.encode([
      [50.6231, 4.6422],
      [50.45, 4.42],
      [50.6231, 4.6422],
    ]);
    const { unmount } = render(
      <TracePreviewForm
        data={{ ...gpxPreview, map: { summary_polyline: swPolyline } }}
        onImport={onImportSw}
        isLoading={false}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Créer le parcours' }));
    expect(onImportSw).toHaveBeenCalledWith(expect.objectContaining({ direction: 'South-West' }));
    unmount();

    const onImportEmpty = vi.fn().mockResolvedValue(undefined);
    render(
      <TracePreviewForm
        data={{ ...gpxPreview, map: { summary_polyline: '' } }}
        onImport={onImportEmpty}
        isLoading={false}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Créer le parcours' }));
    expect(onImportEmpty).toHaveBeenCalledWith(expect.objectContaining({ direction: '' }));
  });
  it('replaces an id-like name by one built from the track and says so (#import)', () => {
    const onImport = vi.fn().mockResolvedValue(undefined);
    render(<TracePreviewForm data={{ ...gpxPreview, name: 'COURSE_440063455' }} onImport={onImport} isLoading={false} />);

    const name = screen.getByRole('textbox', { name: 'Nom du Parcours' });
    expect(name).toHaveValue('Parcours Nord · 105 km');
    expect(name).toHaveAccessibleDescription(/COURSE_440063455/);

    fireEvent.click(screen.getByRole('button', { name: 'Créer le parcours' }));
    expect(onImport).toHaveBeenCalledWith(expect.objectContaining({ name: 'Parcours Nord · 105 km' }));
  });

  it('keeps a meaningful name without a hint', () => {
    render(<TracePreviewForm data={gpxPreview} onImport={vi.fn()} isLoading={false} />);
    const name = screen.getByRole('textbox', { name: 'Nom du Parcours' });
    expect(name).toHaveValue('NordEst_Tirlemont_105km');
    expect(name).not.toHaveAttribute('aria-describedby');
  });
});

describe('TracePreviewForm duplicate warning', () => {
  it('warns when the catalogue already holds a route with the same name', async () => {
    similarAction.mockResolvedValueOnce([{ id: 't1', name: 'Tirlemont Nord-Est', distanceKm: 104.6, reason: 'name' }]);
    render(<TracePreviewForm data={gpxPreview} onImport={vi.fn()} isLoading={false} />);
    expect(await screen.findByText('Un parcours proche existe déjà dans le catalogue', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tirlemont Nord-Est' }).getAttribute('href')).toBe('/traces/t1');
    expect(screen.getByText(/même nom/)).toBeTruthy();
    // The departure of the summary polyline is sent with the name and the distance.
    expect(similarAction).toHaveBeenCalledWith(expect.objectContaining({ start: [38.5, -120.2] }));
  });
});
