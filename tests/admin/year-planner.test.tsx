// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CalendarEvent } from '@/app/types';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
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
