import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRtdb, type MemoryRtdb } from '@/app/lib/firebase/memory-rtdb';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidatePath: vi.fn() }));
vi.mock('@/app/lib/firebase/client', async (original) => ({ ...(await original<object>()), isMockMode: false }));
vi.mock('@/app/lib/firebase/admin', () => ({ getAdminDatabase: () => state.db }));
vi.mock('@/app/lib/auth/admin-access', () => ({ requireSectionAccess: vi.fn(async () => ({ id: 'm1' })) }));

import {
  applyHistoryAction,
  previewHistoryAction,
  removeHistoryAction,
} from '@/app/admin/commandes/campagnes/historique/actions';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { getEquipmentCampaigns, transitionEquipmentCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { readEquipment } from '@/app/lib/firebase/equipment';
import { getOrdersByMember, readEquipmentOrders } from '@/app/lib/firebase/equipment-orders';
import { HISTORY_COLUMNS, matchMember, missingOrders, parseHistory, planHistory } from '@/app/lib/shop/history-import';
import { collectStockHistory } from '@/app/lib/shop/stock-forecast';
import { toCsv } from '@/app/lib/csv';

const JERSEY = { id: 'JER', name: 'Maillot', productCode: 'JER', sizes: ['M', 'L'], stock: { M: 5, L: 5 }, price: 60, isAvailable: true };
const TWIN = { ...JERSEY, id: 'jersey-2' };
const MEMBERS = {
  m1: { name: 'Zoé Vandelaer', email: 'zoe@example.test' },
  m2: { name: 'Vander Meulen Tom', firstName: 'Tom', lastName: 'Vander Meulen' },
};

// Order, ordered, arrival, member, code, Gobik reference, article, size, quantity, price, status, paid, handed over, note
const A = 'Commande 1 – 2025';
const ROWS = [
  [A, '03/02/2025', 'oui', 'Zoé Vandelaer', 'JER', 'JERSEY', 'Maillot', 'L', '2', '57,5', 'remise', '', '', ''],
  [A, '03/02/2025', 'oui', 'Zoé Vandelaer', 'JER', 'JERSEY', 'Maillot', 'XXXL', '1', '57,5', 'remise', '', '', 'Échange'],
  [A, '03/02/2025', 'oui', 'Tom Vandermeulen', 'VEST9', 'SKI PRO', 'Veste d’hiver', 'M', '1', '130', 'remise', '10/02/2025', '01/04/2025', ''],
  [A, '03/02/2025', 'oui', 'STOCK', 'JER', 'JERSEY', 'Maillot', 'M', '3', '57,5', 'remise', '', '', ''],
  ['', '05/05/2025', '', 'Ancien Membre', 'JER', 'JERSEY', 'Maillot', 'M', '1', '57,5', 'remise', '05/05/2025', '', ''],
  ['Commande 3 – 2025', '04/11/2025', '', 'Zoé Vandelaer', 'VEST9', 'SKI PRO', 'Veste d’hiver', 'S', '1', '136', 'payée', '', '', ''],
  ['Commande 3 – 2025', '04/11/2025', '', 'Zoé Vandelaer', 'JER', 'JERSEY', 'Maillot', 'L', '1', '59', 'annulée', '06/11/2025', '', 'Remboursé'],
  ['Commande 3 – 2025', '04/11/2025', '', 'STOCK', 'JER', 'JERSEY', 'Maillot', 'L', '4', '59', 'payée', '', '', ''],
];
const csv = (rows: string[][]): string => toCsv([[...HISTORY_COLUMNS], ...rows], ';');
const TODAY = '2026-12-29';
let db: MemoryRtdb;

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00Z`), toFake: ['Date'] });
  db = createMemoryRtdb({ equipment: { JER: structuredClone(JERSEY) }, members: structuredClone(MEMBERS) });
  state.db = db;
});

describe('parseHistory', () => {
  it('refuses a doubtful line and says why', () => {
    const line = (changes: Record<number, string>): string[] => ROWS[0].map((cell, i) => changes[i] ?? cell);
    const { rows, problems } = parseHistory(
      csv([line({ 7: 'L?' }), line({ 7: '' }), line({ 1: '31/02/2025' }), line({ 1: '01/01/2027' }), line({ 10: 'gratuit' }), line({ 8: '0' }), line({ 2: '01/01/2025' }), line({ 0: '', 3: 'Stock' }), line({ 4: 'a/b' })]),
      TODAY
    );
    expect(rows).toEqual([]);
    expect(problems.map((p) => p.line)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(problems[0].message).toContain('Taille inconnue');
    expect(parseHistory('Commande;Membre\n', TODAY).error).toContain('Commandée le');
  });
});

describe('matchMember', () => {
  const members = Object.entries(MEMBERS).map(([id, m]) => ({ id, ...m }));
  it('reads a name in any order, and only suggests a close one', () => {
    expect(matchMember('VANDELAER zoe', members)).toEqual({ id: 'm1', sure: true });
    expect(matchMember('Zoé Vandelaar', members)).toEqual({ id: 'm1', sure: false });
    expect(matchMember('T. Vander Meulen', members)).toEqual({ id: 'm2', sure: false });
    expect(matchMember('A. Vander Meulen', members)).toBeNull();
    expect(matchMember('Léa Vandelaer', members)).toBeNull();
    expect(matchMember('Zoé Vandelaer', [...members, { id: 'm3', name: 'Zoé Vandelaer' }])).toBeNull();
  });
});

describe('planHistory', () => {
  it('asks which article when two answer to the same code', () => {
    const { rows } = parseHistory(csv([ROWS[0].map((c, i) => (i === 4 ? 'jers' : c))]), TODAY);
    const both = [JERSEY, TWIN] as never[];
    expect(planHistory(rows, both, []).articles[0]).toMatchObject({ id: null, isNew: false });
    expect(planHistory(rows, both, [], { articles: { jers: 'jersey-2' } }).orders[0].items[0].equipmentId).toBe('jersey-2');
    // The article whose own id is the code wins without asking.
    expect(planHistory(parseHistory(csv([ROWS[0]]), TODAY).rows, both, []).articles[0].id).toBe('JER');
  });
});

describe('missingOrders', () => {
  it('finds the holes in the numbering', () => {
    expect(missingOrders(['Commande 3 – 2026', 'Commande 1 – 2026', 'Commande 2 – 2025 (septembre)', 'Vestes 2024'])).toEqual([
      'Commande 1 – 2025',
      'Commande 2 – 2026',
    ]);
  });
});

describe('importing the past orders', () => {
  it('shows the plan without writing', async () => {
    const before = db.read('');
    const res = await previewHistoryAction({ text: csv(ROWS) });
    if (!res.success) throw new Error(res.error);
    expect(res.preview.campaigns).toMatchObject([
      { title: A, received: true, known: false, members: 2, memberPieces: 4, stockPieces: 3, total: 302.5 },
      { received: false, members: 1, memberPieces: 1, stockPieces: 4, total: 136 },
    ]);
    expect(res.preview.fromStock).toEqual({ orders: 1, pieces: 1 });
    expect(res.preview.newSizes).toEqual([{ equipmentId: 'JER', equipmentName: 'Maillot', size: '3XL' }]);
    expect(res.preview.people.map((p) => [p.memberId, p.sure])).toEqual([['m1', true], ['m2', false], [null, true]]);
    expect(db.read('')).toEqual(before);
    expect(vi.mocked(requireSectionAccess).mock.calls.flat()).toEqual(['commandes', 'equipements']);
  });

  it('recreates each order once, closed, without moving the stock', async () => {
    const text = csv(ROWS);
    expect(await applyHistoryAction({ text })).toEqual({ success: true, campaigns: 2, orders: 5, articles: 1, sizes: 1 });
    expect(await applyHistoryAction({ text })).toMatchObject({ campaigns: 0, orders: 0, articles: 0, sizes: 0 });

    const equipment = await readEquipment();
    expect(equipment.find((e) => e.id === 'JER')).toMatchObject({ sizes: ['M', 'L', '3XL'], stock: { M: 5, L: 5 } });
    expect(equipment.find((e) => e.id === 'VEST9')).toMatchObject({ name: 'Veste d’hiver', category: 'Veste', price: 136, gobikReference: 'SKI PRO' });

    const [third, first] = await getEquipmentCampaigns();
    expect(first).toMatchObject({ title: A, status: 'received', extraStock: { JER: { M: 3 } }, imported: true });
    expect(first.receivedAt).toBeUndefined();
    expect(third).toMatchObject({ status: 'ordered', supplierOrderedAt: '2025-11-04T11:00:00.000Z' });

    const own = await getOrdersByMember('m1');
    expect(own.map((o) => [o.status, o.totalPrice]).sort()).toEqual([['cancelled', 59], ['delivered', 172.5], ['paid', 136]]);
    expect(own.find((o) => o.status === 'delivered')).toMatchObject({ memberEmail: 'zoe@example.test', source: 'campaign', campaignId: first.id, notes: 'Échange' });
    expect((await getOrdersByMember('m2'))[0]).toMatchObject({ paidAt: '2025-02-10', deliveredAt: '2025-04-01T11:00:00.000Z' });
    expect((await readEquipmentOrders()).find((o) => o.memberName === 'Ancien Membre')).toMatchObject({ source: 'stock', memberEmail: '' });
  });

  it('feeds the stock statistics', async () => {
    await applyHistoryAction({ text: csv(ROWS) });
    const history = collectStockHistory({
      equipment: await readEquipment(),
      orders: await readEquipmentOrders(),
      campaigns: await getEquipmentCampaigns(),
      purchases: [],
    });
    const jersey = history.articles.find((a) => a.id === 'JER');
    expect(jersey?.orderedByYear).toEqual({ 2025: 10 });
    expect(jersey?.sizes.map((s) => [s.size, s.bought, s.sold, s.incoming])).toEqual([['M', 3, 1, 0], ['L', 0, 2, 4], ['3XL', 0, 1, 0]]);
    expect(history.articles.find((a) => a.id === 'VEST9')?.orderedByYear).toEqual({ 2025: 2 });
    expect(history.measuredLeadWeeks).toBeNull();
  });

  it('follows the choices made on screen', async () => {
    const choices = {
      members: { 'Tom Vandermeulen': '', 'Ancien Membre': 'm2' },
      days: { [A]: { orderedAt: '2025-01-15', receivedAt: '2025-03-12' } },
    };
    await applyHistoryAction({ text: csv(ROWS), choices });
    const first = (await getEquipmentCampaigns()).find((c) => c.title === A);
    expect(first).toMatchObject({ supplierOrderedAt: '2025-01-15T11:00:00.000Z', receivedAt: '2025-03-12T11:00:00.000Z' });
    expect((await getOrdersByMember('m2')).map((o) => o.source)).toEqual(['stock']);
    expect(
      await applyHistoryAction({ text: csv(ROWS), choices: { days: { [A]: { orderedAt: '2025-03-15', receivedAt: '2025-03-12' } } } })
    ).toMatchObject({ success: false });
  });

  it('takes everything back out, except a group order moved since', async () => {
    const site = { id: 'c0', title: 'Vestes', equipmentIds: ['JER'], status: 'received', closesAt: '2026-01-01', createdAt: '2026-01-01' };
    await db.ref('equipment-campaigns/c0').set(site);
    await applyHistoryAction({ text: csv(ROWS) });
    const third = (await getEquipmentCampaigns()).find((c) => c.title.startsWith('Commande 3'));
    await transitionEquipmentCampaign(third!.id, 'received');
    expect(db.read('equipment/JER/stock')).toEqual({ M: 5, L: 9 });

    expect(await removeHistoryAction()).toEqual({ success: true, campaigns: 1, orders: 3, kept: 1 });
    expect((await getEquipmentCampaigns()).map((c) => c.id).sort()).toEqual(['c0', third!.id].sort());
    expect(await readEquipmentOrders()).toHaveLength(2);
    expect(db.read('equipment/JER/stock')).toEqual({ M: 5, L: 9 });
  });

  it('refuses when the members cannot be read, or without the rights', async () => {
    await db.ref('members').remove();
    expect(await applyHistoryAction({ text: csv(ROWS) })).toMatchObject({ success: false });
    vi.mocked(requireSectionAccess).mockRejectedValue(new Error('Accès refusé'));
    expect(await previewHistoryAction({ text: csv(ROWS) })).toEqual({ success: false, error: 'Accès refusé' });
    expect(await removeHistoryAction()).toMatchObject({ success: false });
    expect(await getEquipmentCampaigns()).toEqual([]);
  });
});
