/**
 * Column sorting for the back-office tables: pure helpers (compare, toggle, URL), no React.
 * The hook is useTableSort, the header and phone controls are in SortableTable.tsx.
 */

export type SortDirection = 'asc' | 'desc';

export interface SortState<K extends string = string> {
  key: K;
  direction: SortDirection;
}

/** One comparable value. A list compares item by item (a tie on the first item reads the next). */
export type SortScalar = string | number | boolean | Date | null | undefined;
export type SortValue = SortScalar | readonly SortScalar[];

export interface SortColumn<T> {
  /** Column name as the header shows it, used in the announcement and the phone picker. */
  label: string;
  /** The raw value to sort on (a number or a date, never the formatted text). */
  value: (row: T) => SortValue;
}

export type SortColumns<T, K extends string> = Readonly<Record<K, SortColumn<T>>>;

/** Query parameter names. Two sortable tables on one page take different names. */
export interface SortParams {
  key: string;
  order: string;
}

export const DEFAULT_SORT_PARAMS: SortParams = { key: 'tri', order: 'ordre' };

/** French collation, numbers inside text compared as numbers, case and accents ignored. */
const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

function isEmpty(value: SortScalar): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (typeof value === 'number') return Number.isNaN(value);
  if (value instanceof Date) return Number.isNaN(value.getTime());
  return false;
}

function toComparable(value: SortScalar): string | number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value as string | number;
}

/** Compares two non-empty scalars in ascending order. */
function compareScalars(a: SortScalar, b: SortScalar): number {
  const x = toComparable(a);
  const y = toComparable(b);
  if (typeof x === 'number' && typeof y === 'number') return x - y;
  return collator.compare(String(x), String(y));
}

/**
 * Compares two sort values for the given direction. Empty values (missing, blank text, NaN)
 * always go last, in both directions: an unknown never heads the list.
 */
export function compareSortValues(a: SortValue, b: SortValue, direction: SortDirection = 'asc'): number {
  const left: readonly SortScalar[] = Array.isArray(a) ? a : [a as SortScalar];
  const right: readonly SortScalar[] = Array.isArray(b) ? b : [b as SortScalar];
  const factor = direction === 'asc' ? 1 : -1;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const x = left[i];
    const y = right[i];
    const xEmpty = isEmpty(x);
    const yEmpty = isEmpty(y);
    if (xEmpty && yEmpty) continue;
    if (xEmpty) return 1;
    if (yEmpty) return -1;
    const result = compareScalars(x, y);
    if (result !== 0) return factor * Math.sign(result);
  }
  return 0;
}

/**
 * The rows in the order of `sort` (a new array; the input is not mutated). Each value is read
 * once, and ties keep their incoming order. No sort returns the rows as they came.
 */
export function sortRows<T, K extends string>(
  rows: readonly T[],
  columns: SortColumns<T, K>,
  sort: SortState<K> | null
): T[] {
  if (!sort || !columns[sort.key]) return [...rows];
  const read = columns[sort.key].value;
  return rows
    .map((row, index) => ({ row, index, value: read(row) }))
    .sort((a, b) => compareSortValues(a.value, b.value, sort.direction) || a.index - b.index)
    .map(({ row }) => row);
}

/** The first click on a column sorts ascending, a repeat toggles; another column starts ascending. */
export function nextSort<K extends string>(current: SortState<K> | null, key: K): SortState<K> {
  if (current?.key === key) {
    return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { key, direction: 'asc' };
}

export function sameSort<K extends string>(a: SortState<K> | null, b: SortState<K> | null): boolean {
  return a?.key === b?.key && a?.direction === b?.direction;
}

/** Reads the sort from a query string; an unknown column or order gives null (the default applies). */
export function parseSortParams<K extends string>(
  search: string | URLSearchParams,
  keys: readonly K[],
  params: SortParams = DEFAULT_SORT_PARAMS
): SortState<K> | null {
  const query = typeof search === 'string' ? new URLSearchParams(search) : search;
  const key = query.get(params.key);
  if (!key || !(keys as readonly string[]).includes(key)) return null;
  const order = query.get(params.order);
  return { key: key as K, direction: order === 'desc' ? 'desc' : 'asc' };
}

/**
 * The query string with the sort written in (without the leading "?"). The table's default order
 * is left out so a plain visit keeps a clean URL; other parameters are kept as they are.
 */
export function writeSortParams<K extends string>(
  search: string | URLSearchParams,
  sort: SortState<K> | null,
  defaultSort: SortState<K> | null,
  params: SortParams = DEFAULT_SORT_PARAMS
): string {
  const query = new URLSearchParams(search);
  if (!sort || sameSort(sort, defaultSort)) {
    query.delete(params.key);
    query.delete(params.order);
  } else {
    query.set(params.key, sort.key);
    query.set(params.order, sort.direction);
  }
  return query.toString();
}

export const SORT_DIRECTION_LABEL: Record<SortDirection, string> = {
  asc: 'ordre croissant',
  desc: 'ordre décroissant',
};

/** What a screen reader hears once after a sort: « Trié par Nom, ordre croissant, 118 lignes ». */
export function sortAnnouncement(label: string, direction: SortDirection, count: number): string {
  return `Trié par ${label}, ${SORT_DIRECTION_LABEL[direction]}, ${count} ligne${count > 1 ? 's' : ''}`;
}
