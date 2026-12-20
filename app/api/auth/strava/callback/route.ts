import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { exchangeToken } from '../../../../lib/strava';

const OAUTH_STATE_COOKIE = 'strava_oauth_state';

function isValidOAuthState(expected: string | undefined, received: string | null): boolean {
    if (!expected || !received) return false;
    const expectedBuf = Buffer.from(expected, 'utf8');
    const receivedBuf = Buffer.from(received, 'utf8');
    return expectedBuf.length === receivedBuf.length && crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get('code');
    const error = searchParams.get('error');
    const receivedState = searchParams.get('state');
    const expectedState = request.cookies.get(OAUTH_STATE_COOKIE)?.value;

    if (error) {
        const res = NextResponse.redirect(new URL('/admin/add-trace?error=' + encodeURIComponent(error), request.url));
        res.cookies.delete(OAUTH_STATE_COOKIE);
        return res;
    }

    if (!code) {
        const res = NextResponse.redirect(new URL('/admin/add-trace?error=no_code', request.url));
        res.cookies.delete(OAUTH_STATE_COOKIE);
        return res;
    }

    if (!isValidOAuthState(expectedState, receivedState)) {
        const res = NextResponse.redirect(new URL('/admin/add-trace?error=invalid_state', request.url));
        res.cookies.delete(OAUTH_STATE_COOKIE);
        return res;
    }

    try {
        const data = await exchangeToken(code);
        const { access_token: accessToken } = data;

        const response = NextResponse.redirect(new URL('/admin/add-trace', request.url));
        response.cookies.delete(OAUTH_STATE_COOKIE);
        response.cookies.set('strava_access_token', accessToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 3600 * 6,
        });

        return response;
    } catch (err) {
        console.error('Strava Auth Error', err);
        const res = NextResponse.redirect(new URL('/admin/add-trace?error=token_exchange_failed', request.url));
        res.cookies.delete(OAUTH_STATE_COOKIE);
        return res;
    }
}
