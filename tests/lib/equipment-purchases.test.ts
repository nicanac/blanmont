import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRtdb, type MemoryRtdb } from '@/app/lib/firebase/memory-rtdb';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidatePath: vi.fn() }));
vi.mock('@/app/lib/firebase/client', async (original) => ({ ...(await original<object>()), isMockMode: false }));
vi.mock('@/app/lib/firebase/admin', () => ({ getAdminDatabase: () => state.db }));
vi.mock('@/app/lib/auth/admin-access', () => ({ requireSectionAccess: vi.fn(async () => ({ id: 'm1' })) }));

import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { readEquipment } from '@/app/lib/firebase/equipment';
import {
  createEquipmentPurchase,
  deleteEquipmentPurchase,
  getEquipmentPurchases,
  getForecastSettings,
  receiveEquipmentPurchase,
} from '@/app/lib/firebase/equipment-purchases';
import {
  receivePurchaseAction,
  saveForecastSettingsAction,
  savePurchasesAction,
  setCampaignCountedAction,
} from '@/app/admin/equipements/previsions/actions';
import { DEFAULT_FORECAST_SETTINGS } from '@/app/lib/shop/stock-forecast';

const JERSEY = { id: 'jersey', name: 'Maillot', sizes: ['M', 'L'], stock: { M: 2 }, price: 60, isAvailable: true };
const line = (size: string, quantity: number) => ({ equipmentId: 'jersey', equipmentName: 'Maillot', size, quantity });
const order = { orderedAt: '2026-11-02', status: 'ordered' as const, lines: [line('M', 4), line('L', 1)] };
let db: MemoryRtdb;

beforeEach(() => {
  db = createMemoryRtdb({ equipment: { jersey: structuredClone(JERSEY) } });
  state.db = db;
  vi.mocked(requireSectionAccess).mockClear();
});

describe('supplier orders', () => {
  it('records an order once, without touching the stock', async () => {
    expect(await createEquipmentPurchase(order)).toBe(true);
    expect(await createEquipmentPurchase({ ...order, lines: [...order.lines].reverse() })).toBe(false);
    expect(await createEquipmentPurchase({ ...order, lines: [line('M', 5)] })).toBe(true);
    expect(await getEquipmentPurchases()).toHaveLength(2);
    expect(db.read('equipment/jersey/stock')).toEqual({ M: 2 });
  });

  it('recognises an order by its reference', async () => {
    expect(await createEquipmentPurchase({ ...order, reference: 'F-12' })).toBe(true);
    expect(await createEquipmentPurchase({ ...order, reference: ' f-12', lines: [line('L', 9)] })).toBe(false);
  });

  it('adds the units to the stock once, on arrival', async () => {
    await createEquipmentPurchase({ ...order, lines: [...order.lines, { ...line('M', 3), equipmentId: 'gone', equipmentName: 'Ancien' }] });
    const [{ id }] = await getEquipmentPurchases();
    expect(await receiveEquipmentPurchase(id)).toEqual(['3 × Ancien (M)']);
    expect(db.read('equipment/jersey/stock')).toEqual({ M: 6, L: 1 });
    await expect(receiveEquipmentPurchase(id)).rejects.toThrow('déjà reçue');
    await expect(receiveEquipmentPurchase('nope')).rejects.toThrow('introuvable');
    expect(db.read('equipment/jersey/stock')).toEqual({ M: 6, L: 1 });
    await deleteEquipmentPurchase(id);
    expect(await getEquipmentPurchases()).toEqual([]);
    expect(db.read('equipment/jersey/stock')).toEqual({ M: 6, L: 1 });
  });

  it('never replaces a catalogue that cannot be read with the sample one', async () => {
    state.db = { ref: () => ({ once: async () => Promise.reject(new Error('offline')) }) };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(readEquipment()).rejects.toThrow('offline');
    await expect(getEquipmentPurchases()).rejects.toThrow('offline');
  });
});

describe('actions of the page', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));

  it('takes the names from the catalogue and refuses what is not in it', async () => {
    const lines = [{ equipmentId: 'jersey', size: 'M', quantity: 2, equipmentName: 'Autre nom' }];
    expect(await savePurchasesAction([{ orderedAt: '2025-01-10', status: 'received', lines }])).toEqual({ success: true, added: 1, known: 0 });
    expect((await getEquipmentPurchases())[0].lines[0].equipmentName).toBe('Maillot');
    expect(await savePurchasesAction([{ orderedAt: '2025-01-10', status: 'received', lines }])).toMatchObject({ added: 0, known: 1 });
    const other = await savePurchasesAction([{ orderedAt: '2025-01-11', status: 'received', lines: [{ ...lines[0], size: 'XS' }] }]);
    expect(other).toMatchObject({ success: false });
  });

  it('refuses a future day, an arrival before the order and an empty order', async () => {
    const lines = [{ equipmentId: 'jersey', size: 'M', quantity: 2 }];
    for (const bad of [
      { orderedAt: '2999-01-01', status: 'received', lines },
      { orderedAt: '2025-02-31', status: 'received', lines },
      { orderedAt: '2025-02-10', receivedAt: '2025-02-01', status: 'received', lines },
      { orderedAt: '2025-02-10', status: 'received', lines: [] },
    ]) {
      expect(await savePurchasesAction([bad])).toMatchObject({ success: false });
    }
    expect(await getEquipmentPurchases()).toEqual([]);
  });

  it('leaves a group order out of the forecast without touching the rest', async () => {
    const campaign = { id: 'c1', title: 'Essai', status: 'received', extraStock: { jersey: { M: 55 } } };
    await db.ref('equipment-campaigns/c1').set(campaign);
    expect(await setCampaignCountedAction('c1', false)).toEqual({ success: true });
    expect(db.read('equipment-campaigns/c1')).toEqual({ ...campaign, uncounted: true });
    expect(await setCampaignCountedAction('c1', true)).toEqual({ success: true });
    expect(db.read('equipment-campaigns/c1')).toEqual(campaign);
    expect(await setCampaignCountedAction('nope', false)).toMatchObject({ success: false });
    expect(db.read('equipment/jersey/stock')).toEqual({ M: 2 });
  });

  it('is closed to a role without the section', async () => {
    vi.mocked(requireSectionAccess).mockRejectedValue(new Error('Accès refusé'));
    expect(await savePurchasesAction([order])).toEqual({ success: false, error: 'Accès refusé' });
    expect(await receivePurchaseAction('x')).toEqual({ success: false, error: 'Accès refusé' });
    expect(await setCampaignCountedAction('c1', false)).toEqual({ success: false, error: 'Accès refusé' });
    expect(await saveForecastSettingsAction(DEFAULT_FORECAST_SETTINGS)).toEqual({ success: false, error: 'Accès refusé' });
    vi.mocked(requireSectionAccess).mockResolvedValue({ id: 'm1' } as never);
  });

  it('keeps the settings, and falls back on the defaults when they do not fit', async () => {
    expect(await getForecastSettings()).toEqual(DEFAULT_FORECAST_SETTINGS);
    const mine = { ...DEFAULT_FORECAST_SETTINGS, coverMonths: 12, serviceLevel: 99 as const };
    expect(await saveForecastSettingsAction(mine)).toEqual({ success: true });
    expect(await getForecastSettings()).toEqual(mine);
    expect(await saveForecastSettingsAction({ ...mine, coverMonths: 0 })).toMatchObject({ success: false });
    await db.ref('settings/stock-forecast').set({ coverMonths: 'x' });
    expect(await getForecastSettings()).toEqual(DEFAULT_FORECAST_SETTINGS);
  });
});
