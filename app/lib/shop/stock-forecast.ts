import { z } from 'zod';
import type {
  Equipment,
  EquipmentCampaign,
  EquipmentOrder,
  EquipmentPurchase,
  StockForecastSettings,
} from '@/app/types/equipment';

/**
 * What to order from Gobik so that no size runs out (docs/maillots.md, « Stock forecast »). Pure and
 * client-safe: the page collects the history on the server, the forecast follows the settings in the browser.
 */

export const StockForecastSettingsSchema = z.object({
  coverMonths: z.number().int().min(1, 'De 1 à 24 mois').max(24, 'De 1 à 24 mois'),
  leadWeeks: z.number().int().min(1, 'De 1 à 30 semaines').max(30, 'De 1 à 30 semaines'),
  serviceLevel: z.union([z.literal(90), z.literal(95), z.literal(99)]),
  minPerModel: z.number().int().min(1, 'De 1 à 100 pièces').max(100, 'De 1 à 100 pièces'),
});

/**
 * Two supplier orders a year. Gobik asks for 5 units per model on a reorder (gobik.com, Custom Works FAQ,
 * December 2026) and publishes no delivery time: 8 weeks is a starting guess, the page shows the measured one.
 */
export const DEFAULT_FORECAST_SETTINGS: StockForecastSettings = {
  coverMonths: 6,
  leadWeeks: 8,
  serviceLevel: 95,
  minPerModel: 5,
};

const DAY_MS = 86_400_000;
const YEAR_DAYS = 365.25;
const WEEKS_PER_YEAR = YEAR_DAYS / 7;

export interface SizeHistory {
  size: string;
  /** Units that entered the club stock: received supplier orders and campaign extras. */
  bought: number;
  /** Units that went to a member. */
  sold: number;
  stock: number;
  /** Units ordered for the stock, not arrived yet. */
  incoming: number;
}

export interface ArticleHistory {
  id: string;
  name: string;
  gobikReference: string;
  price: number;
  /** Hidden articles keep their statistics but are never ordered again. */
  listed: boolean;
  sizes: SizeHistory[];
  /** First known day of the article (YYYY-MM-DD), null without any history. */
  since: string | null;
  /** Time the sales are spread over: at least one year. */
  years: number;
  /** Units ordered from the supplier per calendar year, members' campaign units included. */
  orderedByYear: Record<string, number>;
}

export interface StockHistory {
  articles: ArticleHistory[];
  since: string | null;
  /** Units in stock or sold without a recorded purchase: the past orders are incomplete. */
  unexplained: number;
  /** Mean weeks between order and arrival, null when never measured. */
  measuredLeadWeeks: number | null;
}

interface HistoryInput {
  equipment: Equipment[];
  orders: EquipmentOrder[];
  campaigns: EquipmentCampaign[];
  purchases: EquipmentPurchase[];
  now?: Date;
}

const dayOf = (iso: string): string => iso.slice(0, 10);
const daysBetween = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const key = (equipmentId: string, size: string): string => `${equipmentId}|${size}`;

/** Sums by article and size, and remembers the first day of each article. */
class Tally {
  private readonly units = new Map<string, number>();
  add(equipmentId: string, size: string, quantity: number): void {
    const k = key(equipmentId, size);
    this.units.set(k, (this.units.get(k) ?? 0) + quantity);
  }
  of(equipmentId: string, size: string): number {
    return this.units.get(key(equipmentId, size)) ?? 0;
  }
}

/**
 * Units that went to a member = campaign units + stock orders of the site + units that left the stock before
 * the site sold it. The last ones are never typed: bought − sold on the site − what is left on the shelf.
 */
export function collectStockHistory({
  equipment,
  orders: allOrders,
  campaigns: allCampaigns,
  purchases,
  now = new Date(),
}: HistoryInput): StockHistory {
  const uncounted = new Set(allCampaigns.filter((c) => c.uncounted).map((c) => c.id));
  const campaigns = allCampaigns.filter((c) => !uncounted.has(c.id));
  const orders = allOrders.filter((o) => !o.campaignId || !uncounted.has(o.campaignId));
  const bought = new Tally();
  const incoming = new Tally();
  const fromStock = new Tally();
  const fromCampaign = new Tally();
  const since = new Map<string, string>();
  const byYear = new Map<string, Record<string, number>>();
  const leads: number[] = [];

  const seen = (equipmentId: string, day: string): void => {
    const first = since.get(equipmentId);
    if (!first || day < first) since.set(equipmentId, day);
  };
  const ordered = (equipmentId: string, day: string, quantity: number): void => {
    const years = byYear.get(equipmentId) ?? {};
    const year = day.slice(0, 4);
    years[year] = (years[year] ?? 0) + quantity;
    byYear.set(equipmentId, years);
  };
  const measure = (from: string | undefined, to: string | undefined): void => {
    if (!from || !to) return;
    const days = daysBetween(dayOf(from), dayOf(to));
    if (days > 0) leads.push(days / 7);
  };

  for (const purchase of purchases) {
    const received = purchase.status === 'received';
    if (received) measure(purchase.orderedAt, purchase.receivedAt);
    for (const line of purchase.lines) {
      (received ? bought : incoming).add(line.equipmentId, line.size, line.quantity);
      ordered(line.equipmentId, purchase.orderedAt, line.quantity);
      if (received) seen(line.equipmentId, purchase.receivedAt ?? purchase.orderedAt);
    }
  }

  const supplierDay = new Map<string, string>();
  for (const campaign of campaigns) {
    const received = campaign.status === 'received';
    if (campaign.supplierOrderedAt) supplierDay.set(campaign.id, dayOf(campaign.supplierOrderedAt));
    if (received) measure(campaign.supplierOrderedAt, campaign.receivedAt);
    for (const [equipmentId, sizes] of Object.entries(campaign.extraStock ?? {})) {
      for (const [size, quantity] of Object.entries(sizes)) {
        if (quantity <= 0) continue;
        (received ? bought : incoming).add(equipmentId, size, quantity);
        if (campaign.supplierOrderedAt) ordered(equipmentId, dayOf(campaign.supplierOrderedAt), quantity);
        if (received) seen(equipmentId, dayOf(campaign.receivedAt ?? campaign.createdAt));
      }
    }
  }

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const campaign = order.source === 'campaign';
    // An unpaid campaign order is not sent to the supplier (same rule as the size matrix).
    if (campaign && order.status === 'pending') continue;
    const day = campaign && order.campaignId ? supplierDay.get(order.campaignId) : undefined;
    for (const item of order.items) {
      // Orders from before the shop had sources were served from the shelf.
      (campaign ? fromCampaign : fromStock).add(item.equipmentId, item.size, item.quantity);
      seen(item.equipmentId, dayOf(order.createdAt));
      if (day) ordered(item.equipmentId, day, item.quantity);
    }
  }

  const today = now.toISOString().slice(0, 10);
  let unexplained = 0;
  const articles = equipment.map((item): ArticleHistory => {
    const first = since.get(item.id) ?? null;
    return {
      id: item.id,
      name: item.name,
      gobikReference: item.gobikReference ?? item.name,
      price: item.price,
      listed: item.isAvailable,
      since: first,
      // Under a year, a season would be read as a whole year: the sales count for one.
      years: first ? Math.max(1, daysBetween(first, today) / YEAR_DAYS) : 1,
      orderedByYear: byYear.get(item.id) ?? {},
      sizes: item.sizes.map((size) => {
        const stock = Math.max(0, item.stock?.[size] ?? 0);
        const inStock = bought.of(item.id, size);
        const soldHere = fromStock.of(item.id, size);
        const left = inStock - soldHere - stock;
        unexplained += Math.max(0, -left);
        return {
          size,
          bought: inStock,
          sold: Math.max(0, left) + soldHere + fromCampaign.of(item.id, size),
          stock,
          incoming: incoming.of(item.id, size),
        };
      }),
    };
  });

  const days = [...since].filter(([id]) => equipment.some((e) => e.id === id)).map(([, day]) => day);
  return {
    articles,
    since: days.sort()[0] ?? null,
    unexplained,
    measuredLeadWeeks: leads.length > 0 ? leads.reduce((sum, w) => sum + w, 0) / leads.length : null,
  };
}

const Z: Record<StockForecastSettings['serviceLevel'], number> = { 90: 1.2816, 95: 1.6449, 99: 2.3263 };

/**
 * Smallest number of units that covers the demand in `level` % of cases, when `mean` units are expected.
 * Sales of one size are few and scattered, which the Poisson law describes.
 */
export function unitsToCover(mean: number, level: StockForecastSettings['serviceLevel']): number {
  if (mean <= 0) return 0;
  // e^-mean leaves the range of a number far beyond any club order: the normal law takes over.
  if (mean > 500) return Math.ceil(mean + Z[level] * Math.sqrt(mean));
  let term = Math.exp(-mean);
  let sum = term;
  let units = 0;
  while (sum < level / 100) {
    units += 1;
    term *= mean / units;
    sum += term;
  }
  return units;
}

/**
 * out: none left, nothing on its way · now: may run out before a new order arrives · next: add it to the next
 * order · incoming: none left, but enough on its way · ok: enough · idle: never sold.
 */
export type StockState = 'out' | 'now' | 'next' | 'incoming' | 'ok' | 'idle';

/** Most urgent first. */
const URGENCY: StockState[] = ['out', 'now', 'next', 'incoming', 'ok', 'idle'];

export interface SizeForecast extends SizeHistory {
  perYear: number;
  /** Units to hold, on the shelf and on their way, right after an order. */
  target: number;
  toOrder: number;
  state: StockState;
}

export interface ArticleForecast extends Omit<ArticleHistory, 'sizes'> {
  sizes: SizeForecast[];
  bought: number;
  sold: number;
  stock: number;
  incoming: number;
  perYear: number;
  toOrder: number;
  state: StockState;
  /** Months the stock and the incoming units last at the current pace; null when never sold. */
  monthsLeft: number | null;
  /** Latest day to place the next order (YYYY-MM-DD); null when never sold. */
  orderBy: string | null;
}

const total = <T>(rows: T[], of: (row: T) => number): number => rows.reduce((sum, row) => sum + of(row), 0);

export function forecastStock(
  history: StockHistory,
  settings: StockForecastSettings,
  now: Date = new Date()
): ArticleForecast[] {
  const lead = settings.leadWeeks / WEEKS_PER_YEAR;
  const horizon = settings.coverMonths / 12 + lead;

  return history.articles.map((article): ArticleForecast => {
    let orderInDays: number | null = null;
    const sizes = article.sizes.map((s): SizeForecast => {
      const perYear = s.sold / article.years;
      const held = s.stock + s.incoming;
      const target = article.listed ? unitsToCover(perYear * horizon, settings.serviceLevel) : 0;
      const reorderAt = unitsToCover(perYear * lead, settings.serviceLevel);
      const toOrder = Math.max(0, target - held);
      // A size is ordered again when it falls to `reorderAt`, provided the target leaves something to order.
      const trigger = Math.min(reorderAt, target - 1);
      if (target > 0) {
        const days = Math.max(0, ((held - trigger) / perYear) * YEAR_DAYS);
        orderInDays = orderInDays === null ? days : Math.min(orderInDays, days);
      }
      let state: StockState = 'ok';
      if (perYear === 0) state = 'idle';
      else if (toOrder === 0) state = s.stock === 0 && s.incoming > 0 ? 'incoming' : 'ok';
      else if (held === 0) state = 'out';
      else if (held <= trigger) state = 'now';
      else state = 'next';
      return { ...s, perYear, target, toOrder, state };
    });
    const perYear = total(sizes, (s) => s.perYear);
    const stock = total(sizes, (s) => s.stock);
    const incoming = total(sizes, (s) => s.incoming);
    return {
      ...article,
      sizes,
      bought: total(sizes, (s) => s.bought),
      sold: total(sizes, (s) => s.sold),
      stock,
      incoming,
      perYear,
      toOrder: total(sizes, (s) => s.toOrder),
      state: URGENCY.find((state) => sizes.some((s) => s.state === state)) ?? 'idle',
      monthsLeft: perYear > 0 ? ((stock + incoming) / perYear) * 12 : null,
      orderBy:
        orderInDays === null ? null : new Date(now.getTime() + orderInDays * DAY_MS).toISOString().slice(0, 10),
    };
  });
}
