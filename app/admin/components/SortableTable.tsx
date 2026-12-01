'use client';

import React, { useId } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import type { TableSort } from './useTableSort';
import type { SortDirection } from './table-sort';

/**
 * Two stacked triangles: both faint while the column is not sorted, one solid once it is.
 * Driven by aria-sort on the parent th (group/sort), so the state has one source.
 */
function SortGlyph(): React.ReactElement {
  return (
    <svg viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false" className="shrink-0">
      <path
        d="M4 0 8 5H0z"
        fill="currentColor"
        className="opacity-30 transition-opacity duration-150 group-hover/sort:opacity-60 group-aria-[sort=ascending]/sort:opacity-100 group-aria-[sort=descending]/sort:opacity-0"
      />
      <path
        d="M4 12 0 7h8z"
        fill="currentColor"
        className="opacity-30 transition-opacity duration-150 group-hover/sort:opacity-60 group-aria-[sort=descending]/sort:opacity-100 group-aria-[sort=ascending]/sort:opacity-0"
      />
    </svg>
  );
}

const ARIA_SORT: Record<SortDirection, 'ascending' | 'descending'> = {
  asc: 'ascending',
  desc: 'descending',
};

interface SortableThProps<T, K extends string> extends Omit<React.ThHTMLAttributes<HTMLTableCellElement>, 'children' | 'scope'> {
  table: TableSort<T, K>;
  column: K;
  /** Visible text when it differs from the column label. */
  children?: React.ReactNode;
}

/**
 * A sortable column header: a real button inside the th (the th stays the header), aria-sort on
 * the sorted column only. Keeps the look of the table's own headers (font, case, alignment).
 */
export function SortableTh<T, K extends string>({
  table,
  column,
  children,
  className,
  ...rest
}: SortableThProps<T, K>): React.ReactElement {
  const direction = table.sort?.key === column ? table.sort.direction : null;
  return (
    <th
      scope="col"
      aria-sort={direction ? ARIA_SORT[direction] : undefined}
      className={cn('group/sort', className)}
      {...rest}
    >
      {/* aria-description (ARIA 1.3, global) tells it apart from a plain header without changing its name. */}
      {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
      <button
        type="button"
        onClick={() => table.sortBy(column)}
        aria-description="Colonne triable"
        className={cn(
          // Negative margin: the label stays aligned with the cells, the hit area grows around it.
          '-mx-1.5 inline-flex min-h-6 cursor-pointer items-center gap-1.5 rounded-xs px-1.5 [text-align:inherit] [text-transform:inherit] transition-colors duration-150',
          'hover:text-ink dark:hover:text-snow',
          'group-aria-[sort=ascending]/sort:text-ink group-aria-[sort=descending]/sort:text-ink dark:group-aria-[sort=ascending]/sort:text-snow dark:group-aria-[sort=descending]/sort:text-snow',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
        )}
      >
        <span>{children ?? table.columns[column].label}</span>
        <SortGlyph />
      </button>
    </th>
  );
}

/** The one live region of a sortable table: a single sentence per sort, never the rows. */
export function TableSortStatus<T, K extends string>({ table }: { table: TableSort<T, K> }): React.ReactElement {
  return (
    <p role="status" className="sr-only">
      {table.announcement}
    </p>
  );
}

const directionButton =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-line text-ink-2 transition-colors duration-150 hover:text-ink focus-visible:relative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-pressed:bg-ink aria-pressed:text-white dark:border-night-line dark:text-snow-2 dark:hover:text-snow dark:aria-pressed:bg-snow dark:aria-pressed:text-night';

/**
 * Sort controls for the stacked (card) layout, where the header row is hidden: column picker
 * plus direction. Put it inside the .table-stack wrapper, above the table; it hides itself
 * from 640px of container width, where the headers take over.
 */
export function TableSortPicker<T, K extends string>({
  table,
  className,
}: {
  table: TableSort<T, K>;
  className?: string;
}): React.ReactElement {
  const id = useId();
  const keys = Object.keys(table.columns) as K[];
  const current = table.sort;
  const setDirection = (direction: SortDirection): void => {
    if (current) table.setSort({ key: current.key, direction });
  };

  return (
    <div
      className={cn(
        'flex items-center gap-2 border-b border-line px-4 py-2.5 dark:border-night-line @min-[640px]:hidden',
        className
      )}
    >
      <label
        htmlFor={id}
        className="shrink-0 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3"
      >
        Trier par
      </label>
      {/* Same field as the /traces « Trier par » select. */}
      <div className="relative min-w-0 flex-1">
        <select
          id={id}
          value={current?.key ?? ''}
          onChange={(event) =>
            table.setSort({ key: event.target.value as K, direction: current?.direction ?? 'asc' })
          }
          className="ign-select h-11 w-full cursor-pointer appearance-none rounded-md border border-line bg-white py-0 pl-3 pr-9 text-sm leading-[44px] text-ink transition-colors duration-150 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-2 dark:text-snow"
        >
          {!current && <option value="">Ordre d’origine</option>}
          {keys.map((key) => (
            <option key={key} value={key}>
              {table.columns[key].label}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
          aria-hidden="true"
        />
      </div>
      <div role="group" aria-label="Sens du tri" className="flex shrink-0 overflow-hidden rounded-md border border-line dark:border-night-line">
        <button
          type="button"
          aria-label="Croissant"
          title="Croissant"
          aria-pressed={current?.direction === 'asc'}
          disabled={!current}
          onClick={() => setDirection('asc')}
          className={directionButton}
        >
          <svg viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false">
            <path d="M4 0 8 5H0z" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Décroissant"
          title="Décroissant"
          aria-pressed={current?.direction === 'desc'}
          disabled={!current}
          onClick={() => setDirection('desc')}
          className={cn(directionButton, 'border-l')}
        >
          <svg viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false">
            <path d="M4 12 0 7h8z" fill="currentColor" />
          </svg>
        </button>
      </div>
    </div>
  );
}
