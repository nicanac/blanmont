import React from 'react';
import type { CalendarDaysIcon } from '@heroicons/react/24/outline';
import { cn } from '../utils/cn';
import { CATEGORIES, type YearFilter } from './gallery-filters';

/** Filter chip (season / theme). `selected` picks the ink or the route-red fill. */
const chipBase =
  'min-h-[44px] inline-flex items-center justify-center gap-2 rounded-sm px-3.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const chipIdle =
  'bg-paper-2 text-ink-2 hover:text-ink hover:bg-line border border-line dark:bg-night-3 dark:text-snow-2 dark:hover:text-white dark:border-night-line';
const chipInk = 'bg-ink text-white dark:bg-white dark:text-ink shadow-2xs';
const chipRed = 'bg-brand text-white shadow-2xs';
const countBase = 'px-1.5 py-0.5 rounded-xs font-narrow text-micro font-bold tabular-nums';
const countIdle = 'bg-line/70 dark:bg-night-line text-ink-3 dark:text-snow-3';
const countInk = 'bg-white/20 text-white dark:bg-black/20 dark:text-ink';
const countRed = 'bg-black/25 text-white';

/**
 * `row` = one scrolling line (desktop toolbar),
 * `wrap` = chips wrap onto several lines (phone drawer: everything visible, nothing to swipe).
 */
export type ChipLayout = 'row' | 'wrap';

function chipList(layout: ChipLayout): string {
  return layout === 'row' ? 'flex items-center gap-2 overflow-x-auto pb-1' : 'flex flex-wrap items-center gap-2';
}

export function SeasonChips({
  layout,
  years,
  yearCounts,
  total,
  selected,
  onSelect,
}: {
  layout: ChipLayout;
  years: number[];
  yearCounts: Map<number, number>;
  total: number;
  selected: YearFilter;
  onSelect: (year: YearFilter) => void;
}): React.ReactElement {
  return (
    <div className={chipList(layout)}>
      <button
        type="button"
        aria-pressed={selected === 'all'}
        onClick={() => onSelect('all')}
        className={cn(chipBase, selected === 'all' ? chipInk : chipIdle)}
      >
        <span>Toutes les saisons</span>
        <span className={cn(countBase, selected === 'all' ? countInk : countIdle)}>{total}</span>
      </button>
      {years.map((yr) => {
        const isSelected = selected === yr;
        return (
          <button
            key={yr}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(yr)}
            className={cn(chipBase, isSelected ? chipRed : chipIdle)}
          >
            <span className="tabular-nums">{yr}</span>
            <span className={cn(countBase, isSelected ? countRed : countIdle)}>{yearCounts.get(yr) ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeChips({
  layout,
  categoryCounts,
  selected,
  onSelect,
}: {
  layout: ChipLayout;
  categoryCounts: Record<string, number>;
  selected: string;
  onSelect: (category: string) => void;
}): React.ReactElement {
  return (
    <div className={chipList(layout)}>
      {CATEGORIES.map((cat) => {
        const isSelected = selected === cat;
        return (
          <button
            key={cat}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(cat)}
            className={cn(chipBase, isSelected ? chipInk : chipIdle)}
          >
            <span>{cat === 'all' ? 'Tous les thèmes' : cat}</span>
            <span className={cn(countBase, isSelected ? countInk : countIdle)}>{categoryCounts[cat] || 0}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FacetHeading({ icon: Icon, label }: { icon: typeof CalendarDaysIcon; label: string }): React.ReactElement {
  return (
    <div className="flex items-center gap-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
      <Icon className="size-4 text-brand-vif" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
