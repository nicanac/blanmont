import React from 'react';
import { INK_BG_CLASS, monthIntensityClass, type ChartInk } from '@/app/lib/inks';
import { cn } from '@/app/utils/cn';

/**
 * Rows × columns of counts as a heat grid (poll slot × group, member × ride, hour × day).
 * It is a real table: row and column headers are `th`, each cell reads its count in words
 * for screen readers, and the count is printed in the cell, so the shade (four graded
 * intensities of one spot ink) only reinforces it. Server-safe, part of the kit.
 */
export interface HeatAxis {
  key: string;
  label: React.ReactNode;
  /** Plain-text label for cell readings when `label` is not a string. */
  text?: string;
}

export function HeatGrid({
  rows,
  cols,
  value,
  caption,
  cellLabel,
  ink = 'vert',
  showValues = true,
  className,
}: {
  rows: ReadonlyArray<HeatAxis>;
  cols: ReadonlyArray<HeatAxis>;
  value: (rowKey: string, colKey: string) => number;
  /** Table caption (visually hidden): what the grid shows. */
  caption: string;
  /** Screen-reader reading of one cell; defaults to "row, col : n". */
  cellLabel?: (row: HeatAxis, col: HeatAxis, n: number) => string;
  ink?: ChartInk;
  showValues?: boolean;
  className?: string;
}): React.ReactElement {
  const values = rows.map((r) => cols.map((c) => value(r.key, c.key)));
  const max = Math.max(1, ...values.flat());
  const text = (a: HeatAxis): string => a.text ?? (typeof a.label === 'string' ? a.label : a.key);
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full border-separate border-spacing-1 text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <td />
            {cols.map((c) => (
              <th
                key={c.key}
                scope="col"
                className="px-1 pb-1 text-center font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3"
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={r.key}>
              <th
                scope="row"
                className="whitespace-nowrap pr-2 text-left font-narrow text-xs font-bold text-ink-2 dark:text-snow-2"
              >
                {r.label}
              </th>
              {cols.map((c, ci) => {
                const n = values[ri][ci];
                return (
                  <td key={c.key} className="p-0">
                    <span
                      className={cn(
                        'relative flex h-9 min-w-9 items-center justify-center rounded-xs border border-line dark:border-night-line',
                        n === 0 && 'bg-paper-2 dark:bg-night-3'
                      )}
                    >
                      {n > 0 && (
                        <span
                          aria-hidden="true"
                          className={cn('absolute inset-0 rounded-xs', INK_BG_CLASS[ink], monthIntensityClass(n / max))}
                        />
                      )}
                      <span className="sr-only">{cellLabel ? cellLabel(r, c, n) : `${text(r)}, ${text(c)} : ${n}`}</span>
                      {showValues && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'relative font-narrow text-xs font-bold tabular-nums',
                            n === 0
                              ? 'text-ink-3 dark:text-snow-3'
                              : n / max > 0.5
                                ? 'text-paper'
                                : 'text-ink dark:text-snow'
                          )}
                        >
                          {n === 0 ? '·' : n}
                        </span>
                      )}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
