import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRtdb, type MemoryRtdb } from '@/app/lib/firebase/memory-rtdb';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidatePath: vi.fn() }));
vi.mock('@/app/lib/firebase/client', async (original) => ({ ...(await original<object>()), isMockMode: false }));
vi.mock('@/app/lib/firebase/admin', () => ({ getAdminDatabase: () => state.db }));
vi.mock('@/app/lib/auth/admin-access', () => ({ requireSectionAccess: vi.fn(async () => ({ id: 'm1' })) }));

import { saveCountAction } from '@/app/admin/equipements/inventaire/actions';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { articlesToCount, readCount } from '@/app/lib/shop/stock-count';
import type { Equipment, EquipmentOrder } from '@/app/types/equipment';

const jersey = { id: 'JER', name: 'Maillot', sizes: ['M', 'L'], stock: { M: 5 }, price: 60, isAvailable: true } as unknown as Equipment;
const vest = { ...jersey, id: 'VES', name: 'Veste', sizes: ['L'], stock: { L: 55 } } as Equipment;
const order = (over: Partial<EquipmentOrder>): EquipmentOrder =>
  ({ id: 'o', source: 'stock', status: 'paid', items: [{ equipmentId: 'JER', equipmentName: 'Maillot', size: 'M', quantity: 2, unitPrice: 60 }], ...over }) as EquipmentOrder;
let db: MemoryRtdb;

beforeEach(() => {
  db = createMemoryRtdb({ equipment: structuredClone({ JER: jersey, VES: vest }) });
  state.db = db;
});

describe('articlesToCount', () => {
  it('sets aside the pieces members ordered from the stock and have not received', () => {
    const orders = [
      order({}),
      order({ status: 'pending' }),
      order({ status: 'delivered' }),
      order({ status: 'cancelled' }),
      order({ source: 'campaign' }),
      order({ imported: true }),
    ];
    expect(articlesToCount([jersey], orders)[0].sizes).toEqual([
      { size: 'M', stock: 5, reserved: 4 },
      { size: 'L', stock: 0, reserved: 0 },
    ]);
  });
});

describe('readCount', () => {
  const articles = articlesToCount([jersey, vest], []);
  it('puts every size the count does not name at zero', () => {
    expect(readCount('JER.L.2', articles)).toEqual({ counts: { 'JER|M': '0', 'JER|L': '2', 'VES|L': '0' }, unknown: [] });
    expect(readCount(undefined, articles)).toBeNull();
  });
  it('reports what the catalogue does not know', () => {
    expect(readCount('JER.3XL.1~OLD.L.2~JER.M.x~VES.L.1', articles)).toMatchObject({
      counts: { 'JER|M': '0', 'VES|L': '1' },
      unknown: ['JER 3XL 1', 'OLD L 2', 'JER M x'],
    });
  });
});

describe('saveCountAction', () => {
  it('writes the counted sizes and leaves the rest of the article alone', async () => {
    const res = await saveCountAction([
      { equipmentId: 'JER', changes: [{ size: 'M', from: 5, to: 1 }, { size: 'L', from: 0, to: 2 }] },
      { equipmentId: 'VES', changes: [{ size: 'L', from: 55, to: 0 }] },
    ]);
    expect(res).toEqual({ success: true, saved: 2, moved: [] });
    expect(requireSectionAccess).toHaveBeenCalledWith('equipements');
    expect(db.read('equipment/JER')).toEqual({ ...jersey, stock: { M: 1, L: 2 } });
    expect(db.read('equipment/VES/stock')).toEqual({ L: 0 });
  });

  it('leaves an article whose stock moved since the page was opened', async () => {
    const res = await saveCountAction([
      { equipmentId: 'JER', changes: [{ size: 'L', from: 0, to: 3 }, { size: 'M', from: 6, to: 1 }] },
      { equipmentId: 'VES', changes: [{ size: 'L', from: 55, to: 2 }] },
    ]);
    expect(res).toEqual({ success: true, saved: 1, moved: ['Maillot'] });
    expect(db.read('equipment/JER/stock')).toEqual({ M: 5 });
    expect(db.read('equipment/VES/stock')).toEqual({ L: 2 });
  });

  it('refuses an unknown size, a negative count and a stranger, writing nothing', async () => {
    const one = (size: string, to: number) => [{ equipmentId: 'JER', changes: [{ size, from: 5, to }] }];
    expect(await saveCountAction(one('XS', 1))).toMatchObject({ success: false });
    expect(await saveCountAction(one('M', -1))).toMatchObject({ success: false });
    expect(await saveCountAction([])).toMatchObject({ success: false });
    vi.mocked(requireSectionAccess).mockRejectedValueOnce(new Error('Accès refusé'));
    expect(await saveCountAction(one('M', 1))).toEqual({ success: false, error: 'Accès refusé' });
    expect(db.read('equipment/JER/stock')).toEqual({ M: 5 });
  });
});
