import type { Equipment } from '@/app/types/equipment';
import { inCampaign, stockOf, type ShopCampaign } from './availability';

/**
 * The fixed size run printed on every catalogue card (XS → 3XL), so cards line up and a
 * member sees at once which sizes exist, which are on the shelf and which are not.
 */
export const STANDARD_RUN = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] as const;

const ALIASES: Record<string, string> = { '2XL': 'XXL', XXXL: '3XL' };

/** stock = on the shelf · order = no stock but in the open group order · out = made, unavailable · none = not made. */
export type SizeCellState = 'stock' | 'order' | 'out' | 'none';

export interface SizeCell {
  size: string;
  state: SizeCellState;
  stock: number;
}

/**
 * One cell per size of the fixed run (plus any size outside it, such as S/M or Unique, after
 * it). An article made only in sizes outside the run gets its own sizes alone, no empty run.
 */
export function sizeRun(product: Equipment, campaign: ShopCampaign | null): SizeCell[] {
  const offered = new Map(product.sizes.map((size) => [ALIASES[size.toUpperCase()] ?? size, size]));
  const standard: readonly string[] = STANDARD_RUN;
  const extras = [...offered.keys()].filter((size) => !standard.includes(size));
  const anyStandard = [...offered.keys()].some((size) => standard.includes(size));
  const run = anyStandard ? [...standard, ...extras] : extras;
  const viaCampaign = inCampaign(product, campaign);
  return run.map((size) => {
    const original = offered.get(size);
    if (original === undefined) return { size, state: 'none', stock: 0 };
    const stock = product.isAvailable ? stockOf(product, original) : 0;
    if (stock > 0) return { size, state: 'stock', stock };
    return { size, state: viaCampaign ? 'order' : 'out', stock: 0 };
  });
}

/** Screen-reader reading of one cell. */
export function sizeCellText(cell: SizeCell): string {
  switch (cell.state) {
    case 'stock':
      return `${cell.size} : ${cell.stock} en stock`;
    case 'order':
      return `${cell.size} : à commander dans la commande groupée`;
    case 'out':
      return `${cell.size} : épuisé`;
    default:
      return `${cell.size} : pas fabriqué dans ce modèle`;
  }
}

/** Where an open group order stands: days elapsed since it opened, days left before it closes. */
export interface CampaignCountdown {
  totalDays: number;
  elapsedDays: number;
  daysLeft: number;
  closed: boolean;
}

const DAY = 86_400_000;

export function campaignCountdown(opensAt: string | undefined, closesAt: string, now: number): CampaignCountdown {
  const close = Date.parse(closesAt);
  const open = opensAt ? Date.parse(opensAt) : NaN;
  const daysLeft = Math.max(0, Math.ceil((close - now) / DAY));
  // Without an opening date the strip counts the last 30 days (or the time already left, if longer).
  const totalDays = Number.isFinite(open) && open < close ? Math.max(1, Math.ceil((close - open) / DAY)) : Math.max(30, daysLeft);
  return {
    totalDays,
    elapsedDays: Math.min(totalDays, Math.max(0, totalDays - daysLeft)),
    daysLeft,
    closed: now > close,
  };
}

export function countdownLabel(c: CampaignCountdown): string {
  if (c.closed) return 'Commande clôturée';
  if (c.daysLeft <= 1) return 'Dernier jour pour commander';
  return `Encore ${c.daysLeft} jours pour commander`;
}
