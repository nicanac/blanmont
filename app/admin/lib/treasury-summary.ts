/**
 * Figures of the delegated dashboard (Trésorier and other roles without full admin rights): the
 * cash book of the kit orders, the bank queue, the open campaign, the club stock, the unread
 * contact messages and the affiliation bulletins to handle. Pure: the loader passes the records and
 * the request time, so the page never reads the clock and every figure is testable. Amounts are
 * summed in cents (no drifting cent).
 */
import type {
  BankTransaction,
  BankTransactionReason,
  Equipment,
  EquipmentCampaign,
  EquipmentOrder,
} from '@/app/types/equipment';
import type { ContactRequest } from '@/app/types';
import type { AffiliationRequest } from '@/app/types/affiliation';
import { affiliationStatusMeta, applicantName, requestTotal } from '@/app/lib/affiliation/status';
import { ageInDays, formatAge, LATE_AFTER_DAYS } from './todo-ledger';

const DAY_MS = 86_400_000;

const toCents = (euros: number): number => Math.round((Number.isFinite(euros) ? euros : 0) * 100);

/** Paid, in any of the states that follow a payment. */
const isPaid = (o: Pick<EquipmentOrder, 'status'>): boolean =>
  o.status === 'paid' || o.status === 'confirmed' || o.status === 'delivered';

/** The day an order was paid (YYYY-MM-DD): its paidAt, else (orders before the payments feature) its last update. */
export function paidDay(o: Pick<EquipmentOrder, 'paidAt' | 'updatedAt' | 'createdAt'>): string | null {
  const day = (o.paidAt ?? o.updatedAt ?? o.createdAt ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/** "YYYY-MM" of the `count` months ending with the month of `todayIso`, oldest first. */
export function lastMonths(todayIso: string, count: number): string[] {
  const year = Number(todayIso.slice(0, 4));
  const month = Number(todayIso.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(year, month - (count - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

const monthFormatter = new Intl.DateTimeFormat('fr-BE', { month: 'short', timeZone: 'UTC' });
const monthLongFormatter = new Intl.DateTimeFormat('fr-BE', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "déc." from "2026-12". */
export const monthShort = (ym: string): string => monthFormatter.format(new Date(`${ym}-01T00:00:00Z`));
/** "décembre 2026" from "2026-12". */
export const monthLong = (ym: string): string => monthLongFormatter.format(new Date(`${ym}-01T00:00:00Z`));

export interface MonthReceipts {
  /** YYYY-MM */
  month: string;
  cents: number;
  count: number;
}

export interface UnpaidOrderRow {
  id: string;
  memberName: string;
  cents: number;
  /** 12-digit OGM, unformatted. */
  reference?: string;
  ageDays: number | null;
  ageLabel: string | null;
  /** Past the payment deadline (or a week when the club sets none). */
  late: boolean;
}

export interface UnmatchedCreditRow {
  id: string;
  counterpartyName: string;
  cents: number;
  valueDate: string;
  reason?: BankTransactionReason;
}

export interface CampaignSummary {
  id: string;
  title: string;
  closesAt: string;
  /** Whole days before the campaign closes (0 = closes today). */
  daysLeft: number;
  /** Days from its creation to its closing, for the progress tick. */
  spanDays: number;
  orderCount: number;
  cents: number;
}

export interface TreasurySummary {
  year: number;
  /** Orders waiting for payment, all seasons. */
  toCollect: { cents: number; count: number };
  /** Payments received this calendar year. */
  collectedThisYear: { cents: number; count: number };
  /** Paid but not handed over yet. */
  toHandOver: { cents: number; count: number };
  /** Whole % of this year's ordered amount already paid (null without any order). */
  collectionRate: number | null;
  /** Last 12 months of receipts, oldest first; the last one is the current month. */
  months: MonthReceipts[];
  /** Pending orders, the oldest first (5 at most). */
  oldestUnpaid: UnpaidOrderRow[];
  lateUnpaidCount: number;
  /** Payment deadline used for "late" (days). */
  deadlineDays: number;
  bank: {
    unmatchedCount: number;
    unmatchedCents: number;
    /** Newest first (4 at most). */
    unmatched: UnmatchedCreditRow[];
    /** ISO time of the last CODA import, null when none. */
    lastImportAt: string | null;
  };
  campaign: CampaignSummary | null;
  /** False when the club has no valid account: members see no IBAN and no QR. */
  hasBankAccount: boolean;
  /** Status and amount of every order, for the register's pipeline bar. */
  register: Array<Pick<EquipmentOrder, 'status' | 'totalPrice'>>;
}

export interface TreasuryInput {
  orders: ReadonlyArray<EquipmentOrder>;
  transactions: ReadonlyArray<BankTransaction>;
  openCampaign: EquipmentCampaign | null;
  hasBankAccount: boolean;
  /** Days to pay set by the club; 0 = no deadline (a week then counts as late). */
  deadlineDays: number;
  /** Today in Brussels, YYYY-MM-DD. */
  todayIso: string;
  now: Date;
}

export function buildTreasurySummary(input: TreasuryInput): TreasurySummary {
  const { orders, transactions, openCampaign, todayIso, now } = input;
  const year = Number(todayIso.slice(0, 4));
  const lateAfter = input.deadlineDays > 0 ? input.deadlineDays : LATE_AFTER_DAYS;

  const pending = orders.filter((o) => o.status === 'pending');
  const paid = orders.filter(isPaid);
  const sum = (list: ReadonlyArray<EquipmentOrder>): number => list.reduce((acc, o) => acc + toCents(o.totalPrice), 0);

  const paidThisYear = paid.filter((o) => paidDay(o)?.startsWith(String(year)));
  const handOver = orders.filter((o) => o.status === 'paid' || o.status === 'confirmed');

  // This year's ordered amount: pending and paid orders placed this year (cancelled ones never count).
  const orderedThisYear = orders.filter((o) => o.createdAt?.startsWith(String(year)) && (o.status === 'pending' || isPaid(o)));
  const orderedCents = sum(orderedThisYear);
  const collectionRate =
    orderedCents > 0 ? Math.round((sum(orderedThisYear.filter(isPaid)) / orderedCents) * 100) : null;

  const monthKeys = lastMonths(todayIso, 12);
  const byMonth = new Map(monthKeys.map((m) => [m, { month: m, cents: 0, count: 0 }]));
  for (const o of paid) {
    const bucket = byMonth.get(paidDay(o)?.slice(0, 7) ?? '');
    if (!bucket) continue;
    bucket.cents += toCents(o.totalPrice);
    bucket.count += 1;
  }

  const unpaidRows: UnpaidOrderRow[] = pending
    .map((o) => {
      const ageDays = ageInDays(o.createdAt, now);
      return {
        id: o.id,
        memberName: o.memberName || 'Membre inconnu',
        cents: toCents(o.totalPrice),
        ...(o.paymentReference ? { reference: o.paymentReference } : {}),
        ageDays,
        ageLabel: ageDays === null ? null : formatAge(ageDays),
        late: ageDays !== null && ageDays > lateAfter,
      };
    })
    .sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1));

  const unmatched = transactions
    .filter((t) => t.status === 'unmatched')
    .sort((a, b) => b.valueDate.localeCompare(a.valueDate));
  const lastImportAt = transactions.reduce<string | null>(
    (best, t) => (t.importedAt && (!best || t.importedAt > best) ? t.importedAt : best),
    null
  );

  let campaign: CampaignSummary | null = null;
  if (openCampaign) {
    const inCampaign = orders.filter((o) => o.campaignId === openCampaign.id && o.status !== 'cancelled');
    const closes = Date.parse(openCampaign.closesAt);
    const created = Date.parse(openCampaign.createdAt);
    campaign = {
      id: openCampaign.id,
      title: openCampaign.title,
      closesAt: openCampaign.closesAt,
      daysLeft: Number.isNaN(closes) ? 0 : Math.max(0, Math.ceil((closes - now.getTime()) / DAY_MS)),
      spanDays: Number.isNaN(closes) || Number.isNaN(created) ? 0 : Math.max(1, Math.ceil((closes - created) / DAY_MS)),
      orderCount: inCampaign.length,
      cents: sum(inCampaign),
    };
  }

  return {
    year,
    toCollect: { cents: sum(pending), count: pending.length },
    collectedThisYear: { cents: sum(paidThisYear), count: paidThisYear.length },
    toHandOver: { cents: sum(handOver), count: handOver.length },
    collectionRate,
    months: monthKeys.map((m) => byMonth.get(m)!),
    oldestUnpaid: unpaidRows.slice(0, 5),
    lateUnpaidCount: unpaidRows.filter((r) => r.late).length,
    deadlineDays: lateAfter,
    bank: {
      unmatchedCount: unmatched.length,
      unmatchedCents: unmatched.reduce((acc, t) => acc + t.amountCents, 0),
      unmatched: unmatched.slice(0, 4).map((t) => ({
        id: t.id,
        counterpartyName: t.counterpartyName || 'Donneur d’ordre inconnu',
        cents: t.amountCents,
        valueDate: t.valueDate,
        ...(t.reason ? { reason: t.reason } : {}),
      })),
      lastImportAt,
    },
    campaign,
    hasBankAccount: input.hasBankAccount,
    register: orders.map((o) => ({ status: o.status, totalPrice: o.totalPrice })),
  };
}

/** A size of an available item at or under this many units is "low". */
export const LOW_STOCK_UNITS = 1;

export interface StockSummary {
  /** Units in club stock, all sizes. */
  units: number;
  /** Units × price, in cents. */
  valueCents: number;
  /** Items on sale / in the catalogue. */
  availableItems: number;
  itemCount: number;
  /** Sizes of items on sale with LOW_STOCK_UNITS or fewer, the emptiest first (6 at most). */
  lowSizes: { id: string; name: string; size: string; units: number }[];
  lowSizeCount: number;
}

export function buildStockSummary(items: ReadonlyArray<Equipment>): StockSummary {
  let units = 0;
  let valueCents = 0;
  const low: StockSummary['lowSizes'] = [];
  for (const item of items) {
    for (const size of item.sizes ?? []) {
      const n = Math.max(0, Number(item.stock?.[size] ?? 0) || 0);
      units += n;
      valueCents += n * toCents(item.price);
      if (item.isAvailable && n <= LOW_STOCK_UNITS) low.push({ id: item.id, name: item.name, size, units: n });
    }
  }
  low.sort((a, b) => a.units - b.units || a.name.localeCompare(b.name, 'fr'));
  return {
    units,
    valueCents,
    availableItems: items.filter((i) => i.isAvailable).length,
    itemCount: items.length,
    lowSizes: low.slice(0, 6),
    lowSizeCount: low.length,
  };
}

export interface InboxSummary {
  unreadCount: number;
  /** Newest unread first (3 at most). */
  latest: { id: string; fullName: string; subject: string; ageLabel: string | null }[];
}

export function buildInboxSummary(requests: ReadonlyArray<ContactRequest>, now: Date): InboxSummary {
  const unread = requests
    .filter((r) => r.status === 'new')
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return {
    unreadCount: unread.length,
    latest: unread.slice(0, 3).map((r) => {
      const age = ageInDays(r.createdAt, now);
      return { id: r.id, fullName: r.fullName, subject: r.subject, ageLabel: age === null ? null : formatAge(age) };
    }),
  };
}

export interface AffiliationRow {
  id: string;
  name: string;
  /** People on the bulletin, the applicant included. */
  people: number;
  statusLabel: string;
  /** The treasurer's total when confirmed, else the estimate. */
  cents: number;
  ageLabel: string | null;
  late: boolean;
}

export interface AffiliationSummary {
  /** Received, total to confirm. */
  newCount: number;
  /** Paid, members still to create. */
  paidCount: number;
  /** Total confirmed, waiting for the transfer: nothing to do yet, shown as context. */
  awaitingCount: number;
  /** Bulletins to handle (new or paid), oldest first (4 at most). */
  oldest: AffiliationRow[];
}

/**
 * Affiliation bulletins a role with the « affiliations » section must act on. A paid bulletin ages
 * from its payment, as on the admin dashboard (todo-ledger.ts): that is when the members became due.
 */
export function buildAffiliationSummary(requests: ReadonlyArray<AffiliationRequest>, now: Date): AffiliationSummary {
  const since = (r: AffiliationRequest): string => (r.status === 'paid' ? r.paidAt : undefined) ?? r.createdAt;
  const pending = requests
    .filter((r) => r.status === 'new' || r.status === 'paid')
    .sort((a, b) => since(a).localeCompare(since(b)));
  return {
    newCount: pending.filter((r) => r.status === 'new').length,
    paidCount: pending.filter((r) => r.status === 'paid').length,
    awaitingCount: requests.filter((r) => r.status === 'confirmed').length,
    oldest: pending.slice(0, 4).map((r) => {
      const age = ageInDays(since(r), now);
      return {
        id: r.id,
        name: applicantName(r),
        people: 1 + (r.family?.length ?? 0),
        statusLabel: affiliationStatusMeta(r.status).hint,
        cents: requestTotal(r).cents,
        ageLabel: age === null ? null : formatAge(age),
        late: age !== null && age >= LATE_AFTER_DAYS,
      };
    }),
  };
}
