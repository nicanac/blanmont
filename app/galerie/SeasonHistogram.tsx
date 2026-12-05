import React from 'react';
import { cn } from '../utils/cn';
import { albumsLabel, seasonBars, type YearFilter } from './gallery-filters';

/**
 * The season filter drawn as a histogram: one column per year, oldest on the left, the bar
 * height = the season's albums. Each season is a toggle button (`aria-pressed`) whose name
 * reads the year and its count, so the chart IS the filter. Years with no album are drawn as
 * empty columns (not buttons) to keep the time axis honest. « Toutes » clears the season.
 * Bar heights are SVG attributes (no inline style); inks are tokens with their night pairs.
 */
const BAR_H = 40;

export function SeasonHistogram({
  years,
  yearCounts,
  total,
  selected,
  onSelect,
}: {
  years: number[];
  yearCounts: Map<number, number>;
  total: number;
  selected: YearFilter;
  onSelect: (year: YearFilter) => void;
}): React.ReactElement {
  const bars = seasonBars(years, yearCounts);
  return (
    <div className="flex items-end gap-3">
      <button
        type="button"
        aria-pressed={selected === 'all'}
        onClick={() => onSelect('all')}
        className={cn(
          'flex min-h-[44px] shrink-0 cursor-pointer flex-col items-center justify-end gap-1 self-stretch rounded-sm border px-3 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
          selected === 'all'
            ? 'border-ink bg-ink text-paper dark:border-snow dark:bg-snow dark:text-night'
            : 'border-line bg-paper-2 text-ink-2 hover:text-ink dark:border-night-line dark:bg-night-3 dark:text-snow-2 dark:hover:text-snow'
        )}
      >
        <span>Toutes les saisons</span>
        <span className="tabular-nums" aria-hidden="true">
          {total}
        </span>
        <span className="sr-only">{`, ${albumsLabel(total)}`}</span>
      </button>

      <ul
        aria-label="Albums par saison"
        className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto border-b border-line pb-0 dark:border-night-line"
      >
        {bars.map((bar) => {
          const h = bar.gap ? 0 : Math.max(3, Math.round(bar.share * BAR_H));
          const isSelected = selected === bar.year;
          const column = (
            <>
              <svg viewBox={`0 0 10 ${BAR_H}`} preserveAspectRatio="none" aria-hidden="true" className="block h-10 w-full">
                {h > 0 && (
                  <rect
                    x={1.5}
                    y={BAR_H - h}
                    width={7}
                    height={h}
                    className={cn(
                      'transition-colors',
                      isSelected
                        ? 'fill-brand'
                        : 'fill-ink-3 group-hover:fill-ink dark:fill-snow-3 dark:group-hover:fill-snow'
                    )}
                  />
                )}
              </svg>
              <span
                aria-hidden="true"
                className={cn(
                  'block pt-1 text-center font-narrow text-micro font-bold tabular-nums',
                  isSelected ? 'text-brand dark:text-brand-soft' : bar.gap ? 'text-ink-3/60 dark:text-snow-3/60' : 'text-ink-3 dark:text-snow-3'
                )}
              >
                {`’${String(bar.year).slice(-2)}`}
              </span>
            </>
          );
          return (
            <li key={bar.year} className="min-w-[44px] flex-1">
              {bar.gap ? (
                <div aria-hidden="true" className="opacity-60">
                  {column}
                </div>
              ) : (
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelect(isSelected ? 'all' : bar.year)}
                  title={`Saison ${bar.year} : ${albumsLabel(bar.count)}`}
                  className={cn(
                    'group block min-h-[44px] w-full cursor-pointer rounded-t-xs px-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                    isSelected ? 'bg-brand-tint dark:bg-brand/15' : 'hover:bg-paper-2 dark:hover:bg-night-3'
                  )}
                >
                  {column}
                  <span className="sr-only">{`Saison ${bar.year}, ${albumsLabel(bar.count)}`}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
