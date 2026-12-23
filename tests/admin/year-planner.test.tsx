// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import type { CalendarEvent } from '@/app/types';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/events/planning',
}));

import YearPlanner from '@/app/admin/events/planning/YearPlanner';

function ride(id: string, isoDate: string, extra: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id,
    isoDate,
    location: `Lieu ${id}`,
    distances: '',
    departure: '',
    address: '',
    remarks: '',
    alternative: '',
    group: 'Blanmont',
    ...extra,
  };
}

// 730 day cells re-render on every planner state change: jsdom needs more than the default 5 s.
vi.setConfig({ testTimeout: 30000 });

beforeAll(() => {
  // jsdom has no modal dialogs: open and close by attribute, and fire `close` like a browser.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  Element.prototype.scrollIntoView = vi.fn();
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  // The planner clipboard lives in sessionStorage: every test starts with an empty one.
  window.sessionStorage.clear();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.info).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

/** The linear (wide screen) grid: the first of the two layouts in the DOM. */
function linearGrid(): HTMLElement {
  return screen.getByRole('grid', { name: /un mois par ligne/ });
}

describe('YearPlanner holidays', () => {
  it('names the holiday in the day label and lists every holiday of the year', () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[]} />);
    const cell = within(linearGrid()).getByRole('gridcell', { name: /29 mars 2027.*jour férié : Lundi de Pâques/ });
    expect(cell).toHaveAttribute('title', 'Lundi de Pâques');
    expect(screen.getByRole('heading', { name: 'Jours fériés 2027' })).toBeInTheDocument();
    expect(screen.getByText('Fête nationale')).toBeInTheDocument();
  });

  it('opens the day sheet from the holiday list, with the holiday named', async () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /21 juil/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Jour férié · Fête nationale/)).toBeInTheDocument();
  });
});

describe('YearPlanner', () => {
  it('puts each weekday letter over its own column (2 January 2027 is a Saturday)', () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[]} />);
    const [head, january] = within(linearGrid()).getAllByRole('row');
    const headCells = Array.from(head.children) as HTMLElement[];
    const januaryCells = Array.from(january.children) as HTMLElement[];
    // An `sr-only` cell is absolutely positioned: it leaves the grid and shifts every letter left.
    expect(headCells.filter((c) => c.classList.contains('sr-only'))).toEqual([]);
    expect(headCells).toHaveLength(januaryCells.length);
    const column = januaryCells.findIndex((c) => c.dataset.iso === '2027-01-02');
    expect(headCells[column]).toHaveTextContent('S');
    expect(headCells[column + 1]).toHaveTextContent('D');
    expect(headCells[column + 2]).toHaveTextContent('L');
  });

  it('shows every day of the year once per layout, with its rides in the accessible name', () => {
    render(
      <YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[ride('a', '2027-03-06', { departure: '09:00' })]} />,
    );
    expect(within(linearGrid()).getAllByRole('gridcell').filter((c) => c.dataset.iso)).toHaveLength(365);
    expect(
      within(linearGrid()).getByRole('gridcell', { name: 'samedi 6 mars 2027, 1 sortie : Lieu a, Blanmont, 09:00' }),
    ).toBeInTheDocument();
    // One tab stop: 1 January (today is in another year).
    const stops = within(linearGrid()).getAllByRole('gridcell').filter((c) => c.tabIndex === 0);
    expect(stops.map((c) => c.dataset.iso)).toEqual(['2027-01-01']);
  });

  it('moves with the arrows and adds a ride from the day sheet', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, id: 'new-1' }), { status: 200 }));
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[]} />);

    const jan1 = within(linearGrid()).getByRole('gridcell', { name: /vendredi 1 janvier 2027/ });
    jan1.focus();
    fireEvent.keyDown(jan1, { key: 'ArrowRight' });
    const jan2 = within(linearGrid()).getByRole('gridcell', { name: /samedi 2 janvier 2027/ });
    await waitFor(() => expect(jan2).toHaveFocus());
    expect(jan2.tabIndex).toBe(0);

    fireEvent.keyDown(jan2, { key: 'Enter' });
    const dialog = await screen.findByRole('dialog', { name: 'samedi 2 janvier 2027' });
    fireEvent.change(within(dialog).getByLabelText('Lieu de départ'), { target: { value: 'Ottignies' } });
    fireEvent.change(within(dialog).getByLabelText('Alternative'), {
      target: { value: '  Sortie VTT si pluie ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/admin/events');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      isoDate: '2027-01-02',
      departure: '',
      location: 'Ottignies',
      distances: '',
      group: 'Blanmont',
      remarks: '',
      alternative: 'Sortie VTT si pluie',
      allowSameDay: true,
    });
    await waitFor(() =>
      expect(
        within(linearGrid()).getByRole('gridcell', { name: 'samedi 2 janvier 2027, 1 sortie : Ottignies, Blanmont' }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('1 en 2027')).toBeInTheDocument();

    // The day sheet lists the ride with its plan B.
    fireEvent.click(within(linearGrid()).getByRole('gridcell', { name: /samedi 2 janvier 2027/ }));
    const reopened = await screen.findByRole('dialog', { name: 'samedi 2 janvier 2027' });
    expect(within(reopened).getByText('Sortie VTT si pluie')).toBeInTheDocument();
  });

  it('edits a ride with a partial PUT that leaves its traces alone', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    render(
      <YearPlanner
        year={2027}
        todayIso="2026-12-07"
        initialEvents={[
          ride('r1', '2027-03-06', {
            departure: '09:00',
            gpxUrl: 'https://x/y.gpx',
            traceId: 't1',
            alternative: 'Gravel par Walhain',
          }),
        ]}
      />,
    );
    fireEvent.click(within(linearGrid()).getByRole('gridcell', { name: /samedi 6 mars 2027/ }));
    const dialog = await screen.findByRole('dialog', { name: 'samedi 6 mars 2027' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Modifier Lieu r1' }));
    expect(within(dialog).getByLabelText('Alternative')).toHaveValue('Gravel par Walhain');
    fireEvent.change(within(dialog).getByLabelText('Lieu de départ'), { target: { value: 'Gembloux' } });
    fireEvent.change(within(dialog).getByLabelText('Alternative'), { target: { value: 'Home trainer si gel' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/admin/events/r1');
    expect(init.method).toBe('PUT');
    const body = JSON.parse(init.body);
    expect(body.location).toBe('Gembloux');
    expect(body.alternative).toBe('Home trainer si gel');
    expect(body).not.toHaveProperty('traces');
    expect(body).not.toHaveProperty('gpxUrl');
  });
});

const SATURDAY_RIDE = ride('a', '2027-03-06', {
  departure: '08:30',
  location: 'Ottignies',
  distances: '70/90 km',
  address: 'Place de la gare',
  gpxUrl: 'https://x/y.gpx',
});

/** A day of the wide grid by date (a name query would compute the accessible name of all 365 cells). */
function cellOf(iso: string): HTMLElement {
  const cell = linearGrid().querySelector<HTMLElement>(`[data-iso="${iso}"]`);
  if (!cell) throw new Error(`No cell for ${iso}`);
  return cell;
}

describe('YearPlanner copy and paste', () => {
  it('tells the user about the right-click menu on the page itself', () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[]} />);
    expect(screen.getByText(/Clic droit sur un jour, « Copier », puis clic droit sur un autre, « Coller ici »/)).toBeInTheDocument();
    expect(screen.getByText(/Ctrl C et Ctrl V pour copier et coller/)).toBeInTheDocument();
  });

  it('copies a day from its right-click menu and pastes it on another day', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, id: 'new-1' }), { status: 200 }));
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[SATURDAY_RIDE]} />);

    fireEvent.contextMenu(cellOf('2027-03-06'), { clientX: 120, clientY: 90 });
    const menu = await screen.findByRole('menu', { name: 'samedi 6 mars 2027' });
    // Nothing copied yet: paste waits.
    expect(within(menu).getByRole('menuitem', { name: /Coller ici/ })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Copier la sortie/ }));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('1 sortie copiée · sam. 6 mars');
    expect(screen.getByText(/Ottignies · 08:30 · 70\/90 km\)/)).toBeInTheDocument();
    // The copied day wears the dashed neatline.
    expect(cellOf('2027-03-06')).toHaveAttribute('data-copied');

    fireEvent.contextMenu(cellOf('2027-03-13'), { clientX: 300, clientY: 90 });
    const second = await screen.findByRole('menu', { name: 'samedi 13 mars 2027' });
    fireEvent.click(within(second).getByRole('menuitem', { name: /Coller ici/ }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/admin/events');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      isoDate: '2027-03-13',
      departure: '08:30',
      location: 'Ottignies',
      distances: '70/90 km',
      group: 'Blanmont',
      remarks: '',
      alternative: '',
      address: 'Place de la gare',
      traces: [{ gpxUrl: 'https://x/y.gpx' }],
      allowSameDay: true,
    });
    await waitFor(() =>
      expect(cellOf('2027-03-13')).toHaveAccessibleName(
        'samedi 13 mars 2027, 1 sortie : Ottignies, Blanmont, 08:30',
      ),
    );
    expect(toast.success).toHaveBeenCalledWith('1 sortie collée · samedi 13 mars 2027');
    // The source day is untouched and the year total counts both rides.
    expect(screen.getByText('2 en 2027')).toBeInTheDocument();
  });

  it('cannot copy an empty day, and the menu closes on Escape with the focus back on the day', async () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[]} />);
    const day = cellOf('2027-03-06');
    day.focus();
    fireEvent.contextMenu(day, { clientX: 50, clientY: 50 });
    const menu = await screen.findByRole('menu');
    const copy = within(menu).getByRole('menuitem', { name: /Copier la sortie/ });
    expect(copy).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(copy);
    // A disabled item does nothing and keeps the menu open.
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();

    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(day).toHaveFocus();
  });

  it('drives the menu with the keyboard: arrows move the glide, Enter picks', async () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[SATURDAY_RIDE]} />);
    const day = cellOf('2027-03-06');
    day.focus();
    // No pointer position (Shift+F10, menu key): the first item is lit at once.
    fireEvent.contextMenu(day);
    const menu = await screen.findByRole('menu');
    const items = within(menu).getAllByRole('menuitem');
    expect(menu).toHaveAttribute('aria-activedescendant', items[0].id);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(menu).toHaveAttribute('aria-activedescendant', items[1].id);
    fireEvent.keyDown(menu, { key: 'Enter' });
    expect(toast.success).toHaveBeenCalledWith('1 sortie copiée · sam. 6 mars');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('copies and pastes with Ctrl+C and Ctrl+V on the focused day', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, id: 'new-2' }), { status: 200 }));
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[SATURDAY_RIDE]} />);

    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true });
    expect(toast.success).toHaveBeenCalledWith('1 sortie copiée · sam. 6 mars');

    fireEvent.keyDown(cellOf('2027-03-07'), { key: 'v', ctrlKey: true });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ isoDate: '2027-03-07', location: 'Ottignies' });
  });

  it('never pastes a ride the day already holds', async () => {
    render(
      <YearPlanner
        year={2027}
        todayIso="2026-12-07"
        initialEvents={[
          SATURDAY_RIDE,
          ride('b', '2027-03-13', { departure: '08:30', location: 'Ottignies', distances: '70/90 km' }),
        ]}
      />,
    );
    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true });

    fireEvent.contextMenu(cellOf('2027-03-13'), { clientX: 10, clientY: 10 });
    const menu = await screen.findByRole('menu');
    const paste = within(menu).getByRole('menuitem', { name: /Coller ici/ });
    expect(paste).toHaveAttribute('aria-disabled', 'true');
    expect(paste).toHaveTextContent('Déjà sur ce jour');
    fireEvent.click(paste);

    // The shortcut says why nothing happened instead of failing silently.
    fireEvent.keyDown(cellOf('2027-03-13'), { key: 'v', ctrlKey: true });
    expect(toast.info).toHaveBeenCalledWith('sam. 13 mars a déjà cette sortie : rien à coller');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the rides already pasted when the server refuses one', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, id: 'ok-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Trace introuvable' }), { status: 422 }));
    render(
      <YearPlanner
        year={2027}
        todayIso="2026-12-07"
        initialEvents={[
          ride('m', '2027-03-06', { departure: '08:30', location: 'Ottignies' }),
          ride('n', '2027-03-06', { departure: '13:30', location: 'Gembloux' }),
        ]}
      />,
    );
    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true });
    expect(toast.success).toHaveBeenCalledWith('2 sorties copiées · sam. 6 mars');
    fireEvent.keyDown(cellOf('2027-03-13'), { key: 'v', ctrlKey: true });

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Trace introuvable (1 sur 2 collée)'));
    expect(cellOf('2027-03-13')).toHaveAccessibleName(
      'samedi 13 mars 2027, 1 sortie : Ottignies, Blanmont, 08:30',
    );
  });

  it('empties the clipboard from the page', () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[SATURDAY_RIDE]} />);
    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Vider' }));
    expect(screen.queryByRole('button', { name: 'Vider' })).not.toBeInTheDocument();
    expect(cellOf('2027-03-06')).not.toHaveAttribute('data-copied');
  });

  it('offers the same two actions as buttons in the day sheet, for touch screens', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, id: 'new-3' }), { status: 200 }));
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[SATURDAY_RIDE]} />);

    fireEvent.click(cellOf('2027-03-06'));
    const dialog = await screen.findByRole('dialog', { name: 'samedi 6 mars 2027' });
    expect(within(dialog).getByRole('button', { name: 'Coller ici' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copier ce jour' }));
    expect(within(dialog).getByText('Copié : sam. 6 mars · 1 sortie')).toBeInTheDocument();
    // The result is printed in the sheet (a toast would sit under the modal), and the day that was
    // just copied has nothing to paste on itself.
    expect(within(dialog).getByRole('status')).toHaveTextContent('1 sortie copiée · sam. 6 mars');
    expect(toast.success).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Coller ici' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fermer le jour' }));

    fireEvent.click(cellOf('2027-03-13'));
    const other = await screen.findByRole('dialog', { name: 'samedi 13 mars 2027' });
    fireEvent.click(within(other).getByRole('button', { name: 'Coller ici' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ isoDate: '2027-03-13', location: 'Ottignies' });
    // The pasted ride shows in the sheet's list at once, with the result printed in the sheet.
    expect(await within(other).findByText('Ottignies')).toBeInTheDocument();
    expect(within(other).getByRole('status')).toHaveTextContent('1 sortie collée · samedi 13 mars 2027');
    expect(toast.success).not.toHaveBeenCalled();
    // The ride is on the day now: a second paste has nothing to create.
    expect(within(other).getByRole('button', { name: 'Coller ici' })).toBeDisabled();
  });

  it('prints a refused paste inside the day sheet, where a toast would be hidden by the modal', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'Trace introuvable' }), { status: 422 }));
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[SATURDAY_RIDE]} />);

    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true });
    fireEvent.click(cellOf('2027-03-13'));
    const dialog = await screen.findByRole('dialog', { name: 'samedi 13 mars 2027' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Coller ici' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Trace introuvable');
    expect(toast.error).not.toHaveBeenCalled();
    // The note belongs to the open day: it is gone when the sheet is closed and opened again.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fermer le jour' }));
    fireEvent.click(cellOf('2027-03-13'));
    const reopened = await screen.findByRole('dialog', { name: 'samedi 13 mars 2027' });
    expect(within(reopened).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores a held key and leaves Ctrl+C alone on a day without ride', () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[SATURDAY_RIDE]} />);

    // An empty day has nothing to copy: the browser keeps the key, no toast.
    expect(fireEvent.keyDown(cellOf('2027-03-07'), { key: 'c', ctrlKey: true })).toBe(true);
    expect(toast.info).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();

    // The first press copies; the auto-repeats of the held key do not copy again.
    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true });
    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true, repeat: true });
    fireEvent.keyDown(cellOf('2027-03-06'), { key: 'c', ctrlKey: true, repeat: true });
    expect(toast.success).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(cellOf('2027-03-13'), { key: 'v', ctrlKey: true, repeat: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('words the mobile hint for iOS first: the sheet buttons, long press on Android', () => {
    render(<YearPlanner year={2027} todayIso="2026-12-07" initialEvents={[]} />);
    expect(screen.getByText(/Sur mobile : boutons de la fiche du jour, ou appui long sur Android/)).toBeInTheDocument();
  });
});
