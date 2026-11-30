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

/** Builds the login URL that brings the visitor back to `target` after signing in. */
export function loginUrlFor(target: string): string {
  return `/login?redirect=${encodeURIComponent(safeRedirectPath(target))}`;
}
