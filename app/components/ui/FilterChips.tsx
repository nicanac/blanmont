'use client';

import React from 'react';
import { cn } from '@/app/utils/cn';

export interface FilterChipOption<T extends string = string> {
  value: T;
  label: string;
  /** How many items the filter holds: printed after the label in tabular figures; a dash means "not loaded yet". */
  count?: number | string;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface FilterChipsProps<T extends string = string> {
  options: readonly FilterChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group (« Filtrer par statut »). */
  label: string;
  /** `md` (default): 44px below 640px. `sm`: 36px on every screen, for a dense working row. */
  size?: 'md' | 'sm';
  className?: string;
}

/**
 * The one filter row of the site and the back-office: a row of pill chips (the pill radius is
 * allowed for filters), the selected chip filled with ink, never route red, with the count in one
 * style. 44px tall below 640px. Replaces the per-page tabs, segments and pills.
 */
export default function FilterChips<T extends string = string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  className,
}: FilterChipsProps<T>): React.ReactElement {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap items-center gap-1.5 sm:gap-2', className)}>
      {options.map((option) => {
        const selected = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              size === 'sm' ? 'min-h-9 px-2.5 py-0.5 sm:px-3' : 'min-h-11 px-3.5 py-1 sm:min-h-8',
              selected
                ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                : 'border-line bg-white text-ink-2 hover:border-ink hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3 dark:hover:text-snow'
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
            <span>{option.label}</span>
            {option.count !== undefined && (
              <>
                {/* A real space keeps the accessible name « Pointés 2 » (the flex gap is invisible to readers). */}
                {' '}
                <span className="font-semibold tabular-nums opacity-70">{option.count}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
