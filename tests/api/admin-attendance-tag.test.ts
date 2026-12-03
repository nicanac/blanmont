import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { POST } from '@/app/api/admin/attendance/route';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as adminModule from '@/app/lib/firebase/admin';
import { signMemberTag } from '@/app/lib/pointage-tag-server';

// A local test value, not a real key.
const SECRET = 'test-secret-0123456789-abcdefghijklmnopqrstuvwxyz';

function addRequest(extra: Record<string, unknown>, memberId = 'mem-1'): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/attendance', {
    method: 'POST',
    body: JSON.stringify({
      eventId: 'ev-123',
      isoDate: '2026-05-16',
      memberId,
      name: 'Alice',
      group: 'A',
      action: 'add',
      ...extra,
    }),
  });
}

describe('POST /api/admin/attendance, tick from a scanned tag', () => {
  let refMock: ReturnType<typeof vi.fn>;
  /** Paths under attendance/ that were opened: the epoch read on members/ is not a write. */
  const attendanceWrites = (): string[] => refMock.mock.calls.map((c) => String(c[0])).filter((p) => p.startsWith('attendance/'));
  /** Gives the member a badge epoch, as stored in members/{id}/tagEpoch. */
  const withEpoch = (epoch: number): void => {
    refMock.mockImplementation((path: string) => ({
      set: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
      once: vi.fn().mockResolvedValue({ exists: () => path.endsWith('tagEpoch'), val: () => (path.endsWith('tagEpoch') ? epoch : null) }),
    }));
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('POINTAGE_TAG_SECRET', SECRET);
    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: true,
      user: { id: 'admin-1', isAdmin: true },
    } as never);
    refMock = vi.fn().mockImplementation(() => ({
      set: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
      once: vi.fn().mockResolvedValue({ exists: () => false, val: () => null }),
    }));
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as never);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('ticks the member when the tag signature is genuine', async () => {
    const res = await POST(addRequest({ source: 'tag', tagSig: signMemberTag('mem-1', SECRET) }));
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
    expect(refMock).toHaveBeenCalledWith('attendance/ev-123/members/mem-1');
  });

  it('refuses a signature made for another member, and writes nothing', async () => {
    const res = await POST(addRequest({ source: 'tag', tagSig: signMemberTag('mem-2', SECRET) }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('tag-invalid');
    expect(attendanceWrites()).toEqual([]);
  });

  it('refuses a tag without signature', async () => {
    const res = await POST(addRequest({ source: 'tag' }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('tag-invalid');
    expect(attendanceWrites()).toEqual([]);
  });

  it('fails closed when the server has no key: even a signature made elsewhere is refused', async () => {
    vi.stubEnv('POINTAGE_TAG_SECRET', '');
    const res = await POST(addRequest({ source: 'tag', tagSig: signMemberTag('mem-1', SECRET) }));
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('tag-not-configured');
    expect(attendanceWrites()).toEqual([]);
  });

  it('keeps a manual tick unchanged: no signature needed, with or without a key', async () => {
    const withKey = await POST(addRequest({}));
    expect(withKey.status).toBe(200);

    vi.stubEnv('POINTAGE_TAG_SECRET', '');
    const withoutKey = await POST(addRequest({}));
    expect(withoutKey.status).toBe(200);
  });

  it('does not check a signature on a removal', async () => {
    const req = new NextRequest('http://localhost:3000/api/admin/attendance', {
      method: 'POST',
      body: JSON.stringify({ eventId: 'ev-123', isoDate: '2026-05-16', memberId: 'mem-1', action: 'remove', source: 'tag' }),
    });
    expect((await POST(req)).status).toBe(200);
  });

  it('still needs the captain session', async () => {
    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    } as never);
    const res = await POST(addRequest({ source: 'tag', tagSig: signMemberTag('mem-1', SECRET) }));
    expect(res.status).toBe(401);
    expect(attendanceWrites()).toEqual([]);
  });

  it('refuses a tag written before the member revoked their badges', async () => {
    withEpoch(1);
    const res = await POST(addRequest({ source: 'tag', tagSig: signMemberTag('mem-1', SECRET) }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('tag-invalid');
    expect(attendanceWrites()).toEqual([]);
  });

  it('accepts the new tag of a member whose badges were revoked, and refuses the one of another epoch', async () => {
    withEpoch(2);
    const fresh = await POST(addRequest({ source: 'tag', tagSig: signMemberTag('mem-1', SECRET, 2) }));
    expect(fresh.status).toBe(200);
    const stale = await POST(addRequest({ source: 'tag', tagSig: signMemberTag('mem-1', SECRET, 1) }));
    expect(stale.status).toBe(403);
  });
});
