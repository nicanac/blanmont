import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  requireSectionAccess: vi.fn(),
  recordActivity: vi.fn(),
  getBadgeStatus: vi.fn(),
  getBadgeTargetMember: vi.fn(),
  markBadgeIssued: vi.fn(),
  revokeBadge: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/lib/auth/session', async () => {
  const actual = await vi.importActual<typeof import('@/app/lib/auth/session')>('@/app/lib/auth/session');
  return { ...actual, getSessionUser: m.getSessionUser };
});
vi.mock('@/app/lib/auth/admin-access', () => ({ requireSectionAccess: m.requireSectionAccess }));
vi.mock('@/app/lib/logging/activityLogger', () => ({ recordActivity: m.recordActivity }));
vi.mock('@/app/lib/badge', () => ({
  getBadgeStatus: m.getBadgeStatus,
  getBadgeTargetMember: m.getBadgeTargetMember,
  markBadgeIssued: m.markBadgeIssued,
  revokeBadge: m.revokeBadge,
}));

import { getBadgeInfoAction, markBadgeIssuedAction, revokeBadgeAction } from '@/app/actions/badge';
import { signMemberTag } from '@/app/lib/pointage-tag-server';

const SECRET = 'test-secret-0123456789-abcdefghijklmnopqrstuvwxyz';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('POINTAGE_TAG_SECRET', SECRET);
  m.getSessionUser.mockResolvedValue({ id: 'm1', name: 'Julie', role: ['Member'] });
  m.requireSectionAccess.mockResolvedValue({ id: 'cap1', name: 'Capitaine', role: ['Capitaine de Route'] });
  m.recordActivity.mockResolvedValue('log');
  m.getBadgeStatus.mockResolvedValue({ epoch: 1, issuedAt: null });
  m.getBadgeTargetMember.mockResolvedValue({ role: ['Member'], email: 'm2@example.test' });
  m.markBadgeIssued.mockResolvedValue(true);
  m.revokeBadge.mockResolvedValue(2);
});

describe('own badge', () => {
  it('needs a session', async () => {
    m.getSessionUser.mockResolvedValue(null);
    expect(await getBadgeInfoAction()).toMatchObject({ success: false });
    expect(await revokeBadgeAction()).toMatchObject({ success: false });
    expect(m.revokeBadge).not.toHaveBeenCalled();
  });

  it('returns the signature of the current epoch, without the members section', async () => {
    const res = await getBadgeInfoAction();
    expect(res).toEqual({ success: true, badge: { memberId: 'm1', sig: signMemberTag('m1', SECRET, 1), epoch: 1, issuedAt: null } });
    expect(m.requireSectionAccess).not.toHaveBeenCalled();
  });

  it('treats an explicit own id like no id', async () => {
    await getBadgeInfoAction('m1');
    expect(m.requireSectionAccess).not.toHaveBeenCalled();
  });

  it('revokes, logs and hands back the new signature', async () => {
    const res = await revokeBadgeAction();
    expect(m.revokeBadge).toHaveBeenCalledWith('m1');
    expect(res).toMatchObject({ success: true, badge: { epoch: 2, sig: signMemberTag('m1', SECRET, 2), issuedAt: null } });
    expect(m.recordActivity).toHaveBeenCalledWith(expect.objectContaining({ action: 'admin:badge_revoked' }));
  });

  it('marks a written tag as issued, refusing a stale epoch', async () => {
    expect(await markBadgeIssuedAction(1)).toEqual({ success: true });
    expect(m.markBadgeIssued).toHaveBeenCalledWith('m1', 1);
    m.markBadgeIssued.mockResolvedValue(false);
    expect(await markBadgeIssuedAction(0)).toMatchObject({ success: false });
  });

  it('rejects an epoch that is not a non-negative integer', async () => {
    for (const bad of [-1, 1.5, '1', null, undefined]) expect(await markBadgeIssuedAction(bad)).toMatchObject({ success: false });
    expect(m.markBadgeIssued).not.toHaveBeenCalled();
  });

  it('reports an unknown member', async () => {
    m.getBadgeStatus.mockResolvedValue(null);
    expect(await getBadgeInfoAction()).toMatchObject({ success: false });
    m.revokeBadge.mockResolvedValue(null);
    expect(await revokeBadgeAction()).toMatchObject({ success: false });
  });

  it('gives no signature when the server has no key', async () => {
    vi.stubEnv('POINTAGE_TAG_SECRET', '');
    expect(await getBadgeInfoAction()).toMatchObject({ success: true, badge: { sig: null } });
  });
});

describe("another member's badge", () => {
  it('is reached only through the members section', async () => {
    m.requireSectionAccess.mockRejectedValue(new Error('Accès refusé.'));
    await expect(getBadgeInfoAction('m2')).rejects.toThrow('Accès refusé.');
    await expect(revokeBadgeAction('m2')).rejects.toThrow('Accès refusé.');
    await expect(markBadgeIssuedAction(0, 'm2')).rejects.toThrow('Accès refusé.');
    expect(m.requireSectionAccess).toHaveBeenCalledWith('members');
    expect(m.revokeBadge).not.toHaveBeenCalled();
  });

  it('lets a captain write and revoke, logged under the captain', async () => {
    await getBadgeInfoAction('m2');
    expect(m.getBadgeStatus).toHaveBeenCalledWith('m2');
    await revokeBadgeAction('m2');
    expect(m.revokeBadge).toHaveBeenCalledWith('m2');
    expect(m.recordActivity).toHaveBeenCalledWith(expect.objectContaining({ user: expect.objectContaining({ userId: 'cap1' }), metadata: expect.objectContaining({ memberId: 'm2' }) }));
  });

  it('rejects an id that is not a record id before any guard or write', async () => {
    expect(await getBadgeInfoAction('a/b')).toMatchObject({ success: false });
    expect(m.requireSectionAccess).not.toHaveBeenCalled();
  });

  it('prevents officers from reading/revoking admin badges and non-owners from managing owner badges', async () => {
    m.getBadgeTargetMember.mockResolvedValue({ role: ['Admin'], email: 'admin@example.test' });
    expect(await getBadgeInfoAction('adm1')).toMatchObject({ success: false, error: expect.stringMatching(/administrateur/) });
    expect(await revokeBadgeAction('adm1')).toMatchObject({ success: false });
    expect(m.revokeBadge).not.toHaveBeenCalled();

    vi.stubEnv('OWNER_EMAILS', 'owner@example.test');
    m.requireSectionAccess.mockResolvedValue({ id: 'adm2', name: 'Admin', role: ['Admin'], isAdmin: true, verifiedEmail: 'adm2@example.test' });
    m.getBadgeTargetMember.mockResolvedValue({ role: ['Admin'], email: 'owner@example.test' });
    expect(await revokeBadgeAction('own1')).toMatchObject({ success: false, error: expect.stringMatching(/propriétaire/) });
    expect(m.revokeBadge).not.toHaveBeenCalled();
  });
});
