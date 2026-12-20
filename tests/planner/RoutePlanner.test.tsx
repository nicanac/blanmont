/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import polylineCodec from '@mapbox/polyline';

const planRouteAction = vi.hoisted(() => vi.fn());
const loadPlannerTraceAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/admin/traces/planificateur/actions', () => ({ planRouteAction, loadPlannerTraceAction }));
vi.mock('@/app/import/garmin/actions', () => ({ importGpxTraceAction: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// The Leaflet map is not what is under test: a stub that says what it was given.
vi.mock('next/dynamic', () => ({
  default: () =>
    function PlannerMapStub(props: { editable: boolean; waypoints: unknown[] }): React.ReactElement {
      return <div data-testid="planner-map" data-editable={String(props.editable)} data-waypoints={props.waypoints.length} />;
    },
}));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/features/import/components/TracePreviewForm', () => ({ default: () => null }));

import RoutePlanner from '@/app/admin/traces/planificateur/components/RoutePlanner';

const HOME: [number, number] = [50.6231, 4.6422];

const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Boucle de Chastre</name><trkseg>
<trkpt lat="50.6231" lon="4.6422"><ele>100</ele></trkpt>
<trkpt lat="50.6331" lon="4.6522"><ele>110</ele></trkpt>
<trkpt lat="50.6431" lon="4.6422"><ele>120</ele></trkpt>
</trkseg></trk></gpx>`;

/** A File whose text() works in jsdom, whatever the jsdom version. */
function gpxFile(text: string, name = 'boucle.gpx', size?: number): File {
  const file = new File([text], name, { type: 'application/gpx+xml' });
  Object.defineProperty(file, 'text', { value: async () => text });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
  return file;
}

function chooseFile(file: File): void {
  fireEvent.change(screen.getByLabelText(/vérifier un fichier GPX/), { target: { files: [file] } });
}

function mount(props: Partial<React.ComponentProps<typeof RoutePlanner>> = {}) {
  return render(<RoutePlanner home={HOME} traces={[]} {...props} />);
}

describe('RoutePlanner (back-office route planner)', () => {
  beforeEach(() => {
    planRouteAction.mockReset();
    loadPlannerTraceAction.mockReset();
    planRouteAction.mockResolvedValue({ ok: false, error: 'Les prévisions de vent sont indisponibles.' });
  });

  it('opens on an empty map with the club start offered and nothing to undo', () => {
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Planificateur de parcours' })).toBeInTheDocument();
    expect(screen.getByText('Cliquez le départ sur la carte, puis chaque endroit où passe la sortie')).toBeInTheDocument();
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-editable', 'true');
    expect(screen.getByRole('button', { name: /Départ Place de la Féchère/ })).toBeEnabled();
    for (const name of [/Annuler le dernier/, /Retour au départ/, /Effacer/, /Inverser le sens/]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    expect(planRouteAction).not.toHaveBeenCalled();
  });

  it('places the club start, then waits for a second point before asking for a plan', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: /Départ Place de la Féchère/ }));
    expect(screen.getByText('Un point placé. Cliquez le prochain endroit de passage.')).toBeInTheDocument();
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-waypoints', '1');
    // The start button is replaced by the editing ones; one point is not a route yet.
    expect(screen.queryByRole('button', { name: /Départ Place de la Féchère/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Annuler le dernier/ })).toBeEnabled();
    await new Promise((r) => setTimeout(r, 600));
    expect(planRouteAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Effacer/ }));
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-waypoints', '0');
  });

  it('takes a GPX file as a fixed line, asks the planner about it and shows its answer', async () => {
    mount();
    chooseFile(gpxFile(GPX));

    expect(await screen.findByText('Boucle de Chastre')).toBeInTheDocument();
    expect(screen.getByText(/Fichier GPX/)).toBeInTheDocument();
    expect(screen.getByText('(3 points)')).toBeInTheDocument();
    // A fixed line is not edited by clicks.
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-editable', 'false');
    expect(screen.getByRole('button', { name: /Inverser le sens/ })).toBeEnabled();

    await waitFor(() => expect(planRouteAction).toHaveBeenCalledTimes(1), { timeout: 3000 });
    const asked = planRouteAction.mock.calls[0][0];
    expect(asked.line.kind).toBe('polyline');
    expect(polylineCodec.decode(asked.line.polyline)).toHaveLength(3);
    expect(asked.line.ele).toEqual([100, 110, 120]);
    expect(asked.speedKmh).toBeGreaterThanOrEqual(10);
    expect(await screen.findByRole('alert')).toHaveTextContent('Les prévisions de vent sont indisponibles.');
  });

  it('lets the admin drop the file and start again from the map', async () => {
    mount();
    chooseFile(gpxFile(GPX));
    fireEvent.click(await screen.findByRole('button', { name: /Retirer/ }));
    expect(screen.queryByText('Boucle de Chastre')).not.toBeInTheDocument();
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-editable', 'true');
    expect(screen.getByRole('button', { name: /Départ Place de la Féchère/ })).toBeInTheDocument();
  });

  it('says so when a file holds no track, instead of failing silently', async () => {
    mount();
    chooseFile(gpxFile('<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"></gpx>', 'vide.gpx'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Aucune trace trouvée dans ce fichier GPX.');
    expect(planRouteAction).not.toHaveBeenCalled();
  });

  it('refuses a file over 25 Mo before reading it', async () => {
    mount();
    chooseFile(gpxFile(GPX, 'enorme.gpx', 26_000_000));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce fichier est trop lourd (25 Mo au plus).');
  });

  it('loads the catalogue trace handed over in the address, and reports a trace that is gone', async () => {
    loadPlannerTraceAction.mockResolvedValue({ ok: false, error: 'Ce parcours n’existe plus dans le catalogue.' });
    mount({ initialTraceId: 'trace_missing' });
    await waitFor(() => expect(loadPlannerTraceAction).toHaveBeenCalledWith('trace_missing'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce parcours n’existe plus dans le catalogue.');
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-editable', 'true');
  });

  it('plots a catalogue trace as a fixed line named after it', async () => {
    loadPlannerTraceAction.mockResolvedValue({
      ok: true,
      name: 'Blanmont Namur',
      polyline: polylineCodec.encode([HOME, [50.64, 4.66], [50.66, 4.64]]),
      ele: [100, 120, 110],
      ascentM: 40,
      distanceKm: 12,
    });
    mount({ initialTraceId: 'trace_1' });
    expect(await screen.findByText('Blanmont Namur')).toBeInTheDocument();
    expect(screen.getByText(/Parcours du catalogue/)).toBeInTheDocument();
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-editable', 'false');
  });

  it('disables the catalogue picker when no trace has a line', () => {
    mount();
    expect(screen.getByText('Aucun parcours avec un tracé')).toBeInTheDocument();
  });
});
