/**
 * The URL as shared state of the back-office table controls (sort, paging): they read the query
 * string through useSyncExternalStore and rewrite it in place, without a history entry.
 */

/** Fired after a table control rewrites the URL (replaceState does not fire popstate). */
export const TABLE_URL_EVENT = 'admin-table-url';

export function subscribeToUrl(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(TABLE_URL_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(TABLE_URL_EVENT, onChange);
  };
}

export const readSearch = (): string => window.location.search;
/** The server renders the default state; the client switches to the URL's state on hydration. */
export const readServerSearch = (): string => '';

/** Writes the query string (without "?") into the current URL and tells every table control. */
export function replaceSearch(qs: string): void {
  const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', url);
  window.dispatchEvent(new Event(TABLE_URL_EVENT));
}
