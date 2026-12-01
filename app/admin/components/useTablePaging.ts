'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { readSearch, readServerSearch, replaceSearch, subscribeToUrl } from './table-url';
import {
  DEFAULT_PAGE_PARAMS,
  DEFAULT_PAGE_SIZE,
  parsePageParams,
  writePageParams,
  type PageParams,
  type PageSize,
  type PageState,
} from './table-pagination';

export interface UseTablePagingOptions {
  /** Rows per page on a plain visit. */
  defaultSize?: PageSize;
  /** Query parameter names, when a page holds two paged tables (module-level constant). */
  params?: PageParams;
}

export interface TablePaging {
  /** Page and size as the URL holds them; paginate() clamps the page to the rows. */
  state: PageState;
  set: (next: PageState) => void;
  /** Back to page 1 (a new search or a new order), size kept. */
  firstPage: () => void;
}

/**
 * Paging state of one back-office table. The URL is the source of truth (?page=3&lignes=20):
 * coming back from an edit page lands on the same page; page 1 and the default size are never written.
 */
export function useTablePaging({
  defaultSize = DEFAULT_PAGE_SIZE,
  params = DEFAULT_PAGE_PARAMS,
}: UseTablePagingOptions = {}): TablePaging {
  const search = useSyncExternalStore(subscribeToUrl, readSearch, readServerSearch);
  const state = useMemo(() => parsePageParams(search, defaultSize, params), [search, defaultSize, params]);

  const set = useCallback(
    (next: PageState): void => {
      const current = window.location.search.replace(/^\?/, '');
      const qs = writePageParams(current, next, defaultSize, params);
      if (qs !== current) replaceSearch(qs);
    },
    [defaultSize, params]
  );

  const firstPage = useCallback((): void => {
    const current = parsePageParams(window.location.search, defaultSize, params);
    if (current.page !== 1) set({ ...current, page: 1 });
  }, [set, defaultSize, params]);

  return { state, set, firstPage };
}
