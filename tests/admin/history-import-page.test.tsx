/** @vitest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  previewHistoryAction: vi.fn(),
  applyHistoryAction: vi.fn(),
  removeHistoryAction: vi.fn(async () => ({ success: true, campaigns: 1, orders: 2, kept: 0 })),
}));
vi.mock('@/app/admin/commandes/campagnes/historique/actions', () => actions);
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import HistoryImportClient, { HISTORY_TEMPLATE } from '@/app/admin/commandes/campagnes/historique/HistoryImportClient';
import HistoryNotice from '@/app/admin/equipements/previsions/components/HistoryNotice';
import { HISTORY_COLUMNS } from '@/app/lib/shop/history-import';

const preview = {
  campaigns: [
    { title: 'Commande 1', orderedAt: '2025-02-03', receivedAt: '', received: true, known: false, members: 2, memberPieces: 4, stockPieces: 3, total: 302.5 },
  ],
  fromStock: { orders: 1, pieces: 1 },
  articles: [
    { code: 'NEW', name: 'Veste neuve', pieces: 2, candidates: [], id: 'NEW', isNew: true },
    { code: 'JER', name: 'Maillot', pieces: 6, candidates: [{ id: 'a', name: 'Maillot' }, { id: 'b', name: 'Maillot' }], id: null, isNew: false },
  ],
  newSizes: [],
  people: [{ name: 'Zoe V.', pieces: 3, memberId: null, sure: true }],
  problems: [{ line: 4, message: 'Taille inconnue' }],
  members: [{ id: 'm1', name: 'Zoé Vandelaer' }],
  siteCampaigns: [],
};
const choose = async (): Promise<void> => {
  await userEvent.upload(screen.getByLabelText('Fichier CSV'), new File(['contenu'], 'commandes.csv', { type: 'text/csv' }));
};
const apply = () => screen.getByRole('button', { name: 'Recréer les commandes' }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('confirm', () => true);
  actions.previewHistoryAction.mockResolvedValue({ success: true, preview });
  actions.applyHistoryAction.mockResolvedValue({ success: true, campaigns: 1, orders: 3, articles: 1, sizes: 0 });
});

describe('Reprendre les anciennes commandes', () => {
  it('offers the columns the import reads', () => {
    expect(HISTORY_TEMPLATE).toEqual([...HISTORY_COLUMNS]);
  });

  it('waits for the article, sends the dates, then recreates', async () => {
    render(<HistoryImportClient imported={{ campaigns: 0, orders: 0 }} />);
    expect(screen.queryByText('Tout retirer')).toBeNull();
    await choose();
    await waitFor(() => expect(apply().disabled).toBe(true));
    expect(screen.getByText('Ligne 4 : Taille inconnue')).toBeTruthy();
    expect(screen.getByText('Non trouvé')).toBeTruthy();
    expect(screen.getByText('Ajouté au catalogue')).toBeTruthy();

    actions.previewHistoryAction.mockResolvedValue({
      success: true,
      preview: { ...preview, articles: preview.articles.map((a) => ({ ...a, id: a.id ?? 'a' })) },
    });
    fireEvent.change(screen.getByLabelText('Arrivée le (si connue)'), { target: { value: '2025-03-12' } });
    const choices = { members: {}, articles: {}, days: { 'Commande 1': { orderedAt: '2025-02-03', receivedAt: '2025-03-12' } } };
    await waitFor(() => expect(actions.previewHistoryAction).toHaveBeenLastCalledWith({ text: 'contenu', choices }));
    await waitFor(() => expect(apply().disabled).toBe(false));
    await userEvent.click(apply());
    expect(actions.applyHistoryAction).toHaveBeenCalledWith({ text: 'contenu', choices });
    expect(await screen.findByText(/1 commande Gobik recréée et 3 commandes de membres/)).toBeTruthy();
  });

  it('says so when everything was already there', async () => {
    actions.previewHistoryAction.mockResolvedValue({ success: true, preview: { ...preview, articles: [] } });
    actions.applyHistoryAction.mockResolvedValue({ success: true, campaigns: 0, orders: 0, articles: 0, sizes: 0 });
    render(<HistoryImportClient imported={{ campaigns: 1, orders: 3 }} />);
    await choose();
    await waitFor(() => expect(apply().disabled).toBe(false));
    await userEvent.click(apply());
    expect(await screen.findByText(/déjà sur le site/)).toBeTruthy();
  });

  it('shows a refusal and takes an import back', async () => {
    actions.previewHistoryAction.mockResolvedValue({ success: false, error: 'Colonne manquante : Membre' });
    render(<HistoryImportClient imported={{ campaigns: 1, orders: 2 }} />);
    await choose();
    expect(await screen.findByText('Colonne manquante : Membre')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Tout retirer' }));
    expect(actions.removeHistoryAction).toHaveBeenCalledOnce();
  });
});

describe('forecast notice', () => {
  it('names the supplier orders the history lacks', () => {
    render(<HistoryNotice forecast={[]} unexplained={0} missing={['Commande 2 – 2026']} today="2026-12-29" />);
    expect(screen.getByText(/Absentes de l’historique : Commande 2 – 2026/)).toBeTruthy();
  });
});
