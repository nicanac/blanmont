'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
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

/** Fired after a sort rewrites the URL (replaceState does not fire popstate). */
const SORT_URL_EVENT = 'admin-table-sort';

function subscribeToUrl(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(SORT_URL_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(SORT_URL_EVENT, onChange);
  };
}

const readSearch = (): string => window.location.search;
// The server renders the default order; the client switches to the URL's order on hydration.
const readServerSearch = (): string => '';

export interface UseTableSortOptions<T, K extends string> {
  rows: readonly T[];
  /** Module-level constant: one entry per sortable column. */
  columns: SortColumns<T, K>;
  /** The order the rows already have (shown on its header), or null for none. */
  defaultSort?: SortState<K> | null;
  /** Query parameter names, when a page holds two sortable tables. */
  params?: SortParams;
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
}: UseTableSortOptions<T, K>): TableSort<T, K> {
  const search = useSyncExternalStore(subscribeToUrl, readSearch, readServerSearch);
  const keys = useMemo(() => Object.keys(columns) as K[], [columns]);
  // columns, defaultSort and params are module-level constants at the call site.
  const sort = useMemo(() => parseSortParams(search, keys, params) ?? defaultSort, [search, keys, params, defaultSort]);
  const [announcement, setAnnouncement] = useState('');

  const apply = useCallback(
    (next: SortState<K>): void => {
      const qs = writeSortParams(window.location.search, next, defaultSort, params);
      const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
      window.history.replaceState(window.history.state, '', url);
      window.dispatchEvent(new Event(SORT_URL_EVENT));
      setAnnouncement(sortAnnouncement(columns[next.key].label, next.direction, rows.length));
    },
    [columns, defaultSort, params, rows.length]
  );

  const sortBy = useCallback((key: K): void => apply(nextSort(sort, key)), [apply, sort]);

  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);

  return { rows: sorted, sort, columns, sortBy, setSort: apply, announcement };
}
