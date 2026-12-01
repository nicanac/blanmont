'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { readSearch, readServerSearch, replaceSearch, subscribeToUrl } from './table-url';
import {
  DEFAULT_SORT_PARAMS,
  nextSort,
  parseSortParams,
  sortAnnouncement,
  sortRows,
  writeSortParams,
  type SortColumns,
  type SortParams,
  type SortState,
} from './table-sort';

export interface UseTableSortOptions<T, K extends string> {
  rows: readonly T[];
  /** Module-level constant: one entry per sortable column. */
  columns: SortColumns<T, K>;
  /** The order the rows already have (shown on its header), or null for none. */
  defaultSort?: SortState<K> | null;
  /** Query parameter names, when a page holds two sortable tables. */
  params?: SortParams;
  /** Runs after each sort the user picks (a paged table goes back to its first page). */
  onSort?: () => void;
}

export interface TableSort<T, K extends string> {
  rows: T[];
  sort: SortState<K> | null;
  columns: SortColumns<T, K>;
  /** Header click: ascending first, then toggles. */
  sortBy: (key: K) => void;
  /** Sets column and direction at once (the phone picker). */
  setSort: (sort: SortState<K>) => void;
  /** One sentence for the role="status" region, empty until the first sort. */
  announcement: string;
}

/**
 * Sort state of one back-office table. The URL is the source of truth (?tri=nom&ordre=asc):
 * back, refresh and a shared link keep the order; the default order is never written.
 */
export function useTableSort<T, K extends string>({
  rows,
  columns,
  defaultSort = null,
  params = DEFAULT_SORT_PARAMS,
  onSort,
}: UseTableSortOptions<T, K>): TableSort<T, K> {
  const search = useSyncExternalStore(subscribeToUrl, readSearch, readServerSearch);
  const keys = useMemo(() => Object.keys(columns) as K[], [columns]);
  // columns, defaultSort and params are module-level constants at the call site.
  const sort = useMemo(() => parseSortParams(search, keys, params) ?? defaultSort, [search, keys, params, defaultSort]);
  const [announcement, setAnnouncement] = useState('');

  const apply = useCallback(
    (next: SortState<K>): void => {
      replaceSearch(writeSortParams(window.location.search, next, defaultSort, params));
      setAnnouncement(sortAnnouncement(columns[next.key].label, next.direction, rows.length));
      onSort?.();
    },
    [columns, defaultSort, params, rows.length, onSort]
  );

  const sortBy = useCallback((key: K): void => apply(nextSort(sort, key)), [apply, sort]);

  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);

  return { rows: sorted, sort, columns, sortBy, setSort: apply, announcement };
}
