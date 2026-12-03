import React from 'react';
import type { HeroTelemetryCard } from '@/app/types';
import { cn } from '@/app/utils/cn';

const marginLabel =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

/**
 * The four standing-information cards printed in the lower margin of the home cover.
 * Also rendered by the /admin/hero preview so the officer sees the public strip itself.
 */
export default function HeroInfoStrip({
  cards,
  className,
}: {
  cards: HeroTelemetryCard[];
  className?: string;
}): React.ReactElement {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:flex-1 lg:gap-x-0', className)}>
      {cards.map((card, idx) => (
        <div
          key={card.id || idx}
          className={cn(
            'min-w-0',
            idx > 0 && 'lg:border-l lg:border-line lg:pl-5 dark:lg:border-night-line',
            idx < 3 && 'lg:pr-5'
          )}
        >
          <dt className={marginLabel}>{card.label}</dt>
          {/* Wraps: a long value ("GR1, GR2, GR3, GR4, VTT & Gravel") must never hide its tail (#346). */}
          <dd className="text-pretty text-sm font-semibold text-ink dark:text-snow">
            {card.value}
            {card.detail ? (
              <span className="font-normal text-ink-3 dark:text-snow-3"> {card.detail}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
