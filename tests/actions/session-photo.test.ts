import { describe, it, expect, vi, beforeEach } from 'vitest';

// The member record is the source of truth for the photo; the session cookie only a fallback.
const photoRef = { once: vi.fn() };
const ref = vi.fn(() => photoRef);
vi.mock('@/app/lib/firebase/admin', () => ({ getAdminDatabase: () => ({ ref }) }));

import { getCurrentSessionUserAction } from '@/app/actions/auth';
import * as sessionModule from '@/app/lib/auth/session';

const session = {
  id: 'member-1',
  name: 'Membre',
  email: 'm@blanmont.be',
  role: ['Member'],
  photoUrl: 'https://res.cloudinary.com/x/image/upload/v1/profiles/old.jpg',
  isAdmin: false,
  iat: 0,
  exp: 0,
};

describe('getCurrentSessionUserAction photo', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    ref.mockClear();
    photoRef.once.mockReset();
  });

  it('returns null without a session and never reads the database', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue(null);
    expect(await getCurrentSessionUserAction()).toBeNull();
    expect(ref).not.toHaveBeenCalled();
  });

  it('replaces the photo frozen in the cookie with the one on the member record', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue({ ...session });
    const fresh = 'https://res.cloudinary.com/x/image/upload/v2/profiles/new.jpg';
    photoRef.once.mockResolvedValue({ val: () => fresh });

    const result = await getCurrentSessionUserAction();
    expect(ref).toHaveBeenCalledWith('members/member-1/photoUrl');
    expect(result?.photoUrl).toBe(fresh);
  });

  it('keeps the cookie photo when the record has none', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue({ ...session });
    photoRef.once.mockResolvedValue({ val: () => null });
    expect((await getCurrentSessionUserAction())?.photoUrl).toBe(session.photoUrl);
  });

  it('keeps the cookie photo when the database fails', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue({ ...session });
    photoRef.once.mockRejectedValue(new Error('offline'));
    expect((await getCurrentSessionUserAction())?.photoUrl).toBe(session.photoUrl);
  });
});
