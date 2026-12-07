/**
 * A tiny in-memory stand-in for the Admin RTDB, with only what the messaging store uses: push
 * keys, multi-path `update` (with `ServerValue.increment`), `once('value')` and
 * `orderByKey().limitToLast(n)`. Used in mock mode (no Firebase configured: local dev) and by the
 * messaging tests, so both run the same code as production.
 */

type Tree = Record<string, unknown>;

export interface MemorySnapshot {
  key: string | null;
  exists(): boolean;
  val(): unknown;
  forEach(cb: (child: { key: string; val(): unknown }) => unknown): boolean;
}

export interface MemoryRef {
  push(): { key: string };
  once(event?: 'value'): Promise<MemorySnapshot>;
  update(values: Record<string, unknown>): Promise<void>;
  orderByKey(): { limitToLast(n: number): { once(event?: 'value'): Promise<MemorySnapshot> } };
}

export interface MemoryRtdb {
  ref(path?: string): MemoryRef;
  /** The raw tree, for tests. */
  read(path: string): unknown;
}

const PUSH_CHARS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';

export function createMemoryRtdb(): MemoryRtdb {
  const root: Tree = {};
  let seq = 0;
  const parts = (path: string): string[] => path.split('/').filter(Boolean);
  const read = (path: string): unknown =>
    parts(path).reduce<unknown>((node, key) => (node as Tree | undefined)?.[key], root);

  const write = (path: string, value: unknown): void => {
    const keys = parts(path);
    let node = root;
    for (const key of keys.slice(0, -1)) node = (node[key] ??= {}) as Tree;
    const last = keys[keys.length - 1];
    const sv = (value as { '.sv'?: { increment?: number } } | null)?.['.sv'];
    node[last] = sv?.increment !== undefined ? (Number(node[last]) || 0) + sv.increment : structuredClone(value);
  };

  const snapshot = (key: string | null, value: unknown, entries?: [string, unknown][]): MemorySnapshot => ({
    key,
    exists: () => value != null,
    val: () => (value == null ? null : structuredClone(value)),
    forEach: (cb) => {
      for (const [k, v] of entries ?? Object.entries((value as Tree) ?? {})) cb({ key: k, val: () => structuredClone(v) });
      return false;
    },
  });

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

  const ref = (path = ''): MemoryRef => ({
    push: () => ({ key: pushKey() }),
    once: async () => snapshot(parts(path).at(-1) ?? null, read(path)),
    update: async (values) => {
      for (const [sub, v] of Object.entries(values)) write(path ? `${path}/${sub}` : sub, v);
    },
    orderByKey: () => ({
      limitToLast: (n: number) => ({
        once: async () => {
          const value = read(path) as Tree | undefined;
          const entries = Object.entries(value ?? {})
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .slice(-n);
          return snapshot(parts(path).at(-1) ?? null, value, entries);
        },
      }),
    }),
  });

  return { ref, read };
}
