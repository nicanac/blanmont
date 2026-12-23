import React from 'react';
import { INK_BG_CLASS, monthIntensityClass, type ChartInk } from '@/app/lib/inks';
import { cn } from '@/app/utils/cn';
import ScrollArea from '@/app/components/ui/ScrollArea';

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
  dense = false,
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
  /**
   * Small cells and no printed counts, for wide grids (24 hours × 7 days) that must fit a
   * phone. The reading per cell stays; give sparse column labels (every 3rd hour) yourself.
   */
  dense?: boolean;
  className?: string;
}): React.ReactElement {
  const values = rows.map((r) => cols.map((c) => value(r.key, c.key)));
  const max = Math.max(1, ...values.flat());
  const text = (a: HeatAxis): string => a.text ?? (typeof a.label === 'string' ? a.label : a.key);
  return (
    <ScrollArea label={caption} className={className}>
      <table className={cn('w-full border-separate text-xs', dense ? 'border-spacing-px' : 'border-spacing-1')}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <td />
            {cols.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(
                  'pb-1 text-center font-narrow text-legend font-bold uppercase text-ink-3 dark:text-snow-3',
                  dense ? 'px-0 tracking-normal' : 'px-1 tracking-[0.08em]'
                )}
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
                const reading = cellLabel ? cellLabel(r, c, n) : `${text(r)}, ${text(c)} : ${n}`;
                return (
                  <td key={c.key} className="p-0">
                    <span
                      // Dense cells print no count: the pointer gets the reading as a tooltip.
                      title={dense ? reading : undefined}
                      className={cn(
                        'relative flex items-center justify-center rounded-xs border border-line dark:border-night-line',
                        dense ? 'h-5 min-w-2.5' : 'h-9 min-w-9',
                        n === 0 && 'bg-paper-2 dark:bg-night-3'
                      )}
                    >
                      {n > 0 && (
                        <span
                          aria-hidden="true"
                          className={cn('absolute inset-0 rounded-xs', INK_BG_CLASS[ink], monthIntensityClass(n / max))}
                        />
                      )}
                      <span className="sr-only">{reading}</span>
                      {showValues && !dense && (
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
    </ScrollArea>
  );
}
