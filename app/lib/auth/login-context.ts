import { safeRedirectPath } from './safe-redirect';

/** Why the visitor is asked to sign in, by the page they came from (`/login?redirect=<path>`). */
const CONTEXT_BY_PATH: Record<string, string> = {
  '/checkout': 'Connectez-vous pour finaliser votre commande.',
  '/saturday-ride': 'Connectez-vous pour voter le parcours de samedi.',
  '/sondage': 'Connectez-vous pour répondre au sondage du week-end.',
  '/mon-tableau': 'Connectez-vous pour retrouver votre tableau.',
  '/profile': 'Connectez-vous pour accéder à votre profil.',
  '/profile/pass': 'Connectez-vous pour afficher votre pass membre.',
  '/profile/commandes': 'Connectez-vous pour suivre vos commandes.',
};

/**
 * One sentence for the login card when the visitor was sent here from another page, or null
 * when there is no (safe) redirect target. A page without its own sentence gets a generic one.
 */
export function loginContextLine(redirect: string | null | undefined): string | null {
  const target = safeRedirectPath(redirect, '');
  if (!target || target === '/') return null;
  const path = target.split(/[?#]/)[0].replace(/\/$/, '') || '/';
  return CONTEXT_BY_PATH[path] ?? 'Connectez-vous : vous reviendrez ensuite sur cette page.';
}
