/**
 * Validates a post-login redirect target (`/login?redirect=...`).
 * Only same-origin relative paths are accepted; anything else (absolute URLs, protocol-relative
 * `//host`, backslash tricks, control characters) falls back, so the login page can never be used
 * as an open redirect.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback;
  // Must be a path: one leading slash, not `//host` nor `/\host` (browsers treat `\` as `/`).
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return fallback;
  // Reject backslashes and control characters (tab/newline are stripped by URL parsers, hiding a `//`).
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return fallback;
  // Final guard: resolving against a dummy origin must stay on that origin.
  try {
    const base = 'https://blanmont.invalid';
    if (new URL(raw, base).origin !== base) return fallback;
  } catch {
    return fallback;
  }
  return raw;
}

/** Query parameter of the login URL for a member coming back from Firebase's « choose your password » page. */
export const PASSWORD_CHOSEN_PARAM = 'motdepasse';

/** Login URL printed in the password e-mail: says the password is chosen, and keeps the page wanted. */
export function loginUrlAfterPassword(target: string): string {
  const params = new URLSearchParams({ [PASSWORD_CHOSEN_PARAM]: 'choisi' });
  if (target !== '/') params.set('redirect', target);
  return `/login?${params.toString()}`;
}

/**
 * Where to go after choosing a password, from the `continueUrl` Firebase hands back to
 * /auth/action (our own login URL, see loginContinueUrl). Only its `redirect` path is used, never
 * its host: the value comes from the address bar.
 */
export function redirectFromContinueUrl(continueUrl: string | null | undefined): string {
  if (!continueUrl) return '/';
  try {
    const url = new URL(continueUrl);
    return url.pathname === '/login' ? safeRedirectPath(url.searchParams.get('redirect')) : '/';
  } catch {
    return '/';
  }
}

/** Pages a visitor does not need to come back to: the login starts from there and ends at home. */
const NO_WAY_BACK = ['/login', '/auth', '/rejoindre', '/affiliation'];

/** Login URL for a « Se connecter » of the header or the menu: back to the page being read. */
export function loginUrlFrom(pathname: string | null | undefined): string {
  const path = pathname || '/';
  if (path === '/' || NO_WAY_BACK.some((p) => path === p || path.startsWith(`${p}/`))) return '/login';
  return loginUrlFor(path);
}

/** Builds the login URL that brings the visitor back to `target` after signing in. */
export function loginUrlFor(target: string): string {
  return `/login?redirect=${encodeURIComponent(safeRedirectPath(target))}`;
}
