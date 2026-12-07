import { describe, it, expect, vi, afterEach } from 'vitest';
import { isSessionAdmin, isSessionOwner, signSessionToken, verifySessionToken } from '@/app/lib/auth/session-token';
import {
  VIEW_AS_MAX_AGE_SECONDS,
  resolveEffectiveSession,
  signViewAsToken,
  verifyViewAsToken,
  type SimulatedIdentity,
  type ViewAsPayload,
} from '@/app/lib/auth/view-as-token';
import { USERS, asSession } from './rbac-fixtures';

const identity = (id: string, role: string[], extra: Partial<SimulatedIdentity> = {}): SimulatedIdentity => ({
  id,
  name: id,
  email: null,
  role,
  isAdmin: false,
  ...extra,
});

const now = () => Math.floor(Date.now() / 1000);
const payload = (by: string, target: ViewAsPayload['target'], startedAt = now()): ViewAsPayload => ({
  v: 1,
  by,
  target,
  startedAt,
  exp: startedAt + VIEW_AS_MAX_AGE_SECONDS,
});
const asMember = (i: SimulatedIdentity): ViewAsPayload['target'] => ({ kind: 'member', identity: i });

describe('« Voir en tant que… » effective identity', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('ignores the cookie without a signed-in user', () => {
    const r = resolveEffectiveSession(null, payload('admin-1', { kind: 'visitor' }));
    expect(r).toEqual({ real: null, effective: null, simulation: null });
  });

  it('ignores the cookie of a non-admin, even one issued in their name', () => {
    for (const u of [USERS.member, USERS.tresorier, USERS.secretaire]) {
      const real = asSession(u);
      const r = resolveEffectiveSession(real, payload(u.id, asMember(identity('x', ['Admin'], { isAdmin: true }))));
      expect(r.effective).toBe(real);
      expect(r.simulation).toBeNull();
    }
  });

  it('ignores a cookie issued to another admin', () => {
    const real = asSession(USERS.admin);
    const r = resolveEffectiveSession(real, payload('someone-else', { kind: 'visitor' }));
    expect(r.effective).toBe(real);
    expect(r.simulation).toBeNull();
  });

  it('admin → member: the member’s rights, the real admin kept aside', () => {
    const real = asSession(USERS.admin);
    const r = resolveEffectiveSession(real, payload(real.id, asMember(identity('tres-1', ['Trésorier']))));
    expect(r.real).toBe(real);
    expect(r.effective).toMatchObject({ id: 'tres-1', role: ['Trésorier'], isAdmin: false, simulatedBy: { id: 'admin-1' } });
    expect(isSessionAdmin(r.effective)).toBe(false);
    expect(r.simulation).toMatchObject({ kind: 'member', target: { id: 'tres-1', role: ['Trésorier'] } });
  });

  it('admin → visitor: no session at all', () => {
    const real = asSession(USERS.admin);
    const r = resolveEffectiveSession(real, payload(real.id, { kind: 'visitor' }));
    expect(r.effective).toBeNull();
    expect(r.simulation).toMatchObject({ kind: 'visitor', target: null, by: { id: 'admin-1' } });
  });

  it('never escalates to owner: no verified login email, even as an owner-address member', () => {
    vi.stubEnv('OWNER_EMAILS', 'owner@example.test');
    const real = asSession(USERS.admin);
    const target = identity('owner-1', ['Admin'], { isAdmin: true, email: 'owner@example.test' });
    const r = resolveEffectiveSession(real, payload(real.id, asMember(target)));
    expect(r.effective?.verifiedEmail).toBeNull();
    expect(isSessionOwner(r.effective)).toBe(false);
  });

  it('the owner simulating keeps no owner rights either', () => {
    vi.stubEnv('OWNER_EMAILS', 'owner@example.test');
    const real = asSession(USERS.owner);
    expect(isSessionOwner(real)).toBe(true);
    const r = resolveEffectiveSession(real, payload(real.id, asMember(identity('adm-2', ['Admin'], { isAdmin: true }))));
    expect(isSessionAdmin(r.effective)).toBe(true);
    expect(isSessionOwner(r.effective)).toBe(false);
  });
});

describe('view-as cookie signature', () => {
  it('round-trips and rejects tampering', async () => {
    const token = await signViewAsToken({ by: 'admin-1', target: { kind: 'visitor' }, startedAt: now() });
    expect(await verifyViewAsToken(token)).toMatchObject({ by: 'admin-1', target: { kind: 'visitor' } });
    const [body, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), by: 'x' }))
      .toString('base64url');
    expect(await verifyViewAsToken(`${forged}.${sig}`)).toBeNull();
  });

  it('expires after its lifetime', async () => {
    const token = await signViewAsToken({ by: 'admin-1', target: { kind: 'visitor' }, startedAt: now() - VIEW_AS_MAX_AGE_SECONDS - 5 });
    expect(await verifyViewAsToken(token)).toBeNull();
  });

  it('is never accepted as a session, and a session is never accepted as a view-as cookie', async () => {
    const viewAs = await signViewAsToken({ by: 'admin-1', target: { kind: 'visitor' }, startedAt: now() });
    expect(await verifySessionToken(viewAs)).toBeNull();
    const session = await signSessionToken(USERS.admin);
    expect(await verifyViewAsToken(session)).toBeNull();
    expect(await verifySessionToken(session)).toMatchObject({ id: 'admin-1' });
  });
});
