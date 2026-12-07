/**
 * Admin « Voir en tant que… » (view as): the signed cookie and the pure resolution of the effective identity.
 * Web Crypto only, like session-token.ts: proxy.ts, route handlers and server actions all resolve through here.
 *
 * Rules (spec: docs/admin-rbac.md, « Simulation »):
 * - The view-as cookie is honoured ONLY when the real session (ccb_session) is an admin AND the cookie was issued to
 *   that same admin. Anyone else's cookie is ignored, on every request.
 * - The simulated session never carries owner rights: its verified login email is always empty, so Paramètres
 *   (owner-only) stays closed while simulating, whoever is simulated. Owner accounts cannot be picked at all.
 * - Simulating a visitor resolves to no session at all.
 */
import {
  isSessionAdmin,
  signPayload,
  verifyPayload,
  type SessionUser,
} from './session-token';

export const VIEW_AS_COOKIE_NAME = 'ccb_view_as';
/** Non-httpOnly hint so the browser knows to ask for the banner; never trusted by the server. */
export const VIEW_AS_FLAG_COOKIE_NAME = 'ccb_view_as_on';
/** Answer of an allowed save while simulating (client-safe copy; simulation-guard.ts throws it). */
export const SIMULATION_DRY_RUN_MESSAGE = 'Simulation : rien n’a été enregistré.';
export const VIEW_AS_MAX_AGE_SECONDS = 60 * 60 * 2; // 2 hours
const VIEW_AS_PURPOSE = 'view-as:';

/** The member snapshot a simulation runs as: what their own ccb_session would carry if they logged in now. */
export interface SimulatedIdentity {
  id: string;
  name: string;
  email: string | null;
  role: string[];
  photoUrl?: string;
  /** Admin by role or ADMIN_EMAILS (checkIsAdmin), never by OWNER_EMAILS. */
  isAdmin: boolean;
}

export type ViewAsTarget = { kind: 'member'; identity: SimulatedIdentity } | { kind: 'visitor' };

export interface ViewAsPayload {
  v: 1;
  /** Id of the real admin the cookie was issued to. */
  by: string;
  target: ViewAsTarget;
  /** Epoch seconds. */
  startedAt: number;
  exp: number;
}

/** What the banner and the logs need to know about the running simulation. */
export interface SimulationInfo {
  by: { id: string; name: string };
  kind: 'member' | 'visitor';
  target: { id: string; name: string; role: string[] } | null;
  startedAt: number;
}

export interface EffectiveIdentity {
  /** The signed-in user (ccb_session), unchanged. */
  real: SessionUser | null;
  /** Whose rights apply to this request: the real user, or the simulated member, or null (visitor). */
  effective: SessionUser | null;
  simulation: SimulationInfo | null;
}

export async function signViewAsToken(payload: Omit<ViewAsPayload, 'v' | 'exp'>): Promise<string> {
  return signPayload(VIEW_AS_PURPOSE, { ...payload, v: 1, exp: payload.startedAt + VIEW_AS_MAX_AGE_SECONDS });
}

export async function verifyViewAsToken(token: string | undefined | null): Promise<ViewAsPayload | null> {
  const payload = await verifyPayload<ViewAsPayload>(VIEW_AS_PURPOSE, token);
  if (!payload || payload.v !== 1 || typeof payload.by !== 'string') return null;
  if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
  const t = payload.target;
  if (t?.kind === 'visitor') return payload;
  if (t?.kind === 'member' && typeof t.identity?.id === 'string' && Array.isArray(t.identity.role)) return payload;
  return null;
}

/** The session a simulated member gets: their snapshot, the real session's lifetime, and never owner rights. */
export function simulatedSession(identity: SimulatedIdentity, real: SessionUser): SessionUser {
  return {
    id: identity.id,
    name: identity.name,
    email: identity.email,
    role: [...identity.role],
    photoUrl: identity.photoUrl,
    isAdmin: identity.isAdmin === true,
    verifiedEmail: null, // owner rights never transfer (isSessionOwner needs a verified login email)
    simulatedBy: { id: real.id, name: real.name },
    iat: real.iat,
    exp: real.exp,
  };
}

/**
 * Resolves whose rights apply. The view-as cookie counts only for a real admin it was issued to;
 * in every other case the real session applies, as if the cookie were absent.
 */
export function resolveEffectiveSession(real: SessionUser | null, viewAs: ViewAsPayload | null): EffectiveIdentity {
  if (!real || !viewAs || viewAs.by !== real.id || !isSessionAdmin(real)) {
    return { real, effective: real, simulation: null };
  }
  const base = { by: { id: real.id, name: real.name }, startedAt: viewAs.startedAt };
  if (viewAs.target.kind === 'visitor') {
    return { real, effective: null, simulation: { ...base, kind: 'visitor', target: null } };
  }
  const { identity } = viewAs.target;
  return {
    real,
    effective: simulatedSession(identity, real),
    simulation: { ...base, kind: 'member', target: { id: identity.id, name: identity.name, role: [...identity.role] } },
  };
}
