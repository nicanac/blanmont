'use client';

import React, { useId, useState } from 'react';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import type { TablePaging } from './useTablePaging';
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZES,
  SMALLEST_PAGE_SIZE,
  pageAnnouncement,
  pageLinks,
  pageOfRow,
  pageRange,
  rangeLabel,
  type PageRange,
  type PageSize,
  type PageState,
} from './table-pagination';

const sizeLabel = (size: PageSize): string => (size === 'all' ? 'Tout' : String(size));
const parseSize = (value: string): PageSize => PAGE_SIZES.find((size) => String(size) === value) ?? DEFAULT_PAGE_SIZE;

const pageButton =
  'inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-md px-2 text-sm tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand pointer-coarse:min-h-11 pointer-coarse:min-w-11';
const idleButton =
  'text-ink-2 hover:bg-paper-2 hover:text-ink dark:text-snow-2 dark:hover:bg-night-3 dark:hover:text-snow';
const currentButton = 'bg-ink font-semibold text-white dark:bg-snow dark:text-night';
// aria-disabled, not disabled: the button keeps focus when it reaches the first or last page.
const arrowButton = cn(pageButton, idleButton, 'aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent');

/** Brings the table back under the sticky top bar when a page change left its top above the screen. */
function bringIntoView(element: HTMLElement | null | undefined): void {
  if (!element) return;
  requestAnimationFrame(() => {
    const offset = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    if (element.getBoundingClientRect().top >= offset) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  });
}

export interface TablePaginationProps {
  paging: TablePaging;
  /** Where the rows on screen sit in the list, from paginate(). */
  range: PageRange;
  /** Accessible name of the page links: « Pages de la bibliothèque ». */
  label: string;
  /** Brought back into view after a page change (the table box). */
  scrollTarget?: React.RefObject<HTMLElement | null>;
  className?: string;
}

/**
 * Footer of a paged back-office table: rows per page (10, 20, 50, all), the range on screen and
 * the page links. Put it inside the table's neatline box, under the table. Not drawn while the
 * list fits on the smallest page.
 */
export default function TablePagination({
  paging,
  range,
  label,
  scrollTarget,
  className,
}: TablePaginationProps): React.ReactElement | null {
  const sizeId = useId();
  const [announcement, setAnnouncement] = useState('');
  if (range.total <= SMALLEST_PAGE_SIZE) return null;

  const { page, pageCount, total } = range;
  const { size } = paging.state;

  const go = (next: PageState, scroll: boolean): void => {
    paging.set(next);
    setAnnouncement(pageAnnouncement(pageRange(total, next)));
    if (scroll) bringIntoView(scrollTarget?.current);
  };
  const goToPage = (target: number): void => {
    if (target < 1 || target > pageCount || target === page) return;
    go({ page: target, size }, true);
  };
  // The first row on screen stays on screen: row 21 at 10 a page (page 3) is on page 2 at 20.
  const changeSize = (next: PageSize): void => go({ page: pageOfRow(range.first, next), size: next }, false);

  return (
    <div className={cn('@container border-t border-line dark:border-night-line', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2">
            <label
              htmlFor={sizeId}
              className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3"
            >
              Par page
            </label>
            {/* Same field as the « Trier par » select, one size down. */}
            <div className="relative">
              <select
                id={sizeId}
                value={String(size)}
                onChange={(event) => changeSize(parseSize(event.target.value))}
                className="ign-select h-9 min-w-20 cursor-pointer appearance-none rounded-md border border-line bg-white py-0 pl-3 pr-8 text-sm leading-9 text-ink tabular-nums transition-colors duration-150 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand pointer-coarse:h-11 pointer-coarse:leading-[44px] dark:border-night-line dark:bg-night-2 dark:text-snow"
              >
                {PAGE_SIZES.map((option) => (
                  <option key={option} value={String(option)}>
                    {sizeLabel(option)}
                  </option>
                ))}
              </select>
              <ChevronDownIcon
                className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                aria-hidden="true"
              />
            </div>
          </div>
          <p className="text-sm text-ink-3 tabular-nums dark:text-snow-3">{rangeLabel(range)}</p>
        </div>

        {pageCount > 1 && (
          <nav aria-label={label}>
            <ul className="flex items-center gap-1">
              <li>
                <button
                  type="button"
                  aria-label="Page précédente"
                  aria-disabled={page === 1 || undefined}
                  onClick={() => goToPage(page - 1)}
                  className={arrowButton}
                >
                  <ChevronLeftIcon className="size-4" aria-hidden="true" />
                </button>
              </li>
              {pageLinks(page, pageCount).map((link, index) =>
                link === 'gap' ? (
                  <li
                    key={`gap-${index}`}
                    aria-hidden="true"
                    className="hidden min-w-6 text-center text-sm text-ink-3 @min-[28rem]:block dark:text-snow-3"
                  >
                    …
                  </li>
                ) : (
                  <li key={link} className="hidden @min-[28rem]:block">
                    <button
                      type="button"
                      aria-label={`Page ${link}`}
                      aria-current={link === page ? 'page' : undefined}
                      onClick={() => goToPage(link)}
                      className={cn(pageButton, link === page ? currentButton : idleButton)}
                    >
                      {link}
                    </button>
                  </li>
                )
              )}
              {/* Narrow footer: the numbers give way to « Page 2 sur 4 » between the arrows. */}
              <li className="px-2 text-sm text-ink-2 tabular-nums @min-[28rem]:hidden dark:text-snow-2">
                Page {page} sur {pageCount}
              </li>
              <li>
                <button
                  type="button"
                  aria-label="Page suivante"
                  aria-disabled={page === pageCount || undefined}
                  onClick={() => goToPage(page + 1)}
                  className={arrowButton}
                >
                  <ChevronRightIcon className="size-4" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </nav>
        )}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
