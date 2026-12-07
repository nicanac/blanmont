'use client';

import React, { useEffect, useState } from 'react';
import { EyeIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { getViewAsStateAction, stopViewAsAction, type ViewAsState } from '@/app/actions/view-as';
import { SIMULATION_DRY_RUN_MESSAGE, VIEW_AS_FLAG_COOKIE_NAME } from '@/app/lib/auth/view-as-token';
import { buttonVariants } from '@/app/components/ui/Button';

const hasFlagCookie = (): boolean =>
  document.cookie.split(';').some((part) => part.trim().startsWith(`${VIEW_AS_FLAG_COOKIE_NAME}=`));

/**
 * « Voir en tant que… » strip, on every page (public and admin) while an admin simulates someone.
 * The browser only asks the server when the hint cookie is present; the server says whether the simulation counts.
 * Fixed to the bottom of the viewport (the site header and admin top bar are sticky at the top), one row on desktop.
 */
export default function ViewAsBanner(): React.ReactElement | null {
  const [state, setState] = useState<ViewAsState | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!hasFlagCookie()) return;
    let alive = true;
    getViewAsStateAction()
      .then((s) => alive && setState(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Most /api routes answer a generic 500 on the dry-run error, and production hides a thrown server action's
  // message: while simulating, a failed write says why (nothing is ever persisted either way).
  useEffect(() => {
    if (!state) return;
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const response = await original(input, init);
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
      // Server actions: production hides a thrown action's message, the action request still fails with a 5xx.
      const isAction = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).has('next-action');
      const isWrite = method !== 'GET' && method !== 'HEAD' && url.origin === window.location.origin;
      if (isWrite && (isAction || url.pathname.startsWith('/api/')) && response.status >= 500) {
        toast.info(SIMULATION_DRY_RUN_MESSAGE, { id: 'simulation-dry-run' });
      }
      return response;
    };
    return () => {
      window.fetch = original;
    };
  }, [state]);

  if (!state) return null;

  const leave = async (): Promise<void> => {
    setLeaving(true);
    try {
      const { redirectTo } = await stopViewAsAction();
      // Full load: the header, menus and admin rail re-read the real session.
      window.location.assign(redirectTo);
    } catch {
      setLeaving(false);
    }
  };

  const who = state.kind === 'visitor' ? 'visiteur non connecté' : state.targetName;

  return (
    <>
      {/* Keeps the page's last lines (footer, save bars) above the fixed strip. */}
      <div aria-hidden="true" className="h-16" />
      <aside
        id="ccb-view-as"
        aria-label="Simulation en cours"
        className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-ambre bg-paper dark:bg-night-2"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-x-3 px-4 py-2 sm:gap-x-4 sm:px-6 sm:py-2.5">
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-ambre/40 bg-ambre/15 px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-wider text-ambre-ink sm:inline-flex dark:text-ambre">
            <EyeIcon className="h-4 w-4" aria-hidden="true" />
            Simulation
          </span>
          <p className="min-w-0 flex-1 text-xs leading-snug text-ink dark:text-snow">
            <span className="font-bold text-ambre-ink sm:hidden dark:text-ambre">Simulation · </span>
            <span className="hidden sm:inline">Vous voyez le site en tant que </span>
            <strong className="font-bold">{who}</strong>
            {state.targetRoles ? <span className="text-ink-3 dark:text-snow-3"> · {state.targetRoles}</span> : null}.{' '}
            <span className="text-ink-2 dark:text-snow-2">
              <span className="hidden lg:inline">Ses droits s’appliquent partout ; les enregistrements sont simulés, </span>
              <span className="lg:hidden">Enregistrements simulés : </span>
              rien n’est sauvegardé.
            </span>
          </p>
          <button
            type="button"
            onClick={leave}
            disabled={leaving}
            aria-label="Quitter la simulation"
            className={buttonVariants({ variant: 'admin-secondary', size: 'sm', className: 'shrink-0' })}
          >
            {leaving ? (
              'Retour…'
            ) : (
              // One span: the button's flex gap must not split « Quitter la simulation ».
              <span>
                Quitter<span className="hidden sm:inline"> la simulation</span>
              </span>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
