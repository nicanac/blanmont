import { describe, it, expect, vi, beforeEach } from 'vitest';
import { signSessionToken } from '@/app/lib/auth/session-token';
import { signViewAsToken, VIEW_AS_COOKIE_NAME } from '@/app/lib/auth/view-as-token';
import {
  SIMULATION_DRY_RUN_MESSAGE,
  SimulationDryRunError,
  installAuthGuard,
  installReferenceGuard,
  isSimulatingRequest,
  withSimulationWritesAllowed,
} from '@/app/lib/auth/simulation-guard';
import { USERS, type TestUser } from './rbac-fixtures';

const jar = vi.hoisted(() => ({ cookies: new Map<string, string>(), headers: new Map<string, string>() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.cookies.has(name) ? { value: jar.cookies.get(name) } : undefined),
  }),
  headers: async () => new Headers([...jar.headers]),
}));

async function as(real: TestUser | null, viewAsFor?: string): Promise<void> {
  jar.cookies.clear();
  jar.headers.clear();
  if (real) jar.cookies.set('ccb_session', await signSessionToken(real));
  if (viewAsFor) {
    jar.cookies.set(
      VIEW_AS_COOKIE_NAME,
      await signViewAsToken({ by: viewAsFor, target: { kind: 'visitor' }, startedAt: Math.floor(Date.now() / 1000) })
    );
  }
}

/** Stand-in for firebase-admin's compat Reference: the same write method names. */
function makeReferenceClass() {
  const store = { set: vi.fn(), update: vi.fn(), remove: vi.fn(), transaction: vi.fn() };
  let n = 0;
  class Ref {
    constructor(public path: string) {}
    async set(v: unknown) {
      store.set(this.path, v);
    }
    async update(v: unknown) {
      store.update(this.path, v);
    }
    async remove() {
      store.remove(this.path);
    }
    async transaction(fn: (v: unknown) => unknown) {
      store.transaction(this.path, fn(null));
    }
    async once() {
      return { val: () => 'read-ok' };
    }
    get key() {
      return this.path.split('/').pop();
    }
    child(key: string) {
      return new Ref(`${this.path}/${key}`);
    }
    push(value?: unknown) {
      const child = new Ref(`${this.path}/k${++n}`) as Ref & { then?: unknown; catch?: unknown };
      if (value !== undefined) store.set(child.path, value); // like the modular push: not through Ref.set
      return child;
    }
  }
  installReferenceGuard(Ref.prototype);
  return { Ref, store };
}

describe('simulation dry-run guard', () => {
  beforeEach(() => {
    jar.cookies.clear();
    jar.headers.clear();
  });

  it('detects simulation when the admin session arrives via Authorization: Bearer alongside ccb_view_as', async () => {
    jar.cookies.set(
      VIEW_AS_COOKIE_NAME,
      await signViewAsToken({ by: USERS.admin.id, target: { kind: 'visitor' }, startedAt: Math.floor(Date.now() / 1000) })
    );
    jar.headers.set('Authorization', `Bearer ${await signSessionToken(USERS.admin)}`);
    expect(await isSimulatingRequest()).toBe(true);
    const { Ref, store } = makeReferenceClass();
    await expect(new Ref('members/x').set(1)).rejects.toBeInstanceOf(SimulationDryRunError);
    expect(store.set).not.toHaveBeenCalled();
  });

  it('is off without a view-as cookie, for a non-admin, and for a cookie issued to someone else', async () => {
    await as(null);
    expect(await isSimulatingRequest()).toBe(false);
    await as(USERS.admin);
    expect(await isSimulatingRequest()).toBe(false);
    await as(USERS.tresorier, USERS.tresorier.id);
    expect(await isSimulatingRequest()).toBe(false);
    await as(USERS.admin, 'other-admin');
    expect(await isSimulatingRequest()).toBe(false);
    await as(USERS.admin, USERS.admin.id);
    expect(await isSimulatingRequest()).toBe(true);
  });

  it('lets reads and writes through when nobody simulates', async () => {
    await as(USERS.admin);
    const { Ref, store } = makeReferenceClass();
    await new Ref('a').set(1);
    await new Ref('a').update({ b: 1 });
    await new Ref('a').remove();
    const pushed = new Ref('list').push({ x: 1 });
    expect(pushed.key).toBe('k1');
    await pushed;
    expect(store.set).toHaveBeenCalledTimes(2);
    expect(store.update).toHaveBeenCalledOnce();
    expect(store.remove).toHaveBeenCalledOnce();
  });

  it('refuses every write while simulating, reads still work', async () => {
    await as(USERS.admin, USERS.admin.id);
    const { Ref, store } = makeReferenceClass();
    const ref = new Ref('members/x');
    expect((await ref.once()).val()).toBe('read-ok');
    await expect(ref.set(1)).rejects.toThrow(SIMULATION_DRY_RUN_MESSAGE);
    await expect(ref.update({ a: 1 })).rejects.toBeInstanceOf(SimulationDryRunError);
    await expect(ref.remove()).rejects.toBeInstanceOf(SimulationDryRunError);
    await expect(ref.transaction(() => 1)).rejects.toBeInstanceOf(SimulationDryRunError);
    const pushed = new Ref('list').push({ x: 1 });
    expect(typeof pushed.key).toBe('string'); // the key stays synchronous
    await expect(pushed).rejects.toBeInstanceOf(SimulationDryRunError);
    // push() without a value only makes a key: allowed.
    expect(new Ref('list').push().key).toMatch(/^k/);
    expect(store.set).not.toHaveBeenCalled();
    expect(store.update).not.toHaveBeenCalled();
    expect(store.remove).not.toHaveBeenCalled();
    expect(store.transaction).not.toHaveBeenCalled();
  });

  it('lets the simulation’s own audit line through', async () => {
    await as(USERS.admin, USERS.admin.id);
    const { Ref, store } = makeReferenceClass();
    await withSimulationWritesAllowed(() => new Ref('activity-logs/x').set({ ok: true }));
    expect(store.set).toHaveBeenCalledWith('activity-logs/x', { ok: true });
  });

  it('guards Firebase Admin Auth writes', async () => {
    const auth = { createUser: vi.fn(async () => ({ uid: 'u' })), getUser: vi.fn(async () => ({ uid: 'u' })) };
    installAuthGuard(auth);
    await as(USERS.admin, USERS.admin.id);
    await expect(auth.createUser()).rejects.toBeInstanceOf(SimulationDryRunError);
    expect(await auth.getUser()).toEqual({ uid: 'u' });
    await as(USERS.admin);
    expect(await auth.createUser()).toEqual({ uid: 'u' });
  });
});

describe('simulation dry-run guard on the real firebase-admin Reference', () => {
  it('patches the SDK prototype: a simulated write is refused before any network call', async () => {
    const { initializeApp, deleteApp } = await import('firebase-admin/app');
    const { getDatabase } = await import('firebase-admin/database');
    const app = initializeApp({ databaseURL: 'https://guard-test.firebaseio.com', projectId: 'guard-test' }, 'guard-test');
    try {
      const db = getDatabase(app);
      installReferenceGuard(Object.getPrototypeOf(db.ref()));
      await as(USERS.admin, USERS.admin.id);
      const ref = db.ref('members/x');
      await expect(ref.set({ a: 1 })).rejects.toBeInstanceOf(SimulationDryRunError);
      await expect(ref.child('y').update({ b: 1 })).rejects.toBeInstanceOf(SimulationDryRunError);
      await expect(ref.remove()).rejects.toBeInstanceOf(SimulationDryRunError);
      await expect(ref.transaction(() => 1)).rejects.toBeInstanceOf(SimulationDryRunError);
      const pushed = db.ref('list').push({ x: 1 });
      expect(typeof pushed.key).toBe('string');
      await expect(pushed).rejects.toBeInstanceOf(SimulationDryRunError);
    } finally {
      await deleteApp(app);
    }
  });
});
