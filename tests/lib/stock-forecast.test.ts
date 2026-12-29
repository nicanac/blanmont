import { describe, expect, it } from 'vitest';
import type { Equipment, EquipmentCampaign, EquipmentOrder, EquipmentPurchase } from '@/app/types/equipment';
import {
  collectStockHistory,
  DEFAULT_FORECAST_SETTINGS,
  forecastStock,
  unitsToCover,
  type StockHistory,
} from '@/app/lib/shop/stock-forecast';

const NOW = new Date('2026-12-29T12:00:00Z');

const article = (stock: Record<string, number>, extra: Partial<Equipment> = {}): Equipment => ({
  id: 'jersey',
  name: 'Maillot',
  category: 'Maillot',
  description: '',
  price: 60,
  sizes: Object.keys(stock),
  stock,
  imageUrl: '',
  isAvailable: true,
  ...extra,
});
const purchase = (orderedAt: string, sizes: Record<string, number>, extra: Partial<EquipmentPurchase> = {}): EquipmentPurchase => ({
  id: `p-${orderedAt}`,
  orderedAt,
  status: 'received',
  createdAt: orderedAt,
  lines: Object.entries(sizes).map(([size, quantity]) => ({ equipmentId: 'jersey', equipmentName: 'Maillot', size, quantity })),
  ...extra,
});
const order = (size: string, quantity: number, extra: Partial<EquipmentOrder> = {}): EquipmentOrder => ({
  id: `o-${size}-${quantity}`,
  memberName: 'A',
  memberEmail: 'a@exemple.be',
  items: [{ equipmentId: 'jersey', equipmentName: 'Maillot', size, quantity, unitPrice: 60 }],
  totalPrice: 60 * quantity,
  status: 'paid',
  source: 'stock',
  createdAt: '2026-06-01T10:00:00.000Z',
  ...extra,
});
const campaign = (extra: Partial<EquipmentCampaign>): EquipmentCampaign => ({
  id: 'c1',
  title: 'Printemps',
  equipmentIds: ['jersey'],
  closesAt: '2026-03-01T00:00:00.000Z',
  status: 'received',
  createdAt: '2026-02-01T00:00:00.000Z',
  ...extra,
});
const collect = (input: Partial<Parameters<typeof collectStockHistory>[0]>): StockHistory =>
  collectStockHistory({ equipment: [], orders: [], campaigns: [], purchases: [], now: NOW, ...input });
const sizeOf = (history: StockHistory, size: string) => history.articles[0].sizes.find((s) => s.size === size)!;

describe('unitsToCover', () => {
  it('gives the Poisson quantile', () => {
    // Reference values of the Poisson law.
    expect(unitsToCover(1, 95)).toBe(3);
    expect(unitsToCover(5, 90)).toBe(8);
    expect(unitsToCover(5, 95)).toBe(9);
    expect(unitsToCover(5, 99)).toBe(11);
    expect(unitsToCover(20, 95)).toBe(28);
  });

  it('asks for nothing when nothing sells, and stays finite on huge volumes', () => {
    expect(unitsToCover(0, 99)).toBe(0);
    expect(unitsToCover(2000, 95)).toBe(2074);
  });
});

describe('what went out of the stock', () => {
  it('is what was bought and is no longer on the shelf', () => {
    const history = collect({ equipment: [article({ M: 4, L: 0 })], purchases: [purchase('2024-12-29', { M: 10, L: 6 })] });
    expect(sizeOf(history, 'M')).toMatchObject({ bought: 10, sold: 6, stock: 4 });
    expect(sizeOf(history, 'L')).toMatchObject({ bought: 6, sold: 6 });
    expect(history.articles[0].years).toBeCloseTo(2, 1);
    expect(history.unexplained).toBe(0);
  });

  it('never counts an order of the site twice', () => {
    // 10 bought, 3 sold on the site (already out of the stock), 4 left: 3 went out before the site.
    const history = collect({ equipment: [article({ M: 4 })], purchases: [purchase('2024-12-29', { M: 10 })], orders: [order('M', 3)] });
    expect(sizeOf(history, 'M').sold).toBe(6);
  });

  it('ignores cancelled orders and unpaid campaign orders, keeps unpaid stock orders', () => {
    const history = collect({
      equipment: [article({ M: 0 })],
      orders: [
        order('M', 1, { status: 'cancelled' }),
        order('M', 2, { status: 'pending' }),
        order('M', 4, { status: 'pending', source: 'campaign', campaignId: 'c1' }),
        order('M', 8, { status: 'delivered', source: 'campaign', campaignId: 'c1' }),
      ],
    });
    expect(sizeOf(history, 'M').sold).toBe(10);
  });

  it('counts the extras of a campaign once received, as incoming before', () => {
    const extraStock = { jersey: { M: 5 } };
    const equipment = [article({ M: 5 })];
    const before = collect({ equipment, campaigns: [campaign({ status: 'ordered', extraStock })] });
    expect(sizeOf(before, 'M')).toMatchObject({ bought: 0, incoming: 5 });
    const after = collect({
      equipment,
      campaigns: [campaign({ extraStock, supplierOrderedAt: '2026-03-02T10:00:00.000Z', receivedAt: '2026-04-27T10:00:00.000Z' })],
      orders: [order('M', 3, { source: 'campaign', campaignId: 'c1' })],
    });
    expect(sizeOf(after, 'M')).toMatchObject({ bought: 5, incoming: 0, sold: 3 });
    expect(after.articles[0].orderedByYear).toEqual({ '2026': 8 });
    expect(after.measuredLeadWeeks).toBe(8);
  });

  it('forgets a test campaign and its orders once it is left out', () => {
    // A test order of 55 pieces, received, then a count that finds an empty shelf: 55 pieces seem to have been sold.
    const test = campaign({ extraStock: { jersey: { M: 55 } }, supplierOrderedAt: '2026-11-24T10:00:00.000Z', receivedAt: '2026-11-24T10:01:00.000Z' });
    const input = { equipment: [article({ M: 0 })], orders: [order('M', 1, { source: 'campaign', campaignId: 'c1' }), order('M', 2)] };
    expect(sizeOf(collect({ ...input, campaigns: [test] }), 'M')).toMatchObject({ bought: 55, sold: 56 });
    const history = collect({ ...input, campaigns: [{ ...test, uncounted: true }] });
    expect(sizeOf(history, 'M')).toMatchObject({ bought: 0, sold: 2 });
    expect(history.articles[0].orderedByYear).toEqual({});
  });

  it('says when purchases are missing', () => {
    const history = collect({ equipment: [article({ M: 7 })], orders: [order('M', 2)], purchases: [purchase('2025-01-01', { M: 5 })] });
    expect(history.unexplained).toBe(4);
    expect(sizeOf(history, 'M').sold).toBe(2);
  });

  it('spreads a short history over one year', () => {
    const history = collect({ equipment: [article({ M: 0 })], purchases: [purchase('2026-11-01', { M: 6 })] });
    expect(history.articles[0].years).toBe(1);
  });

  it('does not measure a delay nobody noted', () => {
    expect(collect({ equipment: [article({ M: 0 })], purchases: [purchase('2025-01-01', { M: 1 })] }).measuredLeadWeeks).toBeNull();
    const measured = collect({ equipment: [article({ M: 0 })], purchases: [purchase('2025-01-01', { M: 1 }, { receivedAt: '2025-02-05' })] });
    expect(measured.measuredLeadWeeks).toBe(5);
  });
});

describe('the forecast', () => {
  const run = (stock: Record<string, number>, bought: Record<string, number>, extra: Partial<EquipmentPurchase>[] = [], equipment: Partial<Equipment> = {}) =>
    forecastStock(
      collect({
        equipment: [article(stock, equipment)],
        purchases: [purchase('2024-12-29', bought), ...extra.map((e, i) => ({ ...purchase('2026-12-01', {}), id: `x${i}`, ...e }))],
      }),
      DEFAULT_FORECAST_SETTINGS,
      NOW
    )[0];

  it('orders up to what the next months may ask', () => {
    // 24 sold in 2 years = 12 a year; 6 months + 8 weeks = 7,84 expected; 95 % of cases = 13.
    const m = run({ M: 5 }, { M: 29 }).sizes[0];
    expect(m.perYear).toBeCloseTo(12, 1);
    expect(m).toMatchObject({ target: 13, toOrder: 8, state: 'next' });
  });

  it('tells a rupture, an urgent size, a size on its way, a quiet one and one that never sold apart', () => {
    const lines = [{ equipmentId: 'jersey', equipmentName: 'Maillot', size: 'L', quantity: 20 }];
    const row = run({ S: 0, M: 3, L: 0, XL: 20, XXL: 2 }, { S: 24, M: 27, L: 24, XL: 21, XXL: 2 }, [{ status: 'ordered', lines }]);
    expect(row.sizes.map((s) => s.state)).toEqual(['out', 'now', 'incoming', 'ok', 'idle']);
    expect(row.state).toBe('out');
    expect(row.orderBy).toBe('2026-12-29');
    expect(row.sizes[4].toOrder).toBe(0);
  });

  it('does not propose again what is already ordered', () => {
    const lines = [{ equipmentId: 'jersey', equipmentName: 'Maillot', size: 'M', quantity: 8 }];
    expect(run({ M: 5 }, { M: 29 }, [{ status: 'ordered', lines }]).toOrder).toBe(0);
  });

  it('gives a later date to a well stocked article', () => {
    const row = run({ M: 14 }, { M: 38 });
    expect(row.toOrder).toBe(0);
    expect(row.monthsLeft).toBeCloseTo(14, 0);
    // 14 held, reorder at 4 (12 a year × 8 weeks): 10 units later, ten months.
    expect(row.orderBy).toMatch(/^2027-(10|11)/);
  });

  it('never orders a hidden article, and asks more for more safety', () => {
    expect(run({ M: 0 }, { M: 24 }, [], { isAvailable: false })).toMatchObject({ toOrder: 0, sold: 24, orderBy: null });
    const history = collect({ equipment: [article({ M: 0 })], purchases: [purchase('2024-12-29', { M: 24 })] });
    const at = (serviceLevel: 90 | 95 | 99) => forecastStock(history, { ...DEFAULT_FORECAST_SETTINGS, serviceLevel }, NOW)[0].toOrder;
    expect(at(90)).toBeLessThan(at(95));
    expect(at(95)).toBeLessThan(at(99));
  });
});

describe('a size that sells very little', () => {
  it('is not called urgent while it is at its target', () => {
    // 1 sold in 3 years: one unit on the shelf is all it takes.
    const history = collect({ equipment: [article({ XL: 1 })], purchases: [purchase('2023-12-29', { XL: 2 })] });
    const [row] = forecastStock(history, DEFAULT_FORECAST_SETTINGS, NOW);
    expect(row.sizes[0]).toMatchObject({ target: 1, toOrder: 0, state: 'ok' });
    expect(row.orderBy! > '2027-06-01').toBe(true);
  });
});
