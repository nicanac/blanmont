/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const previewSeasonImportAction = vi.fn();
const applySeasonImportAction = vi.fn();

vi.mock('@/app/admin/carre-vert/import/actions', () => ({
  previewSeasonImportAction: (...a: unknown[]) => previewSeasonImportAction(...a),
  applySeasonImportAction: (...a: unknown[]) => applySeasonImportAction(...a),
}));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import SeasonImportClient from '@/app/admin/carre-vert/import/SeasonImportClient';
import { ASSIGN_CREATE } from '@/app/lib/carre-vert-season-assign';

const preview = (overrides: Record<string, unknown> = {}) => ({
  success: true,
  preview: {
    year: 2023,
    fileName: 'sorties-2023.csv',
    columnCount: 109,
    columnIssues: [{ label: '22/02', reasons: ['weekday', 'out-of-order'], suggestion: '22/01' }],
    warnings: ['Niset Dany: the sheet says ∑ 54, the Carré Vert rule gives 53.'],
    plan: {
      year: 2023,
      rows: [
        { rawName: 'Dupont Alice', rideCount: 40, sheetTotal: 38, carres: 37, matchedId: 'a', matchedName: 'Alice Dupont' },
        { rawName: 'Inconnu Zoe', rideCount: 3, sheetTotal: 3, carres: 3, matchedId: null, matchedName: null },
      ],
      emptyRows: 24,
      rideDates: ['2023-01-07', '2023-01-08'],
      newRideDates: ['2023-01-08'],
      possibleCarres: 59,
      existing: { rides: 0, ridesWithAttendance: 0, memberDates: 0 },
      ...((overrides.plan as object) ?? {}),
    },
    members: [
      { id: 'a', name: 'Alice Dupont' },
      { id: 'b', name: 'Bob Martin' },
    ],
  },
});

function chooseFile(name = 'sorties-2023.csv'): void {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File(['x'], name, { type: 'text/csv' });
  fireEvent.change(input, { target: { files: [file] } });
}

async function toReview(result = preview()): Promise<void> {
  previewSeasonImportAction.mockResolvedValue(result);
  render(<SeasonImportClient />);
  chooseFile();
  fireEvent.click(screen.getByRole('button', { name: /Vérifier le fichier/ }));
  await screen.findByRole('heading', { name: /Saison 2023/ });
}

beforeEach(() => {
  vi.clearAllMocks();
  applySeasonImportAction.mockResolvedValue({
    success: true,
    stats: { membersUpdated: 2, membersCreated: 1, membersSkipped: 0, ridesCreated: 1, ridesWithAttendance: 2 },
  });
});

describe('SeasonImportClient', () => {
  it('asks for a file first: the check button waits for it, and the season is read from the file name', async () => {
    render(<SeasonImportClient />);
    const check = screen.getByRole('button', { name: /Vérifier le fichier/ });
    expect(check).toBeDisabled();

    chooseFile('Pisang 2023 - SORTIES.csv');
    await waitFor(() => expect(check).toBeEnabled());
    expect(screen.getByLabelText('Saison')).toHaveValue(2023);
  });

  it('shows the error of a refused file and stays on the upload step', async () => {
    previewSeasonImportAction.mockResolvedValue({ success: false, message: 'Aucune ligne de dates (JJ/MM) trouvée.' });
    render(<SeasonImportClient />);
    chooseFile();
    fireEvent.click(screen.getByRole('button', { name: /Vérifier le fichier/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Aucune ligne de dates');
    expect(screen.getByRole('button', { name: /Vérifier le fichier/ })).toBeInTheDocument();
  });

  it('shows the figures, the header columns to check and the members', async () => {
    await toReview();
    expect(screen.getByText('Membres avec sorties')).toBeInTheDocument();
    expect(screen.getByText('à créer', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Dates d’en-tête à vérifier')).toBeInTheDocument();
    expect(screen.getByText('jour de semaine, pas un férié, revient en arrière')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Alice Dupont' })).toBeInTheDocument();
    expect(screen.getByText('(fichier : 38)')).toBeInTheDocument();
    expect(screen.getByLabelText('Membre pour Inconnu Zoe')).toBeInTheDocument();
  });

  it('sends the header correction typed by the admin when recalculating', async () => {
    await toReview();
    fireEvent.click(screen.getByRole('button', { name: 'Essayer 22/01' }));
    expect(screen.getByLabelText('Lire la colonne 22/02 comme')).toHaveValue('22/01');

    fireEvent.click(screen.getByRole('button', { name: /Recalculer/ }));
    await waitFor(() => expect(previewSeasonImportAction).toHaveBeenCalledTimes(2));
    const sent = previewSeasonImportAction.mock.calls[1][0] as FormData;
    expect(JSON.parse(String(sent.get('fixes')))).toEqual({ '22/02': '22/01' });
  });

  it('keeps the load button off until every unmatched row has a decision', async () => {
    await toReview();
    const load = screen.getByRole('button', { name: /Charger la saison 2023/ });
    expect(load).toBeDisabled();
    expect(screen.getByText('1 ligne à trancher')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Membre pour Inconnu Zoe'), { target: { value: ASSIGN_CREATE } });
    expect(load).toBeEnabled();
    expect(screen.queryByText('1 ligne à trancher')).not.toBeInTheDocument();
  });

  it('"Tout créer" and "Tout ignorer" decide every unmatched row at once', async () => {
    await toReview();
    fireEvent.click(screen.getByRole('button', { name: 'Tout ignorer' }));
    expect(screen.getByLabelText('Membre pour Inconnu Zoe')).toHaveValue('__skip__');
    fireEvent.click(screen.getByRole('button', { name: 'Tout créer' }));
    expect(screen.getByLabelText('Membre pour Inconnu Zoe')).toHaveValue(ASSIGN_CREATE);
  });

  it('does not offer a member already taken by another row', async () => {
    await toReview();
    const select = screen.getByLabelText('Membre pour Inconnu Zoe');
    // Alice is matched to « Dupont Alice »: her entry in the menu is disabled.
    expect(within(select).getByRole('option', { name: 'Alice Dupont' })).toBeDisabled();
    expect(within(select).getByRole('option', { name: 'Bob Martin' })).toBeEnabled();
  });

  it('asks the admin to accept replacing what the database already holds', async () => {
    await toReview(preview({ plan: { existing: { rides: 52, ridesWithAttendance: 0, memberDates: 410 } } }));
    fireEvent.change(screen.getByLabelText('Membre pour Inconnu Zoe'), { target: { value: ASSIGN_CREATE } });
    const load = screen.getByRole('button', { name: /Charger la saison 2023/ });
    expect(load).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox', { name: /La base contient déjà 52 sorties et 410 dates/ }));
    expect(load).toBeEnabled();
  });

  it('loads the season with the decisions, then offers the leaderboard', async () => {
    await toReview();
    fireEvent.change(screen.getByLabelText('Membre pour Inconnu Zoe'), { target: { value: 'b' } });
    fireEvent.click(screen.getByRole('button', { name: /Charger la saison 2023/ }));

    expect(await screen.findByRole('heading', { name: /Saison 2023 chargée/ })).toBeInTheDocument();
    const sent = applySeasonImportAction.mock.calls[0][0] as FormData;
    expect(JSON.parse(String(sent.get('assignments')))).toEqual({ 'Inconnu Zoe': 'b' });
    expect(sent.get('year')).toBe('2023');
    expect(screen.getByRole('link', { name: /Voir le classement 2023/ })).toHaveAttribute('href', '/leaderboard?year=2023');
  });

  it('shows the error of a failed load and keeps the review', async () => {
    applySeasonImportAction.mockResolvedValue({ success: false, message: 'Mise à jour impossible : boom' });
    await toReview();
    fireEvent.change(screen.getByLabelText('Membre pour Inconnu Zoe'), { target: { value: ASSIGN_CREATE } });
    fireEvent.click(screen.getByRole('button', { name: /Charger la saison 2023/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('boom');
    expect(screen.getByRole('button', { name: /Charger la saison 2023/ })).toBeInTheDocument();
  });
});
