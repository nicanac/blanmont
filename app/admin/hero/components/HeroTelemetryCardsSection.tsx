'use client';

import React from 'react';
import {
  CalendarDaysIcon,
  ClockIcon,
  MapPinIcon,
  SparklesIcon,
  TrophyIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import type { HeroIconType, HeroTelemetryCard } from '@/app/types';
import { AUTOMATIC_HERO_CARD_REASONS, isAutomaticHeroCard } from '@/app/lib/heroCards';
import { Select } from '@/app/components/ui/Select';
import { cn } from '@/app/utils/cn';
import AdminSection from '../../components/AdminSection';
import { adminEyebrowClass, adminInsetClass } from '../../components/admin-ui';

const AVAILABLE_ICONS: { type: HeroIconType; label: string; icon: React.ElementType }[] = [
  { type: 'pin', label: 'Lieu / Épingle', icon: MapPinIcon },
  { type: 'calendar', label: 'Calendrier', icon: CalendarDaysIcon },
  { type: 'group', label: 'Peloton / Groupe', icon: UserGroupIcon },
  { type: 'clock', label: 'Horloge', icon: ClockIcon },
  { type: 'trophy', label: 'Trophée', icon: TrophyIcon },
  { type: 'sparkles', label: 'Étoile', icon: SparklesIcon },
];

function renderCardIcon(type: HeroIconType) {
  const iconClass = 'h-4 w-4 text-brand';
  switch (type) {
    case 'pin':
      return <MapPinIcon className={iconClass} />;
    case 'calendar':
      return <CalendarDaysIcon className={iconClass} />;
    case 'group':
      return <UserGroupIcon className={iconClass} />;
    case 'clock':
      return <ClockIcon className={iconClass} />;
    case 'trophy':
      return <TrophyIcon className={iconClass} />;
    case 'sparkles':
      return <SparklesIcon className={iconClass} />;
    default:
      return <MapPinIcon className={iconClass} />;
  }
}

interface HeroTelemetryCardsSectionProps {
  cards: HeroTelemetryCard[];
  previewCards: HeroTelemetryCard[];
  onCardChange: (index: number, field: keyof HeroTelemetryCard, value: string) => void;
}

export default function HeroTelemetryCardsSection({
  cards,
  previewCards,
  onCardChange,
}: HeroTelemetryCardsSectionProps): React.ReactElement {
  return (
    <AdminSection
      id="hero-telemetry-section"
      title="Informations sous l’image"
      description="Lieu et libellés modifiables ; horaires et allures sont calculés automatiquement."
    >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card, index) => (
          <div
            key={card.id || index}
            className={cn(adminInsetClass, 'flex flex-col space-y-4 bg-white p-4 dark:bg-night')}
          >
            <div className="flex items-center justify-between border-b border-line pb-2.5 dark:border-night-line">
              <span className={adminEyebrowClass}>Bloc {index + 1}</span>
              <div className="flex items-center gap-1 text-xs text-ink dark:text-snow">
                {renderCardIcon(card.icon)}
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`stat-card-icon-${index}`}
                className="block text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Icône
              </label>
              <Select
                id={`stat-card-icon-${index}`}
                value={card.icon}
                onChange={(e) => onCardChange(index, 'icon', e.target.value as HeroIconType)}
                className="w-full rounded border border-line bg-white px-2.5 py-1.5 text-xs text-ink focus:border-brand focus:outline-none dark:bg-night-2 dark:text-snow dark:border-night-line"
              >
                {AVAILABLE_ICONS.map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`stat-card-label-${index}`}
                className="block text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Titre / Libellé
              </label>
              <input
                id={`stat-card-label-${index}`}
                type="text"
                value={card.label}
                onChange={(e) => onCardChange(index, 'label', e.target.value)}
                placeholder="ex: Rassemblement, Samedi..."
                className="w-full rounded border border-line bg-white px-2.5 py-1.5 text-xs font-semibold uppercase text-ink focus:border-brand focus:outline-none dark:bg-night-2 dark:text-snow dark:border-night-line"
              />
            </div>

            {isAutomaticHeroCard(card.id) ? (
              <div className="space-y-1">
                <p className="block text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Valeur affichée
                </p>
                <p className="rounded border border-line bg-paper-2 px-2.5 py-1.5 text-xs font-bold text-ink dark:border-night-line dark:bg-night dark:text-snow">
                  {previewCards[index]?.value}
                  {previewCards[index]?.detail ? (
                    <span className="font-normal text-ink-3 dark:text-snow-3">
                      {' '}
                      {previewCards[index]?.detail}
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-ink-3 dark:text-snow-3">
                  Automatique. {AUTOMATIC_HERO_CARD_REASONS[card.id]}
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <label
                    htmlFor={`stat-card-value-${index}`}
                    className="block text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                  >
                    Valeur Principale (Heure ou Lieu)
                  </label>
                  <input
                    id={`stat-card-value-${index}`}
                    type="text"
                    value={card.value}
                    onChange={(e) => onCardChange(index, 'value', e.target.value)}
                    placeholder="ex: Place de Blanmont, 8h30..."
                    className="w-full rounded border border-line bg-white px-2.5 py-1.5 text-xs font-bold text-ink focus:border-brand focus:outline-none dark:bg-night-2 dark:text-snow dark:border-night-line"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`stat-card-detail-${index}`}
                    className="block text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                  >
                    Détail additionnel (optionnel)
                  </label>
                  <input
                    id={`stat-card-detail-${index}`}
                    type="text"
                    value={card.detail || ''}
                    onChange={(e) => onCardChange(index, 'detail', e.target.value)}
                    placeholder="ex: · Route, · Route & VTT..."
                    className="w-full rounded border border-line bg-white px-2.5 py-1.5 text-xs text-ink-3 focus:border-brand focus:outline-none dark:bg-night-2 dark:text-snow-3 dark:border-night-line"
                  />
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </AdminSection>
  );
}
