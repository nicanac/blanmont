import { toast } from 'sonner';
import { unstable_isUnrecognizedActionError } from 'next/navigation';

/**
 * A page left open across a deploy still holds the previous build's Server Action ids. The new
 * server answers 404 + this header and the client throws "Server Action "…" was not found on the
 * server" (docs/pwa.md « Stale tabs and Server Actions »). Reloading is the only fix.
 */
export const ACTION_NOT_FOUND_HEADER = 'x-nextjs-action-not-found';

/** Shared with PwaRegistrar's « Nouvelle version disponible » toast, so the two never stack. */
export const UPDATE_TOAST_ID = 'pwa-update-available';

/** True when `err` is the error Next throws for a Server Action id the server no longer has. */
export function isStaleActionError(err: unknown): boolean {
  if (unstable_isUnrecognizedActionError(err)) return true;
  // Fallback on the text: the class check fails for an error rebuilt across a boundary.
  return err instanceof Error && /Server Action .* was not found on the server/.test(err.message);
}

/** Persistent toast asking the member to reload; their form stays on screen until they do. */
export function showStaleVersionToast(): void {
  toast.warning('Le site vient d’être mis à jour. Rechargez la page, puis recommencez.', {
    id: UPDATE_TOAST_ID,
    duration: Infinity,
    action: { label: 'Recharger', onClick: () => window.location.reload() },
  });
}
