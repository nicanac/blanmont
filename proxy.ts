import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken, isSessionAdmin, isSessionOwner, SESSION_COOKIE_NAME } from './app/lib/auth/session-token';
import { VIEW_AS_COOKIE_NAME, resolveEffectiveSession, verifyViewAsToken } from './app/lib/auth/view-as-token';
import { SITE_URL } from './app/constants/site';
import { PRACTICE_COOKIE, PRACTICE_PAGE_HEADER, readPass } from './app/lib/practice-club/token';
import { isCommitteeCoursePath } from './app/lib/brevet/paths';
import { allowedAdminSections } from './app/lib/auth/admin-access';
import { DASHBOARD, OWNER_ONLY, sectionForPath } from './app/constants/admin-sections';

function publicOrigin(request: NextRequest): string {
  const fwdHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = fwdHost || request.headers.get('host')?.trim() || '';
  if (!host || /^0\.0\.0\.0(:\d+)?$/.test(host)) return SITE_URL;
  const fwdProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = fwdProto === 'http' || fwdProto === 'https' ? fwdProto : isLocal ? 'http' : 'https';
  return `${proto}://${host}`;
}

/** A whole page asked by the browser itself (address bar, link, reload, download), not by the site's code. */
function isPageLoad(request: NextRequest): boolean {
  if (request.method !== 'GET' || request.headers.has('rsc')) return false;
  const mode = request.headers.get('sec-fetch-mode');
  return mode ? mode === 'navigate' : (request.headers.get('accept') ?? '').includes('text/html');
}

/**
 * Goes on to the page. While the officer holds a practice pass (docs/brevet.md), a back-office page opened as a whole
 * page shows the invented club; inside a tab, each request says for itself which club it is about.
 */
function enter(request: NextRequest, memberId: string, pathname: string): NextResponse {
  const pass = isPageLoad(request) && !isCommitteeCoursePath(pathname) ? readPass(request.cookies.get(PRACTICE_COOKIE)?.value) : null;
  if (pass?.memberId !== memberId) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set(PRACTICE_PAGE_HEADER, '1');
  return NextResponse.next({ request: { headers } });
}

// Runtime: Next 16 renamed middleware.ts to proxy.ts, and Proxy always runs on the Node.js runtime
// (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md), so it can read the
// RTDB access matrix with the Admin SDK; the 60 s matrix cache lives per proxy instance (admin-access.ts).
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  // Visitors (no session cookie) get the ISR-cached home; members and view-as admins keep the per-request one.
  if (pathname === '/') {
    const hasSession = request.cookies.has(SESSION_COOKIE_NAME) || request.cookies.has(VIEW_AS_COOKIE_NAME);
    return hasSession ? NextResponse.next() : NextResponse.rewrite(new URL('/accueil-visiteur', request.url));
  }
  const isApi = pathname === '/api/admin' || pathname.startsWith('/api/admin/');
  const isTraceEdit = /^\/traces\/[^/]+\/edit\/?$/.test(pathname);
  if (!isApi && !isTraceEdit && pathname !== '/admin' && !pathname.startsWith('/admin/')) {
    return NextResponse.next();
  }

  // « Voir en tant que… »: an admin's own view-as cookie swaps in the simulated member (or no session for a
  // simulated visitor), so the gates below answer exactly as they would for that member.
  const real = await verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  const viewAsToken = real ? request.cookies.get(VIEW_AS_COOKIE_NAME)?.value : undefined;
  const { effective: session } = resolveEffectiveSession(real, viewAsToken ? await verifyViewAsToken(viewAsToken) : null);
  if (!session) {
    if (isApi) {
      return NextResponse.json({ error: 'Non authentifié. Veuillez vous connecter.' }, { status: 401 });
    }
    const loginUrl = new URL('/login', publicOrigin(request));
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const target = isTraceEdit ? 'traces' : sectionForPath(pathname); // null = unknown path: denied
  const isAdmin = isSessionAdmin(session);
  const allowed = isAdmin ? [] : await allowedAdminSections(session);
  let permitted: boolean;
  if (target === OWNER_ONLY) {
    // Paramètres: its API is owner-only; admins may load the page, which shows « Réservé au propriétaire du site »
    // to non-owners (app/admin/settings/layout.tsx).
    permitted = isApi ? isSessionOwner(session) : isAdmin;
  } else {
    permitted = isAdmin || (target === DASHBOARD ? allowed.length > 0 : allowed.some((id) => id === target));
  }
  if (permitted) {
    return enter(request, session.id, pathname);
  }

  if (isApi) {
    return NextResponse.json({ error: 'Accès refusé. Droits administrateur requis.' }, { status: 403 });
  }
  return NextResponse.redirect(new URL(isAdmin || allowed.length > 0 ? '/admin?acces=refuse' : '/', publicOrigin(request)));
}

export const config = {
  matcher: ['/', '/admin/:path*', '/api/admin/:path*', '/traces/:id/edit'],
};
