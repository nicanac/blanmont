import { describe, it, expect } from 'vitest';
import {
  addToCart,
  cartPieces,
  cartTotal,
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
  parseCart,
  priceCart,
  quantityInCart,
  removeFromCart,
  setLineQuantity,
  type CartLine,
} from '@/app/lib/shop/cart';
import {
  campaignCoversCart,
  inCampaign,
  isOrderable,
  linesOverStock,
  maxAddable,
  sizeAvailability,
  type ShopCampaign,
} from '@/app/lib/shop/availability';
import type { Equipment } from '@/app/types/equipment';

const jersey: Equipment = {
  id: 'j1',
  name: 'Maillot',
  category: 'Maillot',
  description: 'd',
  price: 79.5,
  sizes: ['S', 'M', 'L'],
  stock: { S: 0, M: 2, L: 5 },
  imageUrl: '',
  isAvailable: true,
};
const bibs: Equipment = { ...jersey, id: 'b1', name: 'Cuissard', price: 24.9, stock: { S: 0, M: 0, L: 0 } };
const campaign: ShopCampaign = { id: 'c1', title: 'Hiver', closesAt: '2026-12-12T19:00:00.000Z', equipmentIds: ['b1'] };

describe('cart', () => {
  it('merges the same product and size, keeps other sizes apart', () => {
    let cart: CartLine[] = [];
    cart = addToCart(cart, { productId: 'j1', size: 'M', quantity: 1 });
    cart = addToCart(cart, { productId: 'j1', size: 'M', quantity: 2 });
    cart = addToCart(cart, { productId: 'j1', size: 'L', quantity: 1 });
    expect(cart).toEqual([
      { productId: 'j1', size: 'M', quantity: 3 },
      { productId: 'j1', size: 'L', quantity: 1 },
    ]);
    expect(quantityInCart(cart, 'j1', 'M')).toBe(3);
    expect(cartPieces(cart)).toBe(4);
  });

  it('caps a line at the server limit and the cart at 20 lines', () => {
    const big = addToCart([{ productId: 'j1', size: 'M', quantity: 19 }], { productId: 'j1', size: 'M', quantity: 5 });
    expect(big[0].quantity).toBe(MAX_LINE_QUANTITY);

    let cart: CartLine[] = [];
    for (let i = 0; i < MAX_CART_LINES + 3; i += 1) cart = addToCart(cart, { productId: `p${i}`, size: 'M', quantity: 1 });
    expect(cart).toHaveLength(MAX_CART_LINES);
  });

  it('sets a quantity within bounds and removes a line', () => {
    const cart: CartLine[] = [
      { productId: 'j1', size: 'M', quantity: 2 },
      { productId: 'b1', size: 'S', quantity: 1 },
    ];
    expect(setLineQuantity(cart, 'j1', 'M', 0)[0].quantity).toBe(1);
    expect(setLineQuantity(cart, 'j1', 'M', 99)[0].quantity).toBe(MAX_LINE_QUANTITY);
    expect(removeFromCart(cart, 'j1', 'M')).toEqual([{ productId: 'b1', size: 'S', quantity: 1 }]);
  });

  it('prices in cents (no float drift) and drops lines whose product left the catalogue', () => {
    const lines = priceCart(
      [
        { productId: 'j1', size: 'M', quantity: 3 },
        { productId: 'b1', size: 'L', quantity: 1 },
        { productId: 'gone', size: 'M', quantity: 1 },
        { productId: 'j1', size: 'XXL', quantity: 1 }, // size no longer sold
      ],
      [jersey, bibs]
    );
    expect(lines).toHaveLength(2);
    expect(cartTotal(lines)).toBe(263.4); // 3 × 79.50 + 24.90
  });

  it('parses a stored cart defensively', () => {
    expect(parseCart(null)).toEqual([]);
    expect(parseCart('not json')).toEqual([]);
    expect(parseCart('{"a":1}')).toEqual([]);
    expect(
      parseCart(
        JSON.stringify([
          { productId: 'j1', size: 'M', quantity: 2 },
          { productId: '', size: 'M', quantity: 1 },
          { productId: 'j1', size: 'L', quantity: 0 },
          { productId: 'j1', size: 'L', quantity: '3' },
          null,
          { productId: 'b1', size: 'S', quantity: 400 },
        ])
      )
    ).toEqual([
      { productId: 'j1', size: 'M', quantity: 2 },
      { productId: 'b1', size: 'S', quantity: MAX_LINE_QUANTITY },
    ]);
  });
});

describe('availability', () => {
  it('stock wins, then the group order, otherwise out', () => {
    expect(sizeAvailability(jersey, 'L', null, [])).toEqual({ state: 'stock', stock: 5 });
    expect(sizeAvailability(jersey, 'S', null, [])).toEqual({ state: 'out', stock: 0 });
    expect(sizeAvailability(bibs, 'M', campaign, [])).toEqual({ state: 'campaign', stock: 0 });
  });

  it('counts what the cart already holds against the stock', () => {
    const cart: CartLine[] = [{ productId: 'j1', size: 'M', quantity: 2 }];
    expect(sizeAvailability(jersey, 'M', null, cart).state).toBe('out'); // 2 in cart, 2 in stock
    expect(maxAddable(jersey, 'M', null, cart)).toBe(0);
    expect(maxAddable(jersey, 'L', null, [{ productId: 'j1', size: 'L', quantity: 3 }])).toBe(2);
  });

  it('a group order covers any size and ignores unavailable articles', () => {
    expect(maxAddable(bibs, 'S', campaign, [])).toBe(MAX_LINE_QUANTITY);
    expect(inCampaign({ ...bibs, isAvailable: false }, campaign)).toBe(false);
    expect(isOrderable({ ...bibs, isAvailable: false }, campaign)).toBe(false);
    expect(isOrderable(bibs, null)).toBe(false);
    expect(isOrderable(jersey, null)).toBe(true);
  });

  it('the group order applies only when it covers every line', () => {
    const lines = priceCart(
      [
        { productId: 'b1', size: 'M', quantity: 1 },
        { productId: 'j1', size: 'M', quantity: 1 },
      ],
      [jersey, bibs]
    );
    expect(campaignCoversCart(lines, campaign)).toBe(false);
    expect(campaignCoversCart(lines.slice(0, 1), campaign)).toBe(true);
    expect(campaignCoversCart([], campaign)).toBe(false);
    expect(linesOverStock(lines).map((l) => l.productId)).toEqual(['b1']);
  });
});
