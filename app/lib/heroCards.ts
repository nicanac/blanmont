import type { HeroSettings, HeroTelemetryCard } from '@/app/types';
import type { WeekendSchedule } from '@/app/lib/weekendSchedule';

/**
 * Hero cards whose text is computed, not stored: the stored value and detail of these
 * three never reach the public home page (#292).
 */
export const AUTOMATIC_HERO_CARD_IDS: readonly string[] = ['card-2', 'card-3', 'card-4'];

/** Why a card is automatic, in French, for the admin editor. */
export const AUTOMATIC_HERO_CARD_REASONS: Record<string, string> = {
  'card-2': 'Horaire du samedi calculé selon la saison : 13h00 l’hiver, l’horaire du calendrier l’été.',
  'card-3': 'Horaire du dimanche calculé selon la saison.',
  'card-4': 'Noms des groupes réglés dans Groupes d’allure.',
};

export function isAutomaticHeroCard(id: string | undefined): boolean {
  return id !== undefined && AUTOMATIC_HERO_CARD_IDS.includes(id);
}

/**
 * The cards as the home cover prints them: stored icon and label, computed value and
 * detail for the automatic ones. Shared by the home page and the admin preview so both
 * show the same strip.
 */
export function resolveHeroCards(
  cards: HeroSettings['cards'],
  schedule: WeekendSchedule,
  groupNames: string
): HeroTelemetryCard[] {
  const computed: Record<string, Partial<HeroTelemetryCard>> = {
    'card-2': schedule.saturday,
    'card-3': schedule.sunday,
    'card-4': { value: groupNames },
  };
  return cards.map((card) => ({ ...card, ...computed[card.id] }));
}
