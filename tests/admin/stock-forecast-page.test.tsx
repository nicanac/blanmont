/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  savePurchasesAction: vi.fn(async () => ({ success: true, added: 1, known: 0 })),
  receivePurchaseAction: vi.fn(async () => ({ success: true, missed: [] })),
  deletePurchaseAction: vi.fn(async () => ({ success: true })),
  saveForecastSettingsAction: vi.fn(async () => ({ success: true })),
  setCampaignCountedAction: vi.fn(async () => ({ success: true })),
}));
const csv = vi.hoisted(() => vi.fn());
vi.mock('@/app/admin/equipements/previsions/actions', () => actions);
vi.mock('@/app/lib/csv', async (original) => ({ ...(await original<object>()), downloadCsv: csv }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => '/admin/equipements/previsions' }));

import ForecastClient from '@/app/admin/equipements/previsions/components/ForecastClient';
import { EQUIPMENT_DATA } from '@/app/data/equipment';
import { collectStockHistory, DEFAULT_FORECAST_SETTINGS } from '@/app/lib/shop/stock-forecast';
import type { EquipmentPurchase } from '@/app/types/equipment';

const TODAY = '2026-12-29';
const equipment = EQUIPMENT_DATA.filter((e) => ['MaiCXPRO', 'VesteHO'].includes(e.id)).map((e) => ({ ...e, stock: {} }));
const past: EquipmentPurchase = {
  id: 'purchase_1',
  orderedAt: '2024-12-29',
  reference: 'F-1',
  status: 'received',
  createdAt: '2026-12-29',
  lines: [{ equipmentId: 'MaiCXPRO', equipmentName: 'Maillot CX PRO Unisex', size: 'M', quantity: 24 }],
};
const show = (purchases: EquipmentPurchase[], counted = true) =>
  render(
    <ForecastClient
      history={collectStockHistory({ equipment, orders: [], campaigns: [], purchases, now: new Date(`${TODAY}T12:00:00Z`) })}
      initialSettings={DEFAULT_FORECAST_SETTINGS}
      equipment={equipment}
      purchases={purchases}
      campaigns={[{ id: 'c1', title: 'Vestes d’hiver', orderedAt: '2026-11-01T10:00:00.000Z', received: true, counted, units: 7 }]}
      today={TODAY}
    />
  );
const quantity = () => screen.getByLabelText('M, Maillot CX PRO Unisex : quantité à commander') as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('confirm', () => true);
});

describe('Prévisions de stock', () => {
  it('proposes nothing without history, and says what to do', () => {
    show([]);
    expect(screen.getByRole('heading', { name: 'Pas encore assez d’historique' })).toBeTruthy();
    expect(screen.queryByText('Noter comme commandée')).toBeNull();
    expect(screen.getByText('Commande groupée du site')).toBeTruthy();
  });

  it('follows the settings, keeps a corrected quantity, exports and records it', async () => {
    const user = userEvent.setup();
    show([past]);
    expect(quantity().value).toBe('13');
    const months = screen.getByLabelText('Mois entre deux commandes');
    await user.clear(months);
    expect(quantity().value).toBe('13');
    await user.type(months, '12');
    expect(quantity().value).toBe('20');

    await user.clear(quantity());
    await user.type(quantity(), '15');
    await user.click(screen.getByRole('button', { name: 'Exporter CSV' }));
    expect(csv.mock.calls[0][1]).toEqual([
      ['Article', 'Référence Gobik', 'Taille', 'Quantité'],
      ['Maillot CX PRO Unisex', 'SHORT SLEEVE JERSEY CX PRO', 'M', 15],
    ]);
    await user.click(screen.getByRole('button', { name: 'Noter comme commandée' }));
    expect(actions.savePurchasesAction).toHaveBeenCalledWith([
      { orderedAt: TODAY, status: 'ordered', lines: [{ equipmentId: 'MaiCXPRO', size: 'M', quantity: 15 }] },
    ]);
  });

  it('warns under the minimum of the supplier', async () => {
    const user = userEvent.setup();
    show([past]);
    await user.clear(quantity());
    await user.type(quantity(), '2');
    expect(screen.getByText('Minimum 5 : ajoutez 3')).toBeTruthy();
  });

  it('leaves a group order out of the forecast, and counts it again', async () => {
    const user = userEvent.setup();
    const { unmount } = show([past]);
    await user.click(screen.getByRole('button', { name: 'Ne pas compter la commande Vestes d’hiver' }));
    expect(actions.setCampaignCountedAction).toHaveBeenLastCalledWith('c1', false);
    unmount();
    show([past], false);
    expect(screen.getByText('Non comptée')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Compter la commande Vestes d’hiver' }));
    expect(actions.setCampaignCountedAction).toHaveBeenLastCalledWith('c1', true);
  });

  it('receives an order on its way', async () => {
    const user = userEvent.setup();
    show([past, { ...past, id: 'purchase_2', orderedAt: '2026-12-01', reference: undefined, status: 'ordered' }]);
    await user.click(screen.getByRole('button', { name: /comme reçue/ }));
    expect(actions.receivePurchaseAction).toHaveBeenCalledWith('purchase_2');
  });

  it('checks an imported file on screen before saving it', async () => {
    const user = userEvent.setup();
    show([]);
    const panel = within(document.querySelector('#importer-commandes-gobik') as HTMLElement);
    const text = 'Date;Article;Taille;Quantité\n12/03/2025;Veste Homme;L;3\n12/03/2025;Casquette;L;3';
    await user.upload(document.querySelector('input[type=file]') as HTMLInputElement, new File([text], 'gobik.csv', { type: 'text/csv' }));
    await waitFor(() => expect(panel.getByText(/1 commande lue/)).toBeTruthy());
    expect(panel.getByText(/Ligne 3 : Article « Casquette » absent/)).toBeTruthy();
    expect(actions.savePurchasesAction).not.toHaveBeenCalled();
    await user.click(panel.getByRole('button', { name: 'Importer' }));
    expect(actions.savePurchasesAction).toHaveBeenCalledWith([
      { orderedAt: '2025-03-12', status: 'received', lines: [{ equipmentId: 'VesteHO', equipmentName: 'Veste Homme', size: 'L', quantity: 3 }] },
    ]);
  });

  it('adds one order by hand', async () => {
    const user = userEvent.setup();
    show([]);
    await user.type(screen.getByLabelText(/Date de commande/), '2025-03-12');
    await user.click(screen.getByLabelText('Ajouter un article'));
    await user.click(await screen.findByRole('option', { name: 'Veste Homme' }));
    await user.type(screen.getByLabelText('L, Veste Homme'), '6');
    await user.click(screen.getByRole('button', { name: 'Ajouter la commande' }));
    expect(actions.savePurchasesAction).toHaveBeenCalledWith([
      { orderedAt: '2025-03-12', reference: '', status: 'received', lines: [{ equipmentId: 'VesteHO', size: 'L', quantity: 6 }] },
    ]);
  });
});
