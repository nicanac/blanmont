/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import polylineCodec from '@mapbox/polyline';

const planRouteAction = vi.hoisted(() => vi.fn());
const loadPlannerTraceAction = vi.hoisted(() => vi.fn());
const routeLegAction = vi.hoisted(() => vi.fn());
const savePlannerTraceAction = vi.hoisted(() => vi.fn());
const importGpxTraceAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/admin/traces/planificateur/actions', () => ({ planRouteAction, loadPlannerTraceAction, routeLegAction, savePlannerTraceAction }));
vi.mock('@/app/import/garmin/actions', () => ({ importGpxTraceAction }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// The Leaflet map is not what is under test: a stub that says what it was given, and hands its callbacks over.
const map = vi.hoisted(() => ({ props: null as unknown }));
vi.mock('next/dynamic', () => ({
  default: () =>
    function PlannerMapStub(props: { editable: boolean; waypoints: unknown[] }): React.ReactElement {
      map.props = props;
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
import type { PlannerMapProps } from '@/app/admin/traces/planificateur/components/PlannerMap';
import type { PlanResult } from '@/app/features/planner/lib/plan';

const onMap = (): PlannerMapProps => map.props as PlannerMapProps;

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
  it('says so when the address asks for an unknown route', async () => {
    mount({ unknownTrace: true });
    expect(await screen.findByText(/Ce parcours n’existe pas dans le catalogue/)).toBeInTheDocument();
    expect(loadPlannerTraceAction).not.toHaveBeenCalled();
  });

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
      keyPoints: [],
    });
    mount({ initialTraceId: 'trace_1' });
    expect(await screen.findByText('Blanmont Namur')).toBeInTheDocument();
    expect(screen.getByText(/Parcours du catalogue/)).toBeInTheDocument();
    expect(screen.getByTestId('planner-map')).toHaveAttribute('data-editable', 'false');
  });

  describe('editing and stops', () => {
    const north: [number, number][] = Array.from({ length: 361 }, (_, i) => [50.6 + i * 0.001, 4.64]); // 40 km
    const stop = { id: 'node/1', kind: 'ravito', name: 'Chez Léa', lat: 50.8, lon: 4.64 };
    const candidate = { ...stop, id: 'node/2', kind: 'cafe', name: 'Le Peloton', type: 'Café', atM: 22_000, offM: 30, hours: 'Su 08:00-13:00' };
    const closed = { ...stop, id: 'node/3', kind: 'cafe', name: 'Le 6 heures', type: 'Café', atM: 21_000, offM: 10, hours: 'We 14:00-18:00' };
    const planOf = (polyline: string): PlanResult =>
      ({
        polyline, ele: null, lengthM: 40_000, ascentM: 200, durationS: 5760, speedKmh: 25, depart: '2026-12-20T08:00:00.000Z',
        wind: null, reverse: null, weather: null, kit: null, slots: [], notes: [], weatherError: null,
      }) as PlanResult;
    const search = vi.fn();

    beforeEach(() => {
      for (const mock of [routeLegAction, savePlannerTraceAction, importGpxTraceAction, search]) mock.mockReset();
      planRouteAction.mockImplementation(async ({ line }) => ({
        ok: true,
        plan: planOf(line.kind === 'polyline' ? line.polyline : polylineCodec.encode(line.waypoints)),
      }));
      loadPlannerTraceAction.mockResolvedValue({
        ok: true, name: 'Blanmont Nord', polyline: polylineCodec.encode(north), ele: null, ascentM: 200, distanceKm: 40, keyPoints: [stop],
      });
      search.mockImplementation(async () => new Response(JSON.stringify({ stops: [closed, candidate] })));
      vi.stubGlobal('fetch', search);
      savePlannerTraceAction.mockResolvedValue({ ok: true });
    });
    afterEach(() => vi.unstubAllGlobals());

    const load = async (): Promise<void> => {
      mount({ initialTraceId: 'trace_1' });
      expect(await screen.findByText('Chez Léa', {}, { timeout: 3000 })).toBeInTheDocument();
    };

    it('proposes the stops open when the group rides by, and saves the accepted ones on the trace', async () => {
      await load();
      expect(screen.queryByRole('button', { name: 'Enregistrer les arrêts' })).not.toBeInTheDocument();
      const add = await screen.findByRole('button', { name: 'Ajouter Le Peloton' }, { timeout: 3000 });
      expect(screen.getByText('Ouvert à cette heure')).toBeInTheDocument();
      expect(screen.queryByText('Le 6 heures')).not.toBeInTheDocument();
      fireEvent.click(add);

      const own = within(screen.getByRole('list', { name: 'Points clés du parcours' }));
      expect(own.getAllByRole('listitem')).toHaveLength(2);
      expect(search).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les arrêts' }));
      await waitFor(() => expect(savePlannerTraceAction).toHaveBeenCalledTimes(1));
      expect(savePlannerTraceAction.mock.calls[0][0]).toEqual({
        id: 'trace_1',
        keyPoints: [stop, { id: 'node/2', kind: 'cafe', name: 'Le Peloton', lat: 50.8, lon: 4.64 }],
      });
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Enregistrer les arrêts' })).not.toBeInTheDocument());
    });

    it('lists every café of the line on demand, the closed one marked', async () => {
      await load();
      await screen.findByRole('button', { name: 'Ajouter Le Peloton' }, { timeout: 3000 });
      fireEvent.click(screen.getByRole('button', { name: /^Café/ }));
      expect(screen.getByText('Le 6 heures')).toBeInTheDocument();
      expect(screen.getByText('Fermé à cette heure')).toBeInTheDocument();
    });

    it('reroutes only the stretch of a moved point, undoes it, and replaces the trace after a confirmation', async () => {
      await load();
      fireEvent.click(screen.getByRole('button', { name: 'Modifier le tracé' }));
      const before = onMap().waypoints;
      expect(before.length).toBeGreaterThan(5);
      expect(onMap()).toMatchObject({ editable: true, extendable: false });

      const to: [number, number] = [before[2][0], 4.67];
      routeLegAction.mockResolvedValue({ ok: true, points: [before[1], to, before[3]], ele: null });
      await act(async () => onMap().onMove(2, to));
      expect(routeLegAction).toHaveBeenCalledWith(expect.objectContaining({ waypoints: [before[1], to, before[3]] }));
      expect(onMap().waypoints).toEqual([...before.slice(0, 2), to, ...before.slice(3)]);

      fireEvent.click(screen.getByRole('button', { name: /Annuler le dernier/ }));
      expect(onMap().waypoints).toEqual(before);
      await act(async () => onMap().onMove(2, to));

      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const save = screen.getByRole('button', { name: 'Mettre à jour ce parcours' });
      // Not before the plan of the new line is there: the figures would be those of the old one.
      expect(save).toBeDisabled();
      await waitFor(() => expect(save).toBeEnabled(), { timeout: 3000 });
      fireEvent.click(save);
      await waitFor(() => expect(savePlannerTraceAction).toHaveBeenCalledTimes(1));
      expect(confirm).toHaveBeenCalledTimes(1);
      const { line } = savePlannerTraceAction.mock.calls[0][0];
      expect(polylineCodec.decode(line.polyline)).toContainEqual(to);
      expect(line).toMatchObject({ distance: 40, elevation: 200 });
    });

    it('reshapes a loaded line pulled straight from the map, without opening the edition first', async () => {
      await load();
      expect(onMap().editable).toBe(false);
      const from = north[100];
      const to: [number, number] = [from[0], 4.67];
      const [prev, next] = onMap().neighboursOf(from);
      routeLegAction.mockResolvedValue({ ok: true, points: [prev, to, next], ele: null });
      await act(async () => onMap().onReshape(from, to));
      expect(routeLegAction).toHaveBeenCalledWith(expect.objectContaining({ waypoints: [prev, to, next] }));
      // The numbered points show up, the new one among them, and the new road is drawn before its plan is there.
      expect(onMap().editable).toBe(true);
      expect(onMap().waypoints).toContainEqual(to);
      expect(onMap().line).toContainEqual(to);
      expect(onMap().runs).toEqual([expect.objectContaining({ pending: true })]);
    });

    it('goes back and forward with the keyboard, and straight to a step from the list', async () => {
      await load();
      act(() => onMap().onPlace('eau', [50.65, 4.641]));
      act(() => onMap().onPlace('cafe', [50.7, 4.641]));
      const stops = (): number => onMap().keyPoints.length;
      expect(stops()).toBe(3);

      fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
      expect(stops()).toBe(2);
      expect(screen.getByText('Annulé : Arrêt ajouté : Pause café')).toBeInTheDocument();
      fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
      expect(stops()).toBe(1);
      fireEvent.keyDown(document.body, { key: 'Z', ctrlKey: true, shiftKey: true });
      expect(stops()).toBe(2);
      fireEvent.keyDown(document.body, { key: 'y', ctrlKey: true });
      expect(stops()).toBe(3);
      fireEvent.keyDown(document.body, { key: 'y', ctrlKey: true });
      expect(stops()).toBe(3);

      // A text field keeps its own undo.
      fireEvent.keyDown(screen.getByLabelText('Allure (km/h)'), { key: 'z', ctrlKey: true });
      expect(stops()).toBe(3);

      fireEvent.click(screen.getByRole('button', { name: /Voir l’historique/ }));
      const list = within(screen.getByRole('region', { name: 'Historique' }));
      expect(list.getAllByRole('listitem')).toHaveLength(3);
      fireEvent.click(list.getByRole('button', { name: /« Blanmont Nord » ouvert/ }));
      expect(stops()).toBe(1);
      expect(list.getByRole('button', { name: /« Blanmont Nord » ouvert/ })).toHaveAttribute('aria-current', 'step');
      expect(screen.queryByRole('button', { name: 'Enregistrer les arrêts' })).not.toBeInTheDocument();
      // The undone steps stay until the next edit takes their place.
      expect(list.getAllByRole('listitem')).toHaveLength(3);
      act(() => onMap().onPlace('autre', [50.7, 4.641]));
      expect(list.getAllByRole('listitem')).toHaveLength(2);
    });

    it('brings a trace taken off by mistake back at once, without asking for its plan again', async () => {
      await load();
      const asked = planRouteAction.mock.calls.length;
      fireEvent.click(screen.getByRole('button', { name: 'Retirer' }));
      expect(onMap().line).toHaveLength(0);
      fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
      expect(await screen.findByText('Chez Léa')).toBeInTheDocument();
      expect(onMap().line.length).toBeGreaterThan(300);
      await new Promise((r) => setTimeout(r, 600));
      expect(planRouteAction).toHaveBeenCalledTimes(asked);
    });

    it('drops the stretch being routed when it is undone', async () => {
      await load();
      fireEvent.click(screen.getByRole('button', { name: 'Modifier le tracé' }));
      const before = onMap().waypoints;
      let answer: (leg: unknown) => void = () => {};
      routeLegAction.mockReturnValue(new Promise((r) => (answer = r)));
      act(() => void onMap().onMove(2, [before[2][0], 4.67]));
      expect(onMap().grabbable).toBe(false);
      fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
      expect(onMap().grabbable).toBe(true);
      await act(async () => answer({ ok: true, points: [before[1], [before[2][0], 4.67], before[3]], ele: null }));
      expect(onMap().waypoints).toEqual(before);
    });

    it('offers to save again when a saved edit is undone', async () => {
      await load();
      act(() => onMap().onPlace('eau', [50.65, 4.641]));
      const save = (): HTMLElement | null => screen.queryByRole('button', { name: 'Enregistrer les arrêts' });
      fireEvent.click(save()!);
      await waitFor(() => expect(save()).not.toBeInTheDocument());
      fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
      expect(save()).toBeInTheDocument();
      fireEvent.keyDown(document.body, { key: 'y', ctrlKey: true });
      expect(save()).not.toBeInTheDocument();
    });

    it('keeps the line and says why when the stretch cannot be routed', async () => {
      await load();
      fireEvent.click(screen.getByRole('button', { name: 'Modifier le tracé' }));
      const before = onMap().waypoints;
      routeLegAction.mockResolvedValue({ ok: false, error: 'Itinéraire impossible : hors carte.' });
      await act(async () => onMap().onMove(1, [0, 0]));
      expect(onMap().waypoints).toEqual(before);
      expect(await screen.findByRole('alert')).toHaveTextContent('hors carte');
    });

    it('places, renames and removes a stop of one’s own', async () => {
      await load();
      fireEvent.click(screen.getByRole('button', { name: 'Eau' }));
      expect(onMap().placing).toBe('eau');
      act(() => onMap().onPlace('eau', [50.65, 4.641]));
      expect(onMap().placing).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Point d’eau.*renommer/ }));
      const input = screen.getByRole('textbox', { name: /Nom du point clé/ });
      fireEvent.change(input, { target: { value: 'Fontaine de Nil' } });
      fireEvent.blur(input);
      expect(onMap().keyPoints.map((p) => p.name)).toEqual(['Fontaine de Nil', 'Chez Léa']);
      fireEvent.click(screen.getByRole('button', { name: 'Retirer Fontaine de Nil' }));
      expect(onMap().keyPoints.map((p) => p.name)).toEqual(['Chez Léa']);
    });

    it('says when the stops cannot be looked up and tries again', async () => {
      search.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'OpenStreetMap ne répond pas pour le moment.' }), { status: 503 }));
      await load();
      expect(await screen.findByText('OpenStreetMap ne répond pas pour le moment.', {}, { timeout: 3000 })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
      expect(await screen.findByRole('button', { name: 'Ajouter Le Peloton' }, { timeout: 3000 })).toBeInTheDocument();
    });

    it('inserts a point in a drawn route between its neighbours, and removes one', async () => {
      mount();
      act(() => onMap().onAdd([50.6, 4.64]));
      act(() => onMap().onAdd([50.7, 4.64]));
      act(() => onMap().onAdd([50.8, 4.64]));
      await waitFor(() => expect(onMap().line).toHaveLength(3), { timeout: 3000 });
      act(() => onMap().onInsert([50.75, 4.64]));
      expect(onMap().waypoints.map((p) => p[0])).toEqual([50.6, 50.7, 50.75, 50.8]);
      act(() => onMap().onRemove(1));
      expect(onMap().waypoints.map((p) => p[0])).toEqual([50.6, 50.75, 50.8]);
    });

    it('reshapes a drawn route pulled from the map', async () => {
      mount();
      act(() => onMap().onAdd([50.6, 4.64]));
      act(() => onMap().onAdd([50.7, 4.64]));
      await waitFor(() => expect(onMap().line).toHaveLength(2), { timeout: 3000 });
      await act(async () => onMap().onReshape([50.65, 4.64], [50.65, 4.7]));
      expect(onMap().waypoints).toEqual([[50.6, 4.64], [50.65, 4.7], [50.7, 4.64]]);
      expect(routeLegAction).not.toHaveBeenCalled();
    });
  });

  it('fills the screen with the map, opens the panel on demand and leaves with Échap', async () => {
    mount();
    await act(async () => {}); // the blank page settles
    const map = screen.getByTestId('planner-map');
    fireEvent.click(screen.getByRole('button', { name: 'Plein écran' }));
    expect(screen.getByRole('dialog', { name: 'Planificateur en plein écran' })).toContainElement(map);
    expect(screen.queryByRole('complementary', { name: 'Panneau du parcours' })).not.toBeInTheDocument();
    // A problem is said on the map while the panel that says it is away.
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le panneau' }));
    expect(screen.getByRole('complementary', { name: 'Panneau du parcours' })).toBeInTheDocument();
    chooseFile(gpxFile(GPX, 'enorme.gpx', 26_000_000));
    expect(await screen.findByRole('alert')).toHaveTextContent('trop lourd');
    fireEvent.click(screen.getByRole('button', { name: 'Masquer le panneau' }));
    expect(screen.getByRole('alert')).toHaveTextContent('trop lourd');

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Panneau du parcours' })).toBeInTheDocument();
    // The same map all along: its view and what is being edited stay.
    expect(screen.getByTestId('planner-map')).toBe(map);
  });

  it('follows the browser out of its own full screen', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Plein écran' }));
    fireEvent(document, new Event('fullscreenchange'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disables the catalogue picker when no trace has a line', () => {
    mount();
    expect(screen.getByText('Aucun parcours avec un tracé')).toBeInTheDocument();
  });
});
