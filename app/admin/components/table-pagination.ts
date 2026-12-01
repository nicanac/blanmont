/**
 * Paging for the back-office tables: pure helpers (slice, page links, URL), no React.
 * The hook is useTablePaging, the footer control is TablePagination.tsx.
 */

/** Rows per page the footer offers; `all` shows the whole list on one page. */
export type PageSize = 10 | 20 | 50 | 'all';

export const PAGE_SIZES: readonly PageSize[] = [10, 20, 50, 'all'];
export const DEFAULT_PAGE_SIZE: PageSize = 10;
/** At or under this many rows a table needs no paging: the footer is not drawn. */
export const SMALLEST_PAGE_SIZE = 10;

export interface PageState {
  /** 1-based, as read from the URL: may lie past the last page until clamped. */
  page: number;
  size: PageSize;
}

/** Query parameter names. Two paged tables on one page take different names. */
export interface PageParams {
  page: string;
  size: string;
}

export const DEFAULT_PAGE_PARAMS: PageParams = { page: 'page', size: 'lignes' };

/** URL value of the `all` size (?lignes=tout). */
const ALL_PARAM = 'tout';

export interface PageRange {
  /** The page shown, clamped to 1…pageCount. */
  page: number;
  pageCount: number;
  /** 1-based index of the first and last row shown; both 0 when there is no row. */
  first: number;
  last: number;
  total: number;
}

export interface PageSlice<T> extends PageRange {
  rows: T[];
}

export function countPages(total: number, size: PageSize): number {
  if (size === 'all' || total <= 0) return 1;
  return Math.ceil(total / size);
}

/** Where `state` lands in a list of `total` rows: a page past the end shows the last one. */
export function pageRange(total: number, state: PageState): PageRange {
  const pageCount = countPages(total, state.size);
  const page = Math.min(Math.max(1, Math.floor(state.page) || 1), pageCount);
  if (total <= 0) return { page, pageCount, first: 0, last: 0, total: 0 };
  if (state.size === 'all') return { page, pageCount, first: 1, last: total, total };
  const first = (page - 1) * state.size + 1;
  return { page, pageCount, first, last: Math.min(total, page * state.size), total };
}

/** The rows of the current page (a new array), with where they sit in the list. */
export function paginate<T>(rows: readonly T[], state: PageState): PageSlice<T> {
  const range = pageRange(rows.length, state);
  const slice = range.total === 0 ? [] : rows.slice(range.first - 1, range.last);
  return { ...range, rows: slice };
}

/** The page holding row `row` (1-based) at `size` rows a page: a new size keeps that row in view. */
export function pageOfRow(row: number, size: PageSize): number {
  if (size === 'all' || row <= 1) return 1;
  return Math.ceil(row / size);
}

export type PageLink = number | 'gap';

/**
 * The page numbers the footer shows: the first, the last and the neighbours of the current page,
 * a gap for each skipped run. Seven slots at most from eight pages on, so the row keeps its width;
 * a gap never stands for a single page (that page is shown instead).
 */
export function pageLinks(page: number, pageCount: number): PageLink[] {
  const keep = new Set<number>([1, pageCount, page - 1, page, page + 1]);
  if (page <= 4) for (let p = 2; p <= 5; p++) keep.add(p);
  if (page >= pageCount - 3) for (let p = pageCount - 4; p < pageCount; p++) keep.add(p);
  const pages = [...keep].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);

  const links: PageLink[] = [];
  let previous = 0;
  for (const p of pages) {
    if (p - previous === 2) links.push(previous + 1);
    else if (p - previous > 2) links.push('gap');
    links.push(p);
    previous = p;
  }
  return links;
}

function parseSize(value: string | null, fallback: PageSize): PageSize {
  if (value === ALL_PARAM) return 'all';
  return PAGE_SIZES.find((size) => size !== 'all' && String(size) === value) ?? fallback;
}

/** Reads page and size from a query string; anything unknown falls back to page 1 and the default size. */
export function parsePageParams(
  search: string | URLSearchParams,
  defaultSize: PageSize = DEFAULT_PAGE_SIZE,
  params: PageParams = DEFAULT_PAGE_PARAMS
): PageState {
  const query = typeof search === 'string' ? new URLSearchParams(search) : search;
  const page = Number(query.get(params.page));
  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    size: parseSize(query.get(params.size), defaultSize),
  };
}

/**
 * The query string with page and size written in (without the leading "?"). Page 1 and the
 * default size are left out so a plain visit keeps a clean URL; other parameters are kept.
 */
export function writePageParams(
  search: string | URLSearchParams,
  state: PageState,
  defaultSize: PageSize = DEFAULT_PAGE_SIZE,
  params: PageParams = DEFAULT_PAGE_PARAMS
): string {
  const query = new URLSearchParams(search);
  if (state.page > 1) query.set(params.page, String(state.page));
  else query.delete(params.page);
  if (state.size === defaultSize) query.delete(params.size);
  else query.set(params.size, state.size === 'all' ? ALL_PARAM : String(state.size));
  return query.toString();
}

/** « 11–20 sur 40 »: the rows on screen, for the footer. */
export function rangeLabel({ first, last, total }: PageRange): string {
  return `${first}–${last} sur ${total}`;
}

/** What a screen reader hears once after a page change: « Page 2 sur 4, lignes 11 à 20 sur 40 ». */
export function pageAnnouncement({ page, pageCount, first, last, total }: PageRange): string {
  const rows = `lignes ${first} à ${last} sur ${total}`;
  return pageCount > 1 ? `Page ${page} sur ${pageCount}, ${rows}` : rows.charAt(0).toUpperCase() + rows.slice(1);
}
