import { describe, it, expect } from 'vitest';
import { DEFAULT_HERO_SETTINGS } from '@/app/constants/hero';
import { isAutomaticHeroCard, resolveHeroCards } from '@/app/lib/heroCards';
import { weekendSchedule } from '@/app/lib/weekendSchedule';

describe('resolveHeroCards (#292)', () => {
  const schedule = weekendSchedule(new Date('2026-01-15T12:00:00Z'));

  it('keeps the stored rally point and replaces cards 2 to 4 with computed text', () => {
    const stored = DEFAULT_HERO_SETTINGS.cards.map((c) => ({ ...c, value: `typed ${c.id}`, detail: 'typed' }));
    const cards = resolveHeroCards(stored, schedule, 'GR1, GR2 & VTT');
    expect(cards[0]).toMatchObject({ id: 'card-1', value: 'typed card-1', detail: 'typed' });
    expect(cards[1]).toMatchObject({ id: 'card-2', value: '13h00' });
    expect(cards[2]).toMatchObject({ id: 'card-3', value: '9h00' });
    expect(cards[3]).toMatchObject({ id: 'card-4', value: 'GR1, GR2 & VTT' });
  });

  it('keeps the stored icon and label of automatic cards', () => {
    const cards = resolveHeroCards(DEFAULT_HERO_SETTINGS.cards, schedule, 'GR1');
    expect(cards[1].label).toBe('Samedi');
    expect(cards[1].icon).toBe('calendar');
  });

  it('flags exactly the computed cards as automatic', () => {
    expect(['card-1', 'card-2', 'card-3', 'card-4'].map(isAutomaticHeroCard)).toEqual([false, true, true, true]);
    expect(isAutomaticHeroCard(undefined)).toBe(false);
  });
});
