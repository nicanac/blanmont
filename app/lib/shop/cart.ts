import type { Equipment } from '@/app/types/equipment';

/** One line of the member's order form: a product in one size. */
export interface CartLine {
  productId: string;
  size: string;
  quantity: number;
}

/** Server limit per line (app/checkout/actions.ts). */
export const MAX_LINE_QUANTITY = 20;
/** Server limit of lines per order (app/checkout/actions.ts). */
export const MAX_CART_LINES = 20;

const sameLine = (line: CartLine, productId: string, size: string): boolean =>
  line.productId === productId && line.size === size;

function clampQuantity(quantity: number): number {
  return Math.min(MAX_LINE_QUANTITY, Math.max(1, Math.trunc(quantity)));
}

/** Adds `quantity` to the matching line (same product and size) or appends a new one. */
export function addToCart(cart: CartLine[], line: CartLine): CartLine[] {
  const existing = cart.find((l) => sameLine(l, line.productId, line.size));
  if (existing) {
    return cart.map((l) => (l === existing ? { ...l, quantity: clampQuantity(l.quantity + line.quantity) } : l));
  }
  if (cart.length >= MAX_CART_LINES) return cart;
  return [...cart, { ...line, quantity: clampQuantity(line.quantity) }];
}

export function setLineQuantity(cart: CartLine[], productId: string, size: string, quantity: number): CartLine[] {
  return cart.map((l) => (sameLine(l, productId, size) ? { ...l, quantity: clampQuantity(quantity) } : l));
}

export function removeFromCart(cart: CartLine[], productId: string, size: string): CartLine[] {
  return cart.filter((l) => !sameLine(l, productId, size));
}

/** Units of one product and size already in the cart. */
export function quantityInCart(cart: CartLine[], productId: string, size: string): number {
  return cart.find((l) => sameLine(l, productId, size))?.quantity ?? 0;
}

export interface PricedLine extends CartLine {
  product: Equipment;
}

/** Cart lines whose product still exists in the catalogue (a product removed by an admin drops out). */
export function priceCart(cart: CartLine[], equipment: Equipment[]): PricedLine[] {
  const byId = new Map(equipment.map((item) => [item.id, item]));
  return cart.flatMap((line) => {
    const product = byId.get(line.productId);
    return product && product.sizes.includes(line.size) ? [{ ...line, product }] : [];
  });
}

/** Cents first so 3 × 79.50 + 1 × 24.90 does not drift. */
export function lineTotalCents(line: PricedLine): number {
  return Math.round(line.product.price * 100) * line.quantity;
}

export function cartTotal(lines: PricedLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotalCents(line), 0) / 100;
}

export function cartPieces(cart: CartLine[]): number {
  return cart.reduce((sum, line) => sum + line.quantity, 0);
}

/** Reads a stored cart defensively: anything that is not a valid line is dropped. */
export function parseCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    let cart: CartLine[] = [];
    for (const entry of data) {
      if (!entry || typeof entry !== 'object') continue;
      const { productId, size, quantity } = entry as Record<string, unknown>;
      if (typeof productId !== 'string' || typeof size !== 'string' || typeof quantity !== 'number') continue;
      if (!productId || !size || !Number.isFinite(quantity) || quantity < 1) continue;
      cart = addToCart(cart, { productId, size, quantity });
    }
    return cart;
  } catch {
    return [];
  }
}
