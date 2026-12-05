import type { Equipment } from '@/app/types/equipment';
import { MAX_LINE_QUANTITY, quantityInCart, type CartLine, type PricedLine } from './cart';

/** The open group order, reduced to what the shop needs. */
export interface ShopCampaign {
  id: string;
  title: string;
  /** When the group order opened (ISO): the start of its countdown strip. */
  opensAt?: string;
  closesAt: string;
  equipmentIds: string[];
}

export type OrderMode = 'stock' | 'campaign';

export function stockOf(product: Equipment, size: string): number {
  return Math.max(0, product.stock?.[size] ?? 0);
}

export function inCampaign(product: Equipment, campaign: ShopCampaign | null): boolean {
  return Boolean(campaign && product.isAvailable && campaign.equipmentIds.includes(product.id));
}

export type SizeAvailability =
  /** Enough units in club stock. */
  | { state: 'stock'; stock: number }
  /** No stock left, but the open group order covers the article. */
  | { state: 'campaign'; stock: number }
  | { state: 'out'; stock: number };

/**
 * Whether `wanted` more units of a size can be ordered, given what the cart already holds.
 * Stock wins over the group order: units on the shelf are handed out at once.
 */
export function sizeAvailability(
  product: Equipment,
  size: string,
  campaign: ShopCampaign | null,
  cart: CartLine[],
  wanted = 1
): SizeAvailability {
  const stock = stockOf(product, size);
  if (!product.isAvailable) return { state: 'out', stock };
  if (stock >= wanted + quantityInCart(cart, product.id, size)) return { state: 'stock', stock };
  if (inCampaign(product, campaign)) return { state: 'campaign', stock };
  return { state: 'out', stock };
}

/** How many units of this size may still be added to the cart. */
export function maxAddable(
  product: Equipment,
  size: string,
  campaign: ShopCampaign | null,
  cart: CartLine[]
): number {
  if (!product.isAvailable) return 0;
  const room = MAX_LINE_QUANTITY - quantityInCart(cart, product.id, size);
  if (inCampaign(product, campaign)) return Math.max(0, room);
  return Math.max(0, Math.min(room, stockOf(product, size) - quantityInCart(cart, product.id, size)));
}

/** True when at least one size can be ordered today (stock or group order). */
export function isOrderable(product: Equipment, campaign: ShopCampaign | null): boolean {
  if (!product.isAvailable) return false;
  return inCampaign(product, campaign) || product.sizes.some((size) => stockOf(product, size) > 0);
}

/** One order has one source: the group order applies only when it covers every line. */
export function campaignCoversCart(lines: PricedLine[], campaign: ShopCampaign | null): boolean {
  return Boolean(campaign) && lines.length > 0 && lines.every((line) => inCampaign(line.product, campaign));
}

/** Lines the club cannot serve from stock (stock mode only). */
export function linesOverStock(lines: PricedLine[]): PricedLine[] {
  return lines.filter((line) => !line.product.isAvailable || stockOf(line.product, line.size) < line.quantity);
}
