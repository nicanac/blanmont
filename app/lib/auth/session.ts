import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { User, Member } from '@/app/types';
import { checkIsAdmin } from '@/app/utils/auth';
import { avatarUrlOrDefault } from '@/app/lib/avatar';
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  isSessionAdmin,
  isSessionOwner,
  isOwnerEmail,
  type SessionUser,
} from './session-token';
import { isSessionRevoked } from './session-epoch';
import {
  VIEW_AS_COOKIE_NAME,
  VIEW_AS_FLAG_COOKIE_NAME,
  resolveEffectiveSession,
  verifyViewAsToken,
  type EffectiveIdentity,
  type SimulatedIdentity,
} from './view-as-token';

export {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  isSessionAdmin,
  isSessionOwner,
  type SessionUser,
};

/**
 * What a member's session carries: normalised roles, avatar, and the admin flag from roles / ADMIN_EMAILS.
 * Owner rights are not decided here (they need the verified login email, see setSessionCookie).
 */
export function sessionIdentityFor(member: Member | User): SimulatedIdentity {
  const roles = Array.isArray(member.role)
    ? member.role
    : member.role
      ? [member.role]
      : ['Member'];

  const memberAvatars = member as { photoUrl?: string; avatarUrl?: string };

  const normalizedUser: User = {
    id: member.id,
    username: member.email || member.name,
    name: member.name,
    email: member.email || undefined,
    role: roles,
    avatarUrl: avatarUrlOrDefault(memberAvatars.photoUrl || memberAvatars.avatarUrl),
  };

  return {
    id: normalizedUser.id,
    name: normalizedUser.name,
    email: normalizedUser.email || null,
    role: roles,
    photoUrl: normalizedUser.avatarUrl,
    isAdmin: checkIsAdmin(normalizedUser),
  };
}

/**
 * Creates and sets the HttpOnly session cookie on the server.
 * `verifiedEmail` comes from the verified Firebase ID token of this login (see validateUser), never from the member record.
 * A new login ends any « Voir en tant que… » simulation of this browser.
 */
export async function setSessionCookie(
  member: Member | User,
  verifiedEmail: string | null = null
): Promise<SessionUser> {
  const identity = sessionIdentityFor(member);

  const sessionData: Omit<SessionUser, 'iat' | 'exp'> = {
    ...identity,
    // The site owner is also an admin.
    isAdmin: identity.isAdmin || isOwnerEmail(verifiedEmail),
    verifiedEmail,
  };

  const token = await signSessionToken(sessionData);
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  cookieStore.delete(VIEW_AS_COOKIE_NAME);
  cookieStore.delete(VIEW_AS_FLAG_COOKIE_NAME);

  return {
    ...sessionData,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
}

/**
 * Clears the session cookie (and any « Voir en tant que… » simulation).
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(VIEW_AS_COOKIE_NAME);
  cookieStore.delete(VIEW_AS_FLAG_COOKIE_NAME);
}

async function identityFrom(realToken: string | undefined, viewAsToken: string | undefined): Promise<EffectiveIdentity> {
  let real = await verifySessionToken(realToken);
  // A role change, a password reset or a deletion moved the member's session epoch past this token (session-epoch.ts).
  if (real && (await isSessionRevoked(real))) real = null;
  // The view-as cookie is only read for a signed-in user; resolveEffectiveSession decides whether it counts.
  const viewAs = real && viewAsToken ? await verifyViewAsToken(viewAsToken) : null;
  return resolveEffectiveSession(real, viewAs);
}

/** Real user, effective user (simulated or not) and the running simulation, from the request cookies. */
export async function getEffectiveIdentity(): Promise<EffectiveIdentity> {
  const cookieStore = await cookies();
  return identityFrom(cookieStore.get(SESSION_COOKIE_NAME)?.value, cookieStore.get(VIEW_AS_COOKIE_NAME)?.value);
}

/**
 * The session whose rights apply (for Server Actions & Server Components): the signed-in user, or, while an admin
 * simulates someone (« Voir en tant que… »), the simulated member (null for a simulated visitor).
 * Every guard below resolves through here, so a simulation is enforced exactly like a real login.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  return (await getEffectiveIdentity()).effective;
}

/** The signed-in user, ignoring any simulation. Only for the simulation itself (start, stop, banner). */
export async function getRealSessionUser(): Promise<SessionUser | null> {
  return (await getEffectiveIdentity()).real;
}

/**
 * Retrieves the effective session user from a NextRequest object (for API Route Handlers & Middleware).
 */
export async function getSessionUserFromRequest(request: NextRequest): Promise<SessionUser | null> {
  const viewAs = request.cookies.get(VIEW_AS_COOKIE_NAME)?.value;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    // Also check Authorization header Bearer token if present
    const authHeader = request.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      return (await identityFrom(authHeader.substring(7), viewAs)).effective;
    }
    return null;
  }
  return (await identityFrom(token, viewAs)).effective;
}

/**
 * Requires admin privileges for API route handlers.
 * Returns { authorized: true, user } if authorized, or { authorized: false, response } with 401/403.
 */
export async function verifyAdminRequest(
  request: NextRequest
): Promise<{ authorized: true; user: SessionUser } | { authorized: false; response: NextResponse }> {
  const session = await getSessionUserFromRequest(request);

  if (!session) {
    // Lazily record security alert without blocking response
    import('../logging/activityLogger').then(({ recordActivity }) => {
      import('../logging/ipAnonymizer').then(({ extractClientIp }) => {
        recordActivity({
          category: 'security',
          action: 'security:unauthorized_admin_api',
          title: `Accès non authentifié bloqué sur ${request.nextUrl.pathname}`,
          severity: 'security',
          user: { isAuthenticated: false },
          context: {
            path: request.nextUrl.pathname,
            ip: extractClientIp(request.headers),
          },
        }).catch(() => {});
      });
    }).catch(() => {});

    return {
      authorized: false,
      response: NextResponse.json(
        { error: 'Non authentifié. Veuillez vous connecter.' },
        { status: 401 }
      ),
    };
  }

  if (!isSessionAdmin(session)) {
    import('../logging/activityLogger').then(({ recordActivity }) => {
      import('../logging/ipAnonymizer').then(({ extractClientIp }) => {
        recordActivity({
          category: 'security',
          action: 'security:forbidden_admin_api',
          title: `Accès admin interdit pour ${session.name}`,
          severity: 'security',
          user: {
            isAuthenticated: true,
            userId: session.id,
            userName: session.name,
            userEmail: session.email,
            role: session.role,
          },
          context: {
            path: request.nextUrl.pathname,
            ip: extractClientIp(request.headers),
          },
        }).catch(() => {});
      });
    }).catch(() => {});

    return {
      authorized: false,
      response: NextResponse.json(
        { error: 'Accès refusé. Droits administrateur requis.' },
        { status: 403 }
      ),
    };
  }

  return {
    authorized: true,
    user: session,
  };
}

/**
 * Requires admin privileges for Server Actions and Server Components.
 * Throws an Error if unauthorized.
 */
export async function requireAdminSession(): Promise<SessionUser> {
  const session = await getSessionUser();
  if (!session) {
    throw new Error('Non authentifié. Veuillez vous connecter.');
  }
  if (!isSessionAdmin(session)) {
    throw new Error('Accès refusé. Droits administrateur requis.');
  }
  return session;
}

/** Owner-only (Paramètres) guard for Server Actions. Throws like requireAdminSession. */
export async function requireOwnerSession(): Promise<SessionUser> {
  const session = await requireAdminSession();
  if (!isSessionOwner(session)) {
    throw new Error('Accès refusé. Réservé au propriétaire du site.');
  }
  return session;
}

/** Owner-only (Paramètres) guard for API route handlers: 401/403 like verifyAdminRequest. */
export async function verifyOwnerRequest(
  request: NextRequest
): Promise<{ authorized: true; user: SessionUser } | { authorized: false; response: NextResponse }> {
  const check = await verifyAdminRequest(request);
  if (!check.authorized || isSessionOwner(check.user)) return check;
  return {
    authorized: false,
    response: NextResponse.json(
      { error: 'Accès refusé. Réservé au propriétaire du site.' },
      { status: 403 }
    ),
  };
}
