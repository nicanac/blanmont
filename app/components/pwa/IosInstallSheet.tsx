'use client';

import React, { forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { ArrowUpOnSquareIcon, PlusIcon } from '@heroicons/react/24/outline';

export interface IosInstallSheetHandle {
  open: () => void;
}

/**
 * iPhone / iPad how-to for « Installer l'app » (docs/pwa.md): iOS has no install API, so the app
 * is added from Safari's share sheet. Native modal <dialog>: the browser gives focus containment,
 * Esc / back gesture, focus return; `closedby="any"` adds tap-outside, with a pointer fallback for
 * Safari, which lacks `closedby` (same pattern as app/components/shop/ProductDialog.tsx).
 */
const IosInstallSheet = forwardRef<IosInstallSheetHandle>(function IosInstallSheet(_props, ref) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useImperativeHandle(ref, () => ({
    open: () => {
      const dialog = dialogRef.current;
      if (dialog && !dialog.open) dialog.showModal();
    },
  }));

  // Light dismiss where `closedby` is not supported (Safari): a press and a release outside the box close it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    const outside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const down = (e: PointerEvent): void => {
      pressedOutside = outside(e);
    };
    const up = (e: PointerEvent): void => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', down);
    dialog.addEventListener('pointerup', up);
    return () => {
      dialog.removeEventListener('pointerdown', down);
      dialog.removeEventListener('pointerup', up);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // closedby is not in React's types yet; the pointer fallback above covers Safari.
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-md border border-ink bg-paper p-0 text-left text-ink backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-ink/50 dark:border-night-line dark:bg-night-2 dark:text-snow"
    >
      <div className="space-y-5 p-6">
        <div className="border-b border-line pb-3 dark:border-night-line">
          <p className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-brand dark:text-brand-soft">
            iPhone · iPad
          </p>
          <h1 id={titleId} className="mt-1 font-semiwide text-xl font-extrabold uppercase leading-tight">
            Installer l’app Blanmont
          </h1>
        </div>

        <ol className="space-y-4 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
          <li className="flex items-start gap-3">
            <span className="font-narrow text-sm font-bold tabular-nums text-brand dark:text-brand-soft">1</span>
            <span>
              Dans Safari, touchez{' '}
              <span className="inline-flex items-center gap-1 font-semibold text-ink dark:text-snow">
                Partager
                <ArrowUpOnSquareIcon className="size-4 text-hydro" aria-hidden="true" />
              </span>{' '}
              dans la barre d’adresse ou en bas de l’écran.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="font-narrow text-sm font-bold tabular-nums text-brand dark:text-brand-soft">2</span>
            <span>
              Faites défiler et choisissez{' '}
              <span className="inline-flex items-center gap-1 font-semibold text-ink dark:text-snow">
                « Sur l’écran d’accueil »
                <PlusIcon className="size-4 rounded-sm border border-current" aria-hidden="true" />
              </span>
              .
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="font-narrow text-sm font-bold tabular-nums text-brand dark:text-brand-soft">3</span>
            <span>
              Touchez <span className="font-semibold text-ink dark:text-snow">« Ajouter »</span>. L’app s’ouvre
              ensuite depuis l’icône Blanmont, en plein écran.
            </span>
          </li>
        </ol>

        <form method="dialog" className="flex justify-end border-t border-line pt-4 dark:border-night-line">
          <button
            type="submit"
            autoFocus
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-sm bg-brand px-5 text-sm font-bold text-white transition-colors hover:bg-brand-vif dark:bg-brand-soft dark:text-night"
          >
            Compris
          </button>
        </form>
      </div>
    </dialog>
  );
});

export default IosInstallSheet;
