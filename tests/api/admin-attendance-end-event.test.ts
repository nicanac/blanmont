import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const { sendEventEndMail, recordActivity } = vi.hoisted(() => ({
  sendEventEndMail: vi.fn(),
  recordActivity: vi.fn(),
}));
vi.mock('@/app/lib/event-end-mail-server', () => ({ sendEventEndMail }));
vi.mock('@/app/lib/logging/activityLogger', () => ({ recordActivity }));
vi.mock('@/app/lib/firebase/members', () => ({ getMembers: vi.fn() }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsForRide: vi.fn() }));

import { POST } from '@/app/api/admin/attendance/route';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as adminModule from '@/app/lib/firebase/admin';

const post = (body: Record<string, unknown>) =>
  POST(
    new NextRequest('http://localhost:3000/api/admin/attendance', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('Pointage Express: "Terminer la sortie" (action end-event)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: true,
      user: { id: 'cap-1', name: 'Capitaine', email: 'cap@club.be', isAdmin: false },
    } as any);
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({} as any);
    recordActivity.mockResolvedValue(undefined);
  });

  it('is refused without the Pointage Express section', async () => {
    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    } as any);

    expect((await post({ eventId: 'sat', action: 'end-event' })).status).toBe(403);
    expect(sendEventEndMail).not.toHaveBeenCalled();
  });

  it('rejects an event id that is not a record id', async () => {
    expect((await post({ eventId: '../attendance', action: 'end-event' })).status).toBe(400);
    expect(sendEventEndMail).not.toHaveBeenCalled();
  });

  it('sends the email in the captain\'s name and logs it', async () => {
    sendEventEndMail.mockResolvedValue({ status: 'sent', recipients: 3, riders: 12, missing: 2 });
    const res = await post({ eventId: 'sat', action: 'end-event' });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, status: 'sent', recipients: 3, riders: 12, missing: 2 });
    expect(sendEventEndMail).toHaveBeenCalledWith({}, 'sat', { by: 'Capitaine', force: false });
    expect(recordActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin:event_end_mail_sent',
        metadata: expect.objectContaining({ eventId: 'sat', recipients: 3, riders: 12 }),
      })
    );
  });

  it('passes force to resend', async () => {
    sendEventEndMail.mockResolvedValue({ status: 'sent', recipients: 3, riders: 12, missing: 0 });
    await post({ eventId: 'sat', action: 'end-event', force: true });

    expect(sendEventEndMail).toHaveBeenCalledWith({}, 'sat', { by: 'Capitaine', force: true });
  });

  it.each([
    [{ status: 'already-sent', at: '2026-12-05T18:00:00Z' }, 409],
    [{ status: 'nothing-to-check' }, 200],
    [{ status: 'not-found' }, 404],
    [{ status: 'no-recipient' }, 422],
    [{ status: 'not-configured' }, 503],
    [{ status: 'failed', error: 'down' }, 502],
  ])('maps %j to HTTP %i without logging a send', async (outcome, status) => {
    sendEventEndMail.mockResolvedValue(outcome);
    const res = await post({ eventId: 'sat', action: 'end-event' });

    expect(res.status).toBe(status);
    expect((await res.json()).success).toBe(false);
    expect(recordActivity).not.toHaveBeenCalled();
  });
});
