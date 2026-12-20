import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as stravaCallbackRoute } from '@/app/api/auth/strava/callback/route';
import * as stravaLib from '@/app/lib/strava';

describe('Strava OAuth Callback API (/api/auth/strava/callback)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects to the add-trace page with error parameter if error is in query', async () => {
    const req = new NextRequest('http://localhost:3000/api/auth/strava/callback?error=access_denied');
    const res = await stravaCallbackRoute(req);

    expect(res.status).toBe(307); // NextResponse.redirect
    expect(res.headers.get('Location')).toContain('/admin/add-trace?error=access_denied');
  });

  it('redirects with no_code error when authorization code is missing', async () => {
    const req = new NextRequest('http://localhost:3000/api/auth/strava/callback');
    const res = await stravaCallbackRoute(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('Location')).toContain('/admin/add-trace?error=no_code');
  });

  it('rejects missing or mismatched OAuth state against CSRF', async () => {
    const missingStateReq = new NextRequest('http://localhost:3000/api/auth/strava/callback?code=auth-code-xyz');
    const res1 = await stravaCallbackRoute(missingStateReq);
    expect(res1.status).toBe(307);
    expect(res1.headers.get('Location')).toContain('/admin/add-trace?error=invalid_state');

    const mismatchReq = new NextRequest(
      'http://localhost:3000/api/auth/strava/callback?code=auth-code-xyz&state=attacker-state',
      { headers: { cookie: 'strava_oauth_state=victim-state' } }
    );
    const res2 = await stravaCallbackRoute(mismatchReq);
    expect(res2.status).toBe(307);
    expect(res2.headers.get('Location')).toContain('/admin/add-trace?error=invalid_state');
  });

  it('exchanges code for token and sets secure httpOnly cookie before redirecting', async () => {
    vi.spyOn(stravaLib, 'exchangeToken').mockResolvedValue({
      access_token: 'strava-access-token-123',
    } as any);

    const req = new NextRequest(
      'http://localhost:3000/api/auth/strava/callback?code=auth-code-xyz&state=valid-state',
      { headers: { cookie: 'strava_oauth_state=valid-state' } }
    );
    const res = await stravaCallbackRoute(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('Location')).toContain('/admin/add-trace');

    const cookieHeader = res.headers.get('set-cookie');
    expect(cookieHeader).toContain('strava_access_token=strava-access-token-123');
    expect(cookieHeader).toContain('Path=/');
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader?.toLowerCase()).toContain('samesite=lax');
  });

  it('redirects with token_exchange_failed when exchangeToken throws', async () => {
    vi.spyOn(stravaLib, 'exchangeToken').mockRejectedValue(new Error('Invalid grant'));

    const req = new NextRequest(
      'http://localhost:3000/api/auth/strava/callback?code=bad-code&state=valid-state',
      { headers: { cookie: 'strava_oauth_state=valid-state' } }
    );
    const res = await stravaCallbackRoute(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('Location')).toContain('/admin/add-trace?error=token_exchange_failed');
  });
});
