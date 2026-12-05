import { describe, it, expect } from 'vitest';
import { campaignCountdown, countdownLabel, sizeRun } from '@/app/lib/shop/size-run';
import type { Equipment } from '@/app/types/equipment';

const item = (over: Partial<Equipment>): Equipment =>
  ({ id: 'a', name: 'Maillot', description: '', imageUrl: '', category: 'Maillot', price: 50, isAvailable: true, sizes: ['S', 'M'], stock: {}, ...over }) as Equipment;
const campaign = { id: 'c', title: 'Hiver', closesAt: '2026-12-20T19:00:00.000Z', equipmentIds: ['a'] };

describe('sizeRun', () => {
  it('prints the fixed XS → 3XL run, marking stock, out and not made', () => {
    const cells = sizeRun(item({ sizes: ['S', 'M', '2XL'], stock: { S: 2, M: 0, '2XL': 1 } }), null);
    expect(cells.map((c) => c.size)).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']);
    expect(cells.map((c) => c.state)).toEqual(['none', 'stock', 'out', 'none', 'none', 'stock', 'none']);
    expect(cells[1].stock).toBe(2);
  });

  it('turns empty sizes into group-order sizes while the article is in the open order', () => {
    const cells = sizeRun(item({ stock: { S: 0, M: 3 } }), campaign);
    expect(cells.find((c) => c.size === 'S')?.state).toBe('order');
    expect(cells.find((c) => c.size === 'M')?.state).toBe('stock');
  });

  it('keeps sizes outside the run after it, and alone when none is standard', () => {
    expect(sizeRun(item({ sizes: ['M', 'S/M'] }), null).map((c) => c.size).slice(-1)).toEqual(['S/M']);
    expect(sizeRun(item({ sizes: ['Unique'], stock: { Unique: 4 } }), null)).toEqual([{ size: 'Unique', state: 'stock', stock: 4 }]);
  });

  it('shows nothing on the shelf for an unavailable article', () => {
    expect(sizeRun(item({ isAvailable: false, stock: { S: 5 } }), campaign).find((c) => c.size === 'S')?.state).toBe('out');
  });
});

describe('campaignCountdown', () => {
  const day = 86_400_000;
  const close = Date.parse('2026-12-20T19:00:00.000Z');
  it('counts the days left between opening and closing', () => {
    const c = campaignCountdown(new Date(close - 20 * day).toISOString(), campaign.closesAt, close - 5 * day + 1000);
    expect(c).toEqual({ totalDays: 20, elapsedDays: 15, daysLeft: 5, closed: false });
    expect(countdownLabel(c)).toBe('Encore 5 jours pour commander');
  });

  it('says last day and closed', () => {
    expect(countdownLabel(campaignCountdown(undefined, campaign.closesAt, close - 3600_000))).toBe('Dernier jour pour commander');
    const closed = campaignCountdown(undefined, campaign.closesAt, close + 1);
    expect(closed.closed).toBe(true);
    expect(countdownLabel(closed)).toBe('Commande clôturée');
  });
});
