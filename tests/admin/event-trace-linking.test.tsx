/**
 * @vitest-environment jsdom
 */
import React, { useState } from 'react';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { toast } from 'sonner';
import EventTraceLinker from '@/app/admin/traces/components/EventTraceLinker';
import EventTraceFields, { type EventTraceValue } from '@/app/admin/events/components/EventTraceFields';
import type { TraceLinksPayload } from '@/app/lib/event-trace';
import { pick, selectOptions, selectValue } from '@/tests/utils/select';
import { clearForecastCache } from '@/app/lib/weather';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const PAYLOAD: TraceLinksPayload = {
  traces: [
    { id: 'dyle', name: 'Vallée de la Dyle', distance: 85, elevation: 950, link: 'https://f.io/dyle.gpx' },
    { id: 'villers', name: 'Abbaye de Villers', distance: 62, link: 'https://www.komoot.com/tour/9' },
  ],
  events: [
    { id: 'sat', isoDate: '2026-11-28', location: 'Blanmont', group: 'Blanmont', distances: '60-85', traces: [] },
    {
      id: 'sun',
      isoDate: '2026-11-29',
      location: 'Gembloux',
      group: 'Gravel',
      traceId: 'villers',
      gpxUrl: 'https://www.komoot.com/tour/9',
      traces: [{ label: '', traceId: 'villers', gpxUrl: 'https://www.komoot.com/tour/9' }],
    },
  ],
};

/** fetch stub: the trace-links GET answers `links`, every PUT answers `put`. */
function stubFetch(links: Response, put: () => Response = () => Response.json({ success: true })) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) =>
    Promise.resolve(init?.method === 'PUT' ? put() : links.clone())
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The save button of a ride's form (the only submit button). */
const saveButton = (form: HTMLElement): HTMLElement =>
  within(form)
    .getAllByRole('button')
    .find((b) => b.getAttribute('type') === 'submit') as HTMLElement;

const putCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'PUT')
    .map(([url, init]) => [url, JSON.parse(init.body)]);

describe('Linking a catalog trace to a ride (#255)', () => {
  beforeEach(() => {
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.warning).mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('EventTraceLinker (/admin/traces)', () => {
    it('lists the upcoming rides with the trace each one follows', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(<EventTraceLinker />);

      const list = await screen.findByRole('list');
      const rows = within(list).getAllByRole('form');
      expect(rows).toHaveLength(2);
      expect(within(rows[0]).getByText('Aucune trace')).toBeInTheDocument();
      expect(within(rows[1]).getByText('Abbaye de Villers', { selector: 'span' })).toBeInTheDocument();
      expect(screen.getByText('2 sorties à venir')).toBeInTheDocument();
      // Nothing to save until a different trace is picked.
      for (const row of rows) expect(saveButton(row)).toBeDisabled();
    });

    it('offers « Nouvelle trace » on every ride, to add a route missing from the catalogue', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(<EventTraceLinker />);

      for (const row of within(await screen.findByRole('list')).getAllByRole('form')) {
        expect(within(row).getByRole('link', { name: /Nouvelle trace/ })).toHaveAttribute('href', '/admin/add-trace');
      }
    });

    it('links the picked trace on submit only, then shows it', async () => {
      const fetchMock = stubFetch(Response.json(PAYLOAD));
      render(<EventTraceLinker />);
      const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');

      pick(within(saturday).getByLabelText('Trace du catalogue'), 'dyle');
      expect(putCalls(fetchMock)).toEqual([]); // no auto-save on change

      fireEvent.click(within(saturday).getByRole('button', { name: /Lier/ }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(putCalls(fetchMock)).toEqual([
        ['/api/admin/events/sat', { traces: [{ label: '', traceId: 'dyle' }] }],
      ]);
      expect(within(saturday).getByText('Vallée de la Dyle', { selector: 'span' })).toBeInTheDocument();
      expect(saveButton(saturday)).toBeDisabled();
    });

    it('shows the group field on a ride with a single trace and saves the group picked', async () => {
      const fetchMock = stubFetch(Response.json(PAYLOAD));
      render(<EventTraceLinker />);
      const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');

      // One trace, no label yet: the group picker is there all the same.
      expect(within(saturday).queryByRole('group', { name: /Trace 2/ })).not.toBeInTheDocument();
      expect(selectValue(within(saturday).getByLabelText('Groupe ou distance'))).toBe('');

      pick(within(saturday).getByLabelText('Groupe ou distance'), '85 km');
      pick(within(saturday).getByLabelText('Trace du catalogue'), 'dyle');
      fireEvent.click(saveButton(saturday));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(putCalls(fetchMock)).toEqual([
        ['/api/admin/events/sat', { traces: [{ label: '85 km', traceId: 'dyle' }] }],
      ]);
    });

    it('removes a linked trace and its link', async () => {
      const fetchMock = stubFetch(Response.json(PAYLOAD));
      render(<EventTraceLinker />);
      const [, sunday] = within(await screen.findByRole('list')).getAllByRole('form');

      pick(within(sunday).getByLabelText('Trace du catalogue'), '');
      fireEvent.click(within(sunday).getByRole('button', { name: 'Retirer' }));

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(putCalls(fetchMock)).toEqual([['/api/admin/events/sun', { traces: [] }]]);
      expect(within(sunday).getByText('Aucune trace')).toBeInTheDocument();
    });

    describe('several traces on one ride', () => {
      const SUNDAY_TWO: TraceLinksPayload = {
        ...PAYLOAD,
        events: [
          PAYLOAD.events[0],
          {
            ...PAYLOAD.events[1],
            traces: [
              { label: 'GR1', traceId: 'dyle', gpxUrl: 'https://f.io/dyle.gpx' },
              { label: 'GR2', traceId: 'villers', gpxUrl: 'https://www.komoot.com/tour/9' },
            ],
          },
        ],
      };

      it('lists every trace of a ride with its group', async () => {
        stubFetch(Response.json(SUNDAY_TWO));
        render(<EventTraceLinker />);
        const [, sunday] = within(await screen.findByRole('list')).getAllByRole('form');

        expect(within(sunday).getByText('GR1 : Vallée de la Dyle', { selector: 'span' })).toBeInTheDocument();
        expect(within(sunday).getByText('GR2 : Abbaye de Villers', { selector: 'span' })).toBeInTheDocument();
        const first = within(sunday).getByRole('group', { name: /Trace 1/ });
        expect(selectValue(within(first).getByLabelText('Groupe ou distance'))).toBe('GR1');
        expect(selectValue(within(first).getByLabelText('Trace du catalogue'))).toBe('dyle');
        expect(within(sunday).getByRole('group', { name: /Trace 2/ })).toBeInTheDocument();
        expect(saveButton(sunday)).toBeDisabled();
      });

      it('adds a trace per group or distance and saves the whole list at once', async () => {
        const fetchMock = stubFetch(Response.json(PAYLOAD));
        render(<EventTraceLinker />);
        const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');

        pick(within(saturday).getByLabelText('Trace du catalogue'), 'dyle');
        fireEvent.click(within(saturday).getByRole('button', { name: /Ajouter une trace/ }));

        const first = within(saturday).getByRole('group', { name: /Trace 1/ });
        const second = within(saturday).getByRole('group', { name: /Trace 2/ });
        // The new row's label field takes the focus; the ride's distances are offered as labels.
        await waitFor(() => expect(within(second).getByLabelText('Groupe ou distance')).toHaveFocus());
        const options = selectOptions(within(second).getByLabelText('Groupe ou distance')).map((o) => o.value);
        expect(options).toEqual(expect.arrayContaining(['60 km', '85 km']));

        pick(within(first).getByLabelText('Groupe ou distance'), '85 km');
        pick(within(second).getByLabelText('Groupe ou distance'), '60 km');
        pick(within(second).getByLabelText('Trace du catalogue'), 'villers');
        expect(putCalls(fetchMock)).toEqual([]);
        fireEvent.click(saveButton(saturday));

        await waitFor(() =>
          expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^2 traces enregistrées pour la sortie du .*28 novembre 2026$/))
        );
        expect(putCalls(fetchMock)).toEqual([
          [
            '/api/admin/events/sat',
            {
              traces: [
                { label: '85 km', traceId: 'dyle' },
                { label: '60 km', traceId: 'villers' },
              ],
            },
          ],
        ]);
        expect(within(saturday).getByText('85 km : Vallée de la Dyle', { selector: 'span' })).toBeInTheDocument();
        expect(saveButton(saturday)).toBeDisabled();
      });

      it('removes one trace, the next one becoming the main trace', async () => {
        const fetchMock = stubFetch(Response.json(SUNDAY_TWO));
        render(<EventTraceLinker />);
        const [, sunday] = within(await screen.findByRole('list')).getAllByRole('form');

        fireEvent.click(within(sunday).getByRole('button', { name: 'Retirer la trace 1' }));
        await waitFor(() => expect(within(sunday).getByRole('button', { name: /Ajouter une trace/ })).toHaveFocus());
        fireEvent.click(saveButton(sunday));

        await waitFor(() => expect(toast.success).toHaveBeenCalled());
        expect(putCalls(fetchMock)).toEqual([
          ['/api/admin/events/sun', { traces: [{ label: 'GR2', traceId: 'villers' }] }],
        ]);
        // Back to one trace: no remove button, the label stays since it has one.
        expect(within(sunday).queryByRole('button', { name: /Retirer la trace/ })).not.toBeInTheDocument();
        expect(selectValue(within(sunday).getByLabelText('Groupe ou distance'))).toBe('GR2');
      });

      it('keeps a link typed by hand when the other traces change', async () => {
        const fetchMock = stubFetch(
          Response.json({
            ...PAYLOAD,
            events: [
              {
                ...PAYLOAD.events[0],
                traces: [
                  { label: 'GR1', traceId: '', gpxUrl: 'https://www.strava.com/routes/1' },
                  { label: 'GR2', traceId: '', gpxUrl: '' },
                ],
              },
            ],
          })
        );
        render(<EventTraceLinker />);
        const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');
        const first = within(saturday).getByRole('group', { name: /Trace 1/ });
        const second = within(saturday).getByRole('group', { name: /Trace 2/ });

        expect(within(first).getByLabelText('Trace du catalogue')).toHaveTextContent('Lien saisi à la main (conservé)');
        pick(within(second).getByLabelText('Trace du catalogue'), 'villers');
        fireEvent.click(saveButton(saturday));

        await waitFor(() => expect(toast.success).toHaveBeenCalled());
        expect(putCalls(fetchMock)).toEqual([
          [
            '/api/admin/events/sat',
            {
              traces: [
                { label: 'GR1', gpxUrl: 'https://www.strava.com/routes/1' },
                { label: 'GR2', traceId: 'villers' },
              ],
            },
          ],
        ]);
      });

      it('stops at the maximum number of traces', async () => {
        stubFetch(
          Response.json({
            ...PAYLOAD,
            events: [
              {
                ...PAYLOAD.events[0],
                traces: Array.from({ length: 6 }, (_, i) => ({
                  label: `${60 + i * 10} km`,
                  traceId: 'dyle',
                  gpxUrl: 'https://f.io/dyle.gpx',
                })),
              },
            ],
          })
        );
        render(<EventTraceLinker />);
        const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');

        expect(within(saturday).getByRole('button', { name: '6 traces au plus' })).toBeDisabled();
      });
    });

    it('shows the server reason when the link is refused, and keeps the ride as it was', async () => {
      stubFetch(Response.json(PAYLOAD), () =>
        Response.json({ error: 'Trace introuvable dans le catalogue' }, { status: 404 })
      );
      render(<EventTraceLinker />);
      const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');

      pick(within(saturday).getByLabelText('Trace du catalogue'), 'dyle');
      fireEvent.click(within(saturday).getByRole('button', { name: /Lier/ }));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Trace introuvable dans le catalogue'));
      expect(within(saturday).getByText('Aucune trace')).toBeInTheDocument();
    });

    it('is hidden without access to the Événements section', async () => {
      const fetchMock = stubFetch(Response.json({ error: 'Forbidden' }, { status: 403 }));
      const { container } = render(<EventTraceLinker />);

      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      await waitFor(() => expect(container).toBeEmptyDOMElement());
    });
  });

  describe('Wind advice (trace linker)', () => {
    /** Hourly forecast for the two rides: `dir` (degrees) at `speed` km/h all day. */
    const forecast = (dir: number, speed = 25) => {
      const time = ['2026-11-28', '2026-11-29'].flatMap((d) =>
        Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`)
      );
      const all = (v: number) => time.map(() => v);
      return {
        hourly: {
          time,
          temperature_2m: all(8),
          apparent_temperature: all(6),
          precipitation_probability: all(10),
          precipitation: all(0),
          weather_code: all(3),
          wind_speed_10m: all(speed),
          wind_direction_10m: all(dir),
          wind_gusts_10m: all(speed * 1.8),
          uv_index: all(1),
          is_day: all(1),
        },
      };
    };
    const WINDY: TraceLinksPayload = {
      ...PAYLOAD,
      traces: [
        { ...PAYLOAD.traces[0], direction: { code: 'SO', bearing: 225 } },
        { ...PAYLOAD.traces[1], direction: { code: 'NE', bearing: 45 } },
      ],
    };

    /** fetch stub: Open-Meteo answers the forecasts in turn (the last one repeats), the rest the links. */
    function stubWindFetch(...forecasts: object[]) {
      let call = 0;
      const fetchMock = vi.fn((url: string) => {
        if (String(url).includes('open-meteo')) {
          const body = forecasts[Math.min(call++, forecasts.length - 1)];
          return Promise.resolve(Response.json(body));
        }
        return Promise.resolve(Response.json(WINDY));
      });
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }

    beforeEach(() => clearForecastCache());

    it('advises heading out into the wind and picks a suggested trace on click, saved with « Lier »', async () => {
      const fetchMock = stubWindFetch(forecast(225));
      render(<EventTraceLinker />);
      const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');

      expect(
        await within(saturday).findByText('Conseil : partir vers le Sud-Ouest, face au vent, pour rentrer vent dans le dos.')
      ).toBeInTheDocument();
      expect(within(saturday).getByText(/de Sud-Ouest · 25 km\/h · rafales 45 km\/h/)).toBeInTheDocument();

      const suggestions = within(saturday).getByRole('group', { name: 'Traces qui partent vers le Sud-Ouest' });
      fireEvent.click(within(suggestions).getByRole('button', { name: /Vallée de la Dyle/ }));

      expect(selectValue(within(saturday).getByLabelText('Trace du catalogue'))).toBe('dyle');
      expect(within(suggestions).getByRole('button', { name: /Vallée de la Dyle/ })).toBeDisabled();
      expect(putCalls(fetchMock)).toEqual([]); // nothing stored before « Lier »
      expect(saveButton(saturday)).toBeEnabled();
    });

    it('flags a linked trace whose way home is into the wind', async () => {
      stubWindFetch(forecast(225));
      render(<EventTraceLinker />);
      const [, sunday] = within(await screen.findByRole('list')).getAllByRole('form');
      expect(await within(sunday).findByText('Retour face au vent')).toBeInTheDocument();
    });

    it('follows the wind when the forecast is read again', async () => {
      stubWindFetch(forecast(225), forecast(45));
      render(<EventTraceLinker />);
      const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');
      await within(saturday).findByText(/partir vers le Sud-Ouest/);

      fireEvent.click(screen.getByRole('button', { name: 'Actualiser le vent' }));

      expect(await within(saturday).findByText(/partir vers le Nord-Est/)).toBeInTheDocument();
      expect(within(saturday).getByRole('button', { name: /Abbaye de Villers/ })).toBeInTheDocument();
    });

    it('says nothing to follow when the wind is light', async () => {
      stubWindFetch(forecast(225, 6));
      render(<EventTraceLinker />);
      const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');
      expect(await within(saturday).findByText('Vent faible : toutes les directions conviennent.')).toBeInTheDocument();
      expect(within(saturday).queryByText(/Conseil/)).not.toBeInTheDocument();
    });

    it('stays usable when the forecast cannot be read', async () => {
      stubFetch(Response.json(WINDY));
      render(<EventTraceLinker />);
      expect(await screen.findByText('Vent : prévision indisponible.')).toBeInTheDocument();
      const [saturday] = within(screen.getByRole('list')).getAllByRole('form');
      expect(within(saturday).queryByText(/Conseil/)).not.toBeInTheDocument();
    });
  });

  describe('Ride traces → catalogue (#263)', () => {
    const BUTTON = { name: 'Ajouter les traces des sorties au catalogue' };
    const AFTER: TraceLinksPayload = {
      ...PAYLOAD,
      events: [
        {
          ...PAYLOAD.events[0],
          traceId: 'dyle',
          gpxUrl: 'https://f.io/dyle.gpx',
          traces: [{ label: '', traceId: 'dyle', gpxUrl: 'https://f.io/dyle.gpx' }],
        },
        PAYLOAD.events[1],
      ],
    };

    /** GET trace-links answers `links` in turn; each POST of the backfill answers the next report. */
    function stubBackfill(links: TraceLinksPayload[], reports: (Record<string, number> | number)[]) {
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          const next = reports.shift();
          return Promise.resolve(
            typeof next === 'number' ? new Response('{}', { status: next }) : Response.json(next)
          );
        }
        return Promise.resolve(Response.json(links.length > 1 ? links.shift() : links[0]));
      });
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }
    const posts = (fetchMock: ReturnType<typeof vi.fn>) =>
      fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => url);

    it('runs until no ride is left, sums the runs, then shows the rides as linked', async () => {
      const fetchMock = stubBackfill(
        [PAYLOAD, AFTER],
        [
          { linked: 2, created: 1, failed: 0, remaining: 3 },
          { linked: 3, created: 2, failed: 0, remaining: 0 },
        ]
      );
      render(<EventTraceLinker />);

      fireEvent.click(await screen.findByRole('button', BUTTON));

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith('5 sorties liées · 3 traces ajoutées au catalogue')
      );
      expect(posts(fetchMock)).toEqual(['/api/admin/events/trace-catalog', '/api/admin/events/trace-catalog']);
      const [saturday] = within(await screen.findByRole('list')).getAllByRole('form');
      await waitFor(() =>
        expect(within(saturday).getByText('Vallée de la Dyle', { selector: 'span' })).toBeInTheDocument()
      );
    });

    it('stops when a run links nothing and says what is left', async () => {
      const fetchMock = stubBackfill([PAYLOAD], [{ linked: 0, created: 0, failed: 1, remaining: 1 }]);
      render(<EventTraceLinker />);

      fireEvent.click(await screen.findByRole('button', BUTTON));

      await waitFor(() =>
        expect(toast.warning).toHaveBeenCalledWith(
          '0 sortie liée · 0 trace ajoutée au catalogue · 1 à reprendre : relancez plus tard.'
        )
      );
      expect(posts(fetchMock)).toHaveLength(1);
    });

    it('says so when every ride is already in the catalogue', async () => {
      stubBackfill([PAYLOAD], [{ linked: 0, created: 0, failed: 0, remaining: 0 }]);
      render(<EventTraceLinker />);

      fireEvent.click(await screen.findByRole('button', BUTTON));

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith('Toutes les traces des sorties sont déjà dans le catalogue.')
      );
    });

    it('shows an error and stays usable when the server refuses', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      stubBackfill([PAYLOAD], [500]);
      render(<EventTraceLinker />);
      const button = await screen.findByRole('button', BUTTON);

      fireEvent.click(button);

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Impossible d'ajouter les traces des sorties au catalogue")
      );
      expect(button).toBeEnabled();
    });
  });

  describe('EventTraceFields (event forms)', () => {
    const row = (over: Partial<EventTraceValue> = {}): EventTraceValue => ({
      label: '',
      traceId: '',
      gpxUrl: '',
      ...over,
    });
    function Form({ initial, distances }: { initial: EventTraceValue[]; distances?: string }) {
      const [value, setValue] = useState(initial);
      return (
        <>
          <EventTraceFields value={value} onChange={setValue} distances={distances} />
          <output data-testid="value">{JSON.stringify(value)}</output>
        </>
      );
    }
    const current = () => JSON.parse(screen.getByTestId('value').textContent || '{}');

    it('fills and locks the link from the picked trace', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(<Form initial={[row()]} />);
      const select = screen.getByLabelText('Trace du catalogue');
      await waitFor(() => expect(select).toBeEnabled());

      pick(select, 'dyle');

      expect(current()).toEqual([row({ traceId: 'dyle', gpxUrl: 'https://f.io/dyle.gpx' })]);
      expect(screen.getByLabelText(/Lien de la trace/)).toHaveAttribute('readonly');
    });

    it('goes back to a link typed by hand with "Aucune"', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(<Form initial={[row({ traceId: 'villers', gpxUrl: 'https://www.komoot.com/tour/9' })]} />);
      const select = screen.getByLabelText('Trace du catalogue');
      await waitFor(() => expect(select).toBeEnabled());

      pick(select, '');
      const input = screen.getByLabelText(/Lien de la trace/);
      expect(input).not.toHaveAttribute('readonly');
      fireEvent.change(input, { target: { value: 'https://www.strava.com/routes/1' } });

      expect(current()).toEqual([row({ gpxUrl: 'https://www.strava.com/routes/1' })]);
    });

    it('still lets the link be fixed by hand when the catalogue cannot load', async () => {
      stubFetch(new Response('down', { status: 500 }));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      render(<Form initial={[row({ traceId: 'villers', gpxUrl: 'https://www.komoot.com/tour/9' })]} />);

      await screen.findByText(/Catalogue indisponible/);
      expect(screen.getByLabelText('Trace du catalogue')).toBeDisabled();
      expect(screen.getByLabelText(/Lien de la trace/)).not.toHaveAttribute('readonly');
    });

    it('shows the group field on a single trace too, without a remove button', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(<Form initial={[row()]} />);
      await waitFor(() => expect(screen.getByLabelText('Trace du catalogue')).toBeEnabled());

      expect(selectValue(screen.getByLabelText('Groupe ou distance'))).toBe('');
      expect(screen.queryByRole('button', { name: /Retirer/ })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Ajouter une trace/ })).toBeEnabled();
    });

    it('adds a trace per group or distance, each named and picked on its own', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(<Form initial={[row({ traceId: 'dyle', gpxUrl: 'https://f.io/dyle.gpx' })]} distances="60-85" />);
      await waitFor(() => expect(screen.getByLabelText('Trace du catalogue')).toBeEnabled());

      fireEvent.click(screen.getByRole('button', { name: /Ajouter une trace/ }));

      const first = screen.getByRole('group', { name: /Trace 1/ });
      const second = screen.getByRole('group', { name: /Trace 2/ });
      // The new row's label field takes the focus.
      await waitFor(() => expect(within(second).getByLabelText('Groupe ou distance')).toHaveFocus());

      pick(within(first).getByLabelText('Groupe ou distance'), 'A');
      pick(within(second).getByLabelText('Groupe ou distance'), '60 km');
      pick(within(second).getByLabelText('Trace du catalogue'), 'villers');

      expect(current()).toEqual([
        row({ label: 'A', traceId: 'dyle', gpxUrl: 'https://f.io/dyle.gpx' }),
        row({ label: '60 km', traceId: 'villers', gpxUrl: 'https://www.komoot.com/tour/9' }),
      ]);
      // The label is a searchable select: the configured groups, then the ride's distances.
      const select = within(second).getByLabelText('Groupe ou distance');
      expect(select).toHaveAttribute('role', 'combobox');
      const options = selectOptions(select).map((o) => o.value);
      expect(options).toEqual(expect.arrayContaining(['A', 'B', 'VTT', '60 km', '85 km']));
    });

    it('removes a trace; the next one becomes the main trace', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(
        <Form
          initial={[
            row({ label: 'GR1', traceId: 'dyle', gpxUrl: 'https://f.io/dyle.gpx' }),
            row({ label: 'GR3', gpxUrl: 'https://www.strava.com/routes/1' }),
          ]}
        />
      );
      await waitFor(() => expect(screen.getAllByLabelText('Trace du catalogue')[0]).toBeEnabled());

      fireEvent.click(screen.getByRole('button', { name: 'Retirer la trace 1' }));

      expect(current()).toEqual([row({ label: 'GR3', gpxUrl: 'https://www.strava.com/routes/1' })]);
      // Back to one trace: its label stays visible since it has one.
      expect(selectValue(screen.getByLabelText('Groupe ou distance'))).toBe('GR3');
      await waitFor(() => expect(screen.getByRole('button', { name: /Ajouter une trace/ })).toHaveFocus());
    });

    it('stops at the maximum number of traces', async () => {
      stubFetch(Response.json(PAYLOAD));
      render(<Form initial={Array.from({ length: 6 }, (_, i) => row({ label: `${60 + i * 10} km` }))} />);
      await waitFor(() => expect(screen.getAllByLabelText('Trace du catalogue')[0]).toBeEnabled());
      expect(screen.getByRole('button', { name: /Ajouter une trace/ })).toBeDisabled();
      expect(screen.getByText('6 traces au plus par sortie.')).toBeInTheDocument();
    });

    it('shows a blocking alert on blur for activity links, warning for Strava routes, and verified stats after live probe', async () => {
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
        if (url === '/api/traces/validate-link' && init?.method === 'POST') {
          return Promise.resolve(
            Response.json({
              severity: 'ok',
              code: 'verified-garmin',
              message: 'Parcours Garmin Connect vérifié · GPX disponible',
              route: { distanceKm: 104.7, elevationM: 523 },
            })
          );
        }
        return Promise.resolve(Response.json(PAYLOAD));
      });
      vi.stubGlobal('fetch', fetchMock);

      render(<Form initial={[row()]} />);
      await waitFor(() => expect(screen.getByLabelText('Trace du catalogue')).toBeEnabled());

      const input = screen.getByLabelText(/Lien de la trace/);

      // 1. Garmin activity -> immediate client block on blur (no live fetch needed)
      fireEvent.change(input, { target: { value: 'https://connect.garmin.com/modern/activity/12345' } });
      fireEvent.blur(input);
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(/Lien d’activité Garmin Connect/);
      expect(input).toHaveAttribute('aria-invalid', 'true');

      // 2. Typing clears the stale error immediately (validate-input-after-interaction)
      fireEvent.change(input, { target: { value: 'https://www.strava.com/routes/42' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(input).toHaveAttribute('aria-invalid', 'false');

      // 3. Strava route -> non-blocking warning
      fireEvent.blur(input);
      expect(await screen.findByText(/Parcours Strava/)).toBeInTheDocument();
      expect(input).toHaveAttribute('aria-invalid', 'false');

      // 4. Garmin course -> live probe verifies GPX and prints distance & D+
      fireEvent.change(input, { target: { value: 'https://connect.garmin.com/app/course/532374522' } });
      fireEvent.blur(input);
      await waitFor(() =>
        expect(screen.getByText(/Parcours Garmin Connect vérifié · GPX disponible/)).toBeInTheDocument()
      );
      expect(screen.getByText('(104,7 km · 523 m D+)')).toBeInTheDocument();
    });
  });
});
