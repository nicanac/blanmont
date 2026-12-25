/**
 * Dry-run guard of « Voir en tant que… »: while an admin simulates someone, every server write is refused with
 * SimulationDryRunError, after the simulated member's rights were checked (a refusal looks exactly real; an allowed
 * save answers « Simulation : rien n'a été enregistré » and persists nothing).
 *
 * Central by design, not per action: the guard is installed on the Admin SDK's Reference prototype (RTDB is written
 * only by the server: database.rules.json allows no client write) and on the Admin Auth writes; the other outbound
 * side effects (mail, push, Cloudinary, Storage, GitHub) call assertNotSimulating() in their shared sender.
 *
 * Server-only (node:async_hooks). Outside a request (scripts, cron without cookies) there is no simulation.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { PRACTICE_PAGE_HEADER, PRACTICE_TAB_HEADER } from '../practice-club/token';
import { SESSION_COOKIE_NAME, verifySessionToken } from './session-token';
import {
  SIMULATION_DRY_RUN_MESSAGE,
  VIEW_AS_COOKIE_NAME,
  resolveEffectiveSession,
  verifyViewAsToken,
} from './view-as-token';

export { SIMULATION_DRY_RUN_MESSAGE };

export class SimulationDryRunError extends Error {
  readonly code = 'SIMULATION_DRY_RUN';
  constructor() {
    super(SIMULATION_DRY_RUN_MESSAGE);
    this.name = 'SimulationDryRunError';
  }
}

export function isSimulationDryRunError(error: unknown): error is SimulationDryRunError {
  return error instanceof SimulationDryRunError || (error as { code?: unknown } | null)?.code === 'SIMULATION_DRY_RUN';
}

/** Scopes where writes go through even while simulating: only the simulation's own start/stop log. */
const allowWrites = new AsyncLocalStorage<true>();

export function withSimulationWritesAllowed<T>(fn: () => Promise<T>): Promise<T> {
  return allowWrites.run(true, fn);
}

/** True when the current request runs an honoured simulation (real admin + their own valid view-as cookie). */
export async function isSimulatingRequest(): Promise<boolean> {
  if (allowWrites.getStore()) return false;
  let viewAsToken: string | undefined;
  let sessionToken: string | undefined;
  try {
    const nextHeaders = await import('next/headers');
    const store = await nextHeaders.cookies();
    viewAsToken = store.get(VIEW_AS_COOKIE_NAME)?.value;
    if (!viewAsToken) return false; // fast path: no simulation cookie, nothing to verify
    sessionToken = store.get(SESSION_COOKIE_NAME)?.value;
    if (!sessionToken && typeof nextHeaders.headers === 'function') {
      try {
        const hdrs = await nextHeaders.headers();
        const authHeader = hdrs.get('Authorization');
        if (authHeader?.startsWith('Bearer ')) {
          sessionToken = authHeader.substring(7);
        }
      } catch {
        // headers() unavailable in this request/test mock; keep cookie-only token lookup
      }
    }
  } catch {
    return false; // outside a request scope (script, unstable_cache, after()): no simulation
  }
  const real = await verifySessionToken(sessionToken);
  if (!real) return false;
  return resolveEffectiveSession(real, await verifyViewAsToken(viewAsToken)).simulation !== null;
}

/** True for a tab or a page of a back-office practice (docs/brevet.md), read through the public API of Next. */
async function isPracticeRequest(): Promise<boolean> {
  try {
    const { headers } = await import('next/headers');
    const sent = await headers();
    return Boolean(sent.get(PRACTICE_TAB_HEADER)) || sent.get(PRACTICE_PAGE_HEADER) === '1';
  } catch {
    return false;
  }
}

/** Throws SimulationDryRunError while simulating. Call it before any outbound side effect that is not an RTDB write. */
export async function assertNotSimulating(): Promise<void> {
  // A practice never gets here with the real database or a real sender: this is the last lock, not the first.
  if ((await isPracticeRequest()) || (await isSimulatingRequest())) throw new SimulationDryRunError();
}

const GUARDED = Symbol.for('ccb.simulationGuard');

/** RTDB Reference writes. push(value) writes through the modular SDK, so it is wrapped separately. */
const REFERENCE_WRITES = ['set', 'update', 'remove', 'transaction', 'setWithPriority', 'setPriority'] as const;

type Fn = (...args: unknown[]) => unknown;
type Patchable = Record<string | symbol, unknown>;

/**
 * Installs the dry-run guard on a Reference prototype (firebase-admin's compat Reference). Idempotent.
 * Write methods first await the guard, then run unchanged; push(value) keeps returning its key synchronously.
 */
export function installReferenceGuard(proto: object): void {
  const target = proto as Patchable;
  if (target[GUARDED]) return;
  for (const name of REFERENCE_WRITES) {
    const original = target[name];
    if (typeof original !== 'function') continue;
    target[name] = function guarded(this: unknown, ...args: unknown[]) {
      return assertNotSimulating().then(() => (original as Fn).apply(this, args));
    };
  }
  const originalPush = target.push;
  if (typeof originalPush === 'function') {
    target.push = function guardedPush(this: Patchable, ...args: unknown[]) {
      const [value, onComplete] = args;
      // push() without a value only generates a key: no write.
      if (value === undefined) return (originalPush as Fn).apply(this, args);
      const ref = (originalPush as Fn).call(this) as Patchable & { key: string; set: (v: unknown) => Promise<unknown> };
      // ref.set is the guarded set above. Resolve with a plain (non-thenable) child, like the SDK does: resolving
      // with `ref` itself, which is thenable, would never settle.
      const promise = ref.set(value).then(() => (this.child as Fn).call(this, ref.key));
      if (typeof onComplete === 'function') {
        promise.then(() => (onComplete as Fn)(null), (error) => (onComplete as Fn)(error));
      }
      ref.then = promise.then.bind(promise);
      ref.catch = promise.catch.bind(promise);
      return ref;
    };
  }
  Object.defineProperty(target, GUARDED, { value: true });
}

/** Firebase Admin Auth writes (accounts, passwords, claims, e-mail links). */
const AUTH_WRITES = [
  'createUser',
  'updateUser',
  'deleteUser',
  'deleteUsers',
  'importUsers',
  'setCustomUserClaims',
  'revokeRefreshTokens',
  'generatePasswordResetLink',
  'generateEmailVerificationLink',
  'generateSignInWithEmailLink',
  'generateVerifyAndChangeEmailLink',
] as const;

/** Installs the dry-run guard on one Firebase Admin Auth instance. Idempotent. */
export function installAuthGuard(auth: object): void {
  const target = auth as Patchable;
  if (target[GUARDED]) return;
  for (const name of AUTH_WRITES) {
    const original = target[name];
    if (typeof original !== 'function') continue;
    target[name] = function guarded(this: unknown, ...args: unknown[]) {
      return assertNotSimulating().then(() => (original as Fn).apply(this, args));
    };
  }
  Object.defineProperty(target, GUARDED, { value: true });
}
