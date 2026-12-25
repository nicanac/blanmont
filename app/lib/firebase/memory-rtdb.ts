/**
 * An in-memory Realtime Database with the part of the Admin SDK the site uses: references, `once`/`get`, `set`,
 * `update` (multi-path, `ServerValue`), `push`, `remove`, `transaction`, and the ordered, limited queries.
 *
 * Three uses: the messages in mock mode (no Firebase configured: local dev), the tests, and the practice club of the
 * back office (app/lib/practice-club), where the real screens and actions run on it instead of the club's data.
 */
type Tree = Record<string, unknown>;

export interface MemorySnapshot {
  key: string | null;
  ref: MemoryRef;
  exists(): boolean;
  val(): unknown;
  toJSON(): unknown;
  exportVal(): unknown;
  child(path: string): MemorySnapshot;
  hasChild(path: string): boolean;
  hasChildren(): boolean;
  numChildren(): number;
  forEach(cb: (child: MemorySnapshot & { key: string }) => unknown): boolean;
}

export interface MemoryQuery {
  once(event?: 'value'): Promise<MemorySnapshot>;
  get(): Promise<MemorySnapshot>;
  orderByKey(): MemoryQuery;
  orderByChild(path: string): MemoryQuery;
  orderByValue(): MemoryQuery;
  equalTo(value: unknown): MemoryQuery;
  startAt(value: unknown): MemoryQuery;
  startAfter(value: unknown): MemoryQuery;
  endAt(value: unknown): MemoryQuery;
  endBefore(value: unknown): MemoryQuery;
  limitToFirst(n: number): MemoryQuery;
  limitToLast(n: number): MemoryQuery;
}

export interface MemoryRef extends MemoryQuery {
  key: string | null;
  parent: MemoryRef | null;
  root: MemoryRef;
  toString(): string;
  child(path: string): MemoryRef;
  push(value?: unknown): MemoryRef & { key: string } & PromiseLike<MemoryRef>;
  set(value: unknown): Promise<void>;
  update(values: Record<string, unknown>): Promise<void>;
  remove(): Promise<void>;
  transaction(change: (current: unknown) => unknown): Promise<{ committed: boolean; snapshot: MemorySnapshot }>;
}

export interface MemoryRtdb {
  ref(path?: string): MemoryRef;
  /** The value at a path without a snapshot, as the SDK gives it: for tests and for the coach. */
  read(path: string): unknown;
  /** Grows with every write: « did anything change since? » without comparing. */
  version(): number;
}

const PUSH_CHARS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
const parts = (path: string): string[] => path.split('/').filter(Boolean);
const isTree = (value: unknown): value is Tree => typeof value === 'object' && value !== null;

/** What the database keeps: lists become numbered children, null and empty objects are nothing. */
function stored(value: unknown, before: unknown, now: number): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'object') return value;
  const server = (value as { '.sv'?: unknown })['.sv'];
  if (server === 'timestamp') return now;
  if (isTree(server) && typeof server.increment === 'number') return (Number(before) || 0) + server.increment;
  const entries = Object.entries(value as Tree)
    .map(([k, v]): [string, unknown] => [k, stored(v, isTree(before) ? before[k] : undefined, now)])
    .filter(([, v]) => v !== undefined);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** What the SDK gives back: numbered children that are mostly there become a list again. */
function given(value: unknown): unknown {
  if (value === undefined) return null;
  if (!isTree(value)) return value;
  const keys = Object.keys(value);
  const numbers = keys.map(Number);
  const isList = keys.every((k, i) => String(numbers[i]) === k && Number.isInteger(numbers[i]) && numbers[i] >= 0);
  if (isList && Math.max(...numbers) < 2 * keys.length) {
    return Array.from({ length: Math.max(...numbers) + 1 }, (_, i) => given(value[i]));
  }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, given(v)]));
}

/** Order of the database: nothing, false, true, numbers, text, objects. */
const rank = (v: unknown): number =>
  v === undefined || v === null ? 0 : v === false ? 1 : v === true ? 2 : typeof v === 'number' ? 3 : typeof v === 'string' ? 4 : 5;
const compare = (a: unknown, b: unknown): number => {
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  return 0;
};
const compareKeys = (a: string, b: string): number => {
  const [x, y] = [a, b].map((k) => (/^(0|-?[1-9]\d{0,9})$/.test(k) ? Number(k) : null));
  if (x !== null && y !== null) return x - y;
  if (x !== null || y !== null) return x !== null ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
};

interface QueryState {
  order?: { by: 'key' | 'value' | 'child'; path?: string };
  keep: ((value: unknown) => boolean)[];
  first?: number;
  last?: number;
}

export function createMemoryRtdb(initial: Tree = {}): MemoryRtdb {
  const box = { root: (stored(initial, undefined, Date.now()) ?? {}) as Tree };
  let seq = 0;
  let version = 1;
  const at = (node: unknown, path: string): unknown => parts(path).reduce<unknown>((n, key) => (isTree(n) ? n[key] : undefined), node);
  const read = (path: string): unknown => at(box.root, path);

  const write = (path: string, value: unknown): void => {
    version += 1;
    const keys = parts(path);
    const next = stored(value, read(path), Date.now());
    if (keys.length === 0) {
      box.root = (isTree(next) ? next : {}) as Tree;
      return;
    }
    const last = keys[keys.length - 1];
    if (next === undefined) {
      // An emptied parent goes with its last child, as in the real database.
      const parent = keys.slice(0, -1).join('/');
      const node = read(parent);
      if (!isTree(node) || !(last in node)) return;
      delete node[last];
      if (Object.keys(node).length === 0 && parent) write(parent, null);
      return;
    }
    let node = box.root;
    for (const key of keys.slice(0, -1)) node = (isTree(node[key]) ? node[key] : (node[key] = {})) as Tree;
    node[last] = next;
  };

  const snapshot = (path: string, value: unknown, entries?: [string, unknown][]): MemorySnapshot => {
    const kept = value === undefined ? undefined : structuredClone(value);
    const children = (): [string, unknown][] =>
      entries ?? (isTree(kept) ? Object.entries(kept).sort(([a], [b]) => compareKeys(a, b)) : []);
    const self: MemorySnapshot = {
      key: parts(path).at(-1) ?? null,
      ref: ref(path),
      exists: () => kept !== undefined,
      val: () => given(kept),
      toJSON: () => given(kept),
      exportVal: () => given(kept),
      child: (sub) => snapshot(`${path}/${sub}`, at(kept, sub)),
      hasChild: (sub) => at(kept, sub) !== undefined,
      hasChildren: () => children().length > 0,
      numChildren: () => children().length,
      forEach: (cb) => children().some(([k, v]) => cb(snapshot(`${path}/${k}`, v) as MemorySnapshot & { key: string }) === true),
    };
    return self;
  };

  // Chronological, sortable keys like RTDB push ids.
  const pushKey = (): string => {
    let n = Date.now() * 1000 + (++seq % 1000);
    let key = '';
    for (let i = 0; i < 12; i += 1) {
      key = PUSH_CHARS[n % 64] + key;
      n = Math.floor(n / 64);
    }
    return `-${key}`;
  };

  const run = (path: string, q: QueryState): MemorySnapshot => {
    const value = read(path);
    if (!q.order && q.first === undefined && q.last === undefined) return snapshot(path, value);
    const { by, path: child = '' } = q.order ?? { by: 'key' };
    const sortOf = ([key, v]: [string, unknown]): unknown => (by === 'key' ? key : by === 'value' ? v : at(v, child));
    let list = (isTree(value) ? Object.entries(value) : [])
      .filter((entry) => q.keep.every((keep) => keep(sortOf(entry))))
      .sort((a, b) => (by === 'key' ? 0 : compare(sortOf(a), sortOf(b))) || compareKeys(a[0], b[0]));
    if (q.first !== undefined) list = list.slice(0, q.first);
    if (q.last !== undefined) list = list.slice(-q.last);
    return snapshot(path, list.length > 0 ? Object.fromEntries(list) : undefined, list);
  };

  const query = (path: string, q: QueryState): MemoryQuery => {
    const keep = (test: (v: unknown) => boolean): MemoryQuery => query(path, { ...q, keep: [...q.keep, test] });
    return {
      once: async () => run(path, q),
      get: async () => run(path, q),
      orderByKey: () => query(path, { ...q, order: { by: 'key' } }),
      orderByChild: (sub) => query(path, { ...q, order: { by: 'child', path: sub } }),
      orderByValue: () => query(path, { ...q, order: { by: 'value' } }),
      equalTo: (wanted) => keep((v) => rank(v) === rank(wanted) && compare(v, wanted) === 0),
      startAt: (from) => keep((v) => compare(v, from) >= 0),
      startAfter: (from) => keep((v) => compare(v, from) > 0),
      endAt: (to) => keep((v) => compare(v, to) <= 0),
      endBefore: (to) => keep((v) => compare(v, to) < 0),
      limitToFirst: (n) => query(path, { ...q, first: n }),
      limitToLast: (n) => query(path, { ...q, last: n }),
    };
  };

  const ref = (path = ''): MemoryRef => {
    const keys = parts(path);
    const clean = keys.join('/');
    return {
      ...query(clean, { keep: [] }),
      key: keys.at(-1) ?? null,
      get parent() {
        return keys.length > 0 ? ref(keys.slice(0, -1).join('/')) : null;
      },
      get root() {
        return ref();
      },
      toString: () => `memory://club/${clean}`,
      child: (sub) => ref(`${clean}/${sub}`),
      push: (value) => {
        const added = ref(`${clean}/${pushKey()}`) as MemoryRef & { key: string };
        if (value === undefined) return added as ReturnType<MemoryRef['push']>;
        const written = added.set(value).then(() => ref(`${clean}/${added.key}`));
        return Object.assign(added, { then: written.then.bind(written), catch: written.catch.bind(written) }) as ReturnType<MemoryRef['push']>;
      },
      set: async (value) => write(clean, value),
      update: async (values) => {
        for (const [sub, v] of Object.entries(values)) write(`${clean}/${sub}`, v);
      },
      remove: async () => write(clean, null),
      transaction: async (change) => {
        const next = change(given(structuredClone(read(clean))));
        if (next === undefined) return { committed: false, snapshot: snapshot(clean, read(clean)) };
        write(clean, next);
        return { committed: true, snapshot: snapshot(clean, read(clean)) };
      },
    };
  };

  return { ref, read: (path) => (read(path) === undefined ? undefined : given(read(path))), version: () => version };
}
