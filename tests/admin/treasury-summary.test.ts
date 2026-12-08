import { describe, it, expect } from 'vitest';
import {
  buildInboxSummary,
  buildStockSummary,
  buildTreasurySummary,
  lastMonths,
  paidDay,
  type TreasuryInput,
} from '@/app/admin/lib/treasury-summary';
import type { BankTransaction, Equipment, EquipmentCampaign, EquipmentOrder } from '@/app/types/equipment';
import type { ContactRequest } from '@/app/types';

const NOW = new Date('2026-12-07T10:00:00Z');

const order = (over: Partial<EquipmentOrder>): EquipmentOrder => ({
  id: over.id ?? Math.random().toString(36).slice(2),
  memberName: 'Membre',
  memberEmail: 'm@example.test',
  items: [],
  totalPrice: 0,
  status: 'pending',
  createdAt: '2026-12-01T09:00:00Z',
  ...over,
});

const tx = (over: Partial<BankTransaction>): BankTransaction => ({
  id: over.id ?? Math.random().toString(36).slice(2),
  importedAt: '2026-12-02T08:00:00Z',
  valueDate: '2026-12-01',
  amountCents: 0,
  counterpartyName: 'X',
  counterpartyIbanLast4: '0000',
  communication: '',
  status: 'unmatched',
  ...over,
});

const input = (over: Partial<TreasuryInput>): TreasuryInput => ({
  orders: [],
  transactions: [],
  openCampaign: null,
  hasBankAccount: true,
  deadlineDays: 14,
  todayIso: '2026-12-07',
  now: NOW,
  ...over,
});

describe('lastMonths', () => {
  it('ends with the current month and crosses the year', () => {
    const months = lastMonths('2026-02-15', 4);
    expect(months).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});

describe('paidDay', () => {
  it('takes paidAt, then the last update for orders paid before the payments feature', () => {
    expect(paidDay({ paidAt: '2026-11-03', createdAt: '2026-10-01T00:00:00Z' })).toBe('2026-11-03');
    expect(paidDay({ updatedAt: '2026-09-04T10:00:00Z', createdAt: '2026-09-01T00:00:00Z' })).toBe('2026-09-04');
    expect(paidDay({ createdAt: 'garbage' })).toBeNull();
  });
});

describe('buildTreasurySummary', () => {
  it('sums what is left to collect, what came in this year and what waits to be handed over, in cents', () => {
    const s = buildTreasurySummary(
      input({
        orders: [
          order({ status: 'pending', totalPrice: 0.1 }),
          order({ status: 'pending', totalPrice: 0.2 }),
          order({ status: 'paid', totalPrice: 83, paidAt: '2026-12-02' }),
          order({ status: 'delivered', totalPrice: 40, paidAt: '2026-03-10', createdAt: '2026-03-01T00:00:00Z' }),
          order({ status: 'delivered', totalPrice: 99, paidAt: '2025-11-10', createdAt: '2025-11-01T00:00:00Z' }),
          order({ status: 'cancelled', totalPrice: 500 }),
        ],
      })
    );
    expect(s.toCollect).toEqual({ cents: 30, count: 2 });
    expect(s.collectedThisYear).toEqual({ cents: 12300, count: 2 });
    expect(s.toHandOver).toEqual({ cents: 8300, count: 1 });
    // Ordered in 2026: 0.30 pending + 83 + 40 paid; cancelled and 2025 orders do not count.
    expect(s.collectionRate).toBe(100);
    expect(s.register).toHaveLength(6);
  });

  it('gives no collection rate without any order this year', () => {
    expect(buildTreasurySummary(input({})).collectionRate).toBeNull();
  });

  it('buckets the receipts of the last 12 months, the current month last', () => {
    const s = buildTreasurySummary(
      input({
        orders: [
          order({ status: 'paid', totalPrice: 50, paidAt: '2026-12-01' }),
          order({ status: 'confirmed', totalPrice: 25, paidAt: '2026-12-05' }),
          order({ status: 'delivered', totalPrice: 10, paidAt: '2026-01-20' }),
          // Thirteen months back: out of the chart.
          order({ status: 'delivered', totalPrice: 999, paidAt: '2025-11-30' }),
        ],
      })
    );
    expect(s.months).toHaveLength(12);
    expect(s.months[0].month).toBe('2026-01');
    expect(s.months[0]).toMatchObject({ cents: 1000, count: 1 });
    expect(s.months[11]).toEqual({ month: '2026-12', cents: 7500, count: 2 });
  });

  it('lists unpaid orders oldest first and flags those past the deadline', () => {
    const s = buildTreasurySummary(
      input({
        deadlineDays: 10,
        orders: [
          order({ id: 'new', memberName: 'Ana', createdAt: '2026-12-06T09:00:00Z', totalPrice: 60, paymentReference: '123456789002' }),
          order({ id: 'old', memberName: 'Bo', createdAt: '2026-11-20T09:00:00Z', totalPrice: 83 }),
        ],
      })
    );
    expect(s.oldestUnpaid.map((r) => r.id)).toEqual(['old', 'new']);
    expect(s.oldestUnpaid[0]).toMatchObject({ ageDays: 17, ageLabel: '2 sem.', late: true, cents: 8300 });
    expect(s.oldestUnpaid[1]).toMatchObject({ late: false, ageLabel: 'hier', reference: '123456789002' });
    expect(s.lateUnpaidCount).toBe(1);
    expect(s.deadlineDays).toBe(10);
  });

  it('falls back to a week when the club sets no payment deadline', () => {
    expect(buildTreasurySummary(input({ deadlineDays: 0 })).deadlineDays).toBe(7);
  });

  it('reads the bank queue and the last CODA import', () => {
    const s = buildTreasurySummary(
      input({
        transactions: [
          tx({ id: 'a', valueDate: '2026-11-28', amountCents: 8300, reason: 'no-reference', importedAt: '2026-12-01T08:00:00Z' }),
          tx({ id: 'b', valueDate: '2026-12-03', amountCents: 1500, importedAt: '2026-12-04T08:00:00Z' }),
          tx({ id: 'c', status: 'matched', amountCents: 4000, importedAt: '2026-12-05T08:00:00Z' }),
        ],
      })
    );
    expect(s.bank.unmatchedCount).toBe(2);
    expect(s.bank.unmatchedCents).toBe(9800);
    expect(s.bank.unmatched.map((t) => t.id)).toEqual(['b', 'a']);
    expect(s.bank.unmatched[1].reason).toBe('no-reference');
    expect(s.bank.lastImportAt).toBe('2026-12-05T08:00:00Z');
  });

  it('summarises the open campaign: days left, orders and amount', () => {
    const campaign: EquipmentCampaign = {
      id: 'c1',
      title: 'Hiver 2027',
      equipmentIds: [],
      closesAt: '2026-12-17T10:00:00Z',
      createdAt: '2026-11-27T10:00:00Z',
      status: 'open',
    };
    const s = buildTreasurySummary(
      input({
        openCampaign: campaign,
        orders: [
          order({ campaignId: 'c1', totalPrice: 83 }),
          order({ campaignId: 'c1', status: 'paid', totalPrice: 40 }),
          order({ campaignId: 'c1', status: 'cancelled', totalPrice: 99 }),
          order({ totalPrice: 10 }),
        ],
      })
    );
    expect(s.campaign).toEqual({
      id: 'c1',
      title: 'Hiver 2027',
      closesAt: '2026-12-17T10:00:00Z',
      daysLeft: 10,
      spanDays: 20,
      orderCount: 2,
      cents: 12300,
    });
  });
});

describe('buildStockSummary', () => {
  const item = (over: Partial<Equipment>): Equipment => ({
    id: 'i',
    name: 'Maillot',
    category: 'Maillot',
    description: '',
    price: 0,
    sizes: [],
    stock: {},
    imageUrl: '',
    isAvailable: true,
    ...over,
  });

  it('values the shelf and lists the sizes on sale that are about to run out', () => {
    const s = buildStockSummary([
      item({ id: 'm', name: 'Maillot', price: 83, sizes: ['S', 'M', 'L'], stock: { S: 3, M: 0, L: 1 } }),
      item({ id: 'b', name: 'Bidon', price: 8.5, sizes: ['U'], stock: { U: 10 } }),
      item({ id: 'x', name: 'Ancien', price: 50, sizes: ['M'], stock: { M: 0 }, isAvailable: false }),
    ]);
    expect(s.units).toBe(14);
    expect(s.valueCents).toBe(4 * 8300 + 10 * 850);
    expect(s.lowSizes).toEqual([
      { id: 'm', name: 'Maillot', size: 'M', units: 0 },
      { id: 'm', name: 'Maillot', size: 'L', units: 1 },
    ]);
    expect(s.lowSizeCount).toBe(2);
    expect(s.availableItems).toBe(2);
  });
});

describe('buildInboxSummary', () => {
  it('keeps the new messages, newest first', () => {
    const msg = (id: string, status: ContactRequest['status'], createdAt: string): ContactRequest => ({
      id,
      fullName: id,
      email: 'a@example.test',
      topic: 'general' as ContactRequest['topic'],
      subject: `Sujet ${id}`,
      message: '',
      status,
      createdAt,
    });
    const s = buildInboxSummary(
      [
        msg('a', 'new', '2026-12-01T10:00:00Z'),
        msg('b', 'read', '2026-12-06T10:00:00Z'),
        msg('c', 'new', '2026-12-06T10:00:00Z'),
      ],
      NOW
    );
    expect(s.unreadCount).toBe(2);
    expect(s.latest.map((m) => m.id)).toEqual(['c', 'a']);
    expect(s.latest[0].ageLabel).toBe('hier');
  });
});
