import React from 'react';
import Link from 'next/link';
import { FunnelIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import AnimatedContent from '../components/reactbits/AnimatedContent';

/** The static cards around the album plates: members-only notice, empty result, call for photos. */

export function MembersOnlyNotice(): React.ReactElement {
  return (
    <div className="relative corner-ticks flex flex-col items-start justify-between gap-4 rounded-sm border border-line bg-paper-2/60 p-5 sm:flex-row sm:items-center sm:p-6 dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)]">
      <div className="flex items-start gap-3.5 sm:items-center">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-ink text-ink dark:border-snow-3 dark:text-snow">
          <LockClosedIcon className="size-5 text-brand-vif" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-semiwide text-sm font-extrabold uppercase tracking-tight text-ink sm:text-base dark:text-snow">
            Archives photographiques réservées aux membres
          </h2>
          <p className="text-xs leading-relaxed text-ink-2 sm:text-sm dark:text-snow-2">
            Pour respecter le droit à l&apos;image du peloton, la plupart des photos et des albums de sorties sont réservés aux cyclistes connectés.
          </p>
        </div>
      </div>
      <Link
        href="/login?redirect=/galerie"
        className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-sm bg-brand px-4 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors hover:bg-brand-strong active:translate-y-px"
      >
        <LockClosedIcon className="size-3.5" aria-hidden="true" />
        <span>Connexion membre</span>
      </Link>
    </div>
  );
}

export function NoAlbumsFound({ onReset }: { onReset: () => void }): React.ReactElement {
  return (
    <div className="relative corner-ticks space-y-4 rounded-sm border border-line bg-paper-2/40 p-10 text-center sm:p-14 dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)]">
      <div className="stamp-in mx-auto flex h-12 w-12 items-center justify-center rounded-sm border border-ink text-ink dark:border-snow-3 dark:text-snow">
        <FunnelIcon className="size-6" aria-hidden="true" />
      </div>
      <div className="mx-auto max-w-md space-y-1.5">
        <h3 className="font-semiwide text-lg font-extrabold uppercase tracking-tight text-ink dark:text-snow">
          Aucun album ne correspond à votre recherche
        </h3>
        <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">
          Modifiez vos mots-clés ou sélectionnez une autre saison pour explorer les chroniques et recueils du club.
        </p>
      </div>
      <button
        type="button"
        onClick={onReset}
        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-sm bg-brand px-5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors hover:bg-brand-strong active:translate-y-px"
      >
        Voir tous les albums
      </button>
    </div>
  );
}

/** Community contribution (Fiche de transmission). */
export function SendPhotosCard(): React.ReactElement {
  return (
    <AnimatedContent distance={28} duration={0.7} threshold={0.1}>
      <section
        aria-label="Transmettre des photographies"
        className="relative corner-ticks flex flex-col items-start justify-between gap-6 rounded-sm border border-line bg-paper-2/60 p-6 sm:flex-row sm:items-center sm:p-8 dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)]"
      >
        <div className="space-y-1.5">
          <h3 className="font-semiwide text-lg font-extrabold uppercase tracking-tight text-ink dark:text-snow">
            Vous avez immortalisé une sortie du peloton ?
          </h3>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-2 dark:text-snow-2">
            Partagez vos photos avec le club : écrivez au comité, avec un lien vers vos photos si vous en avez un. Les
            clichés sélectionnés enrichiront les archives officielles de la saison et seront mis à l&apos;honneur sur les
            chroniques du CC Saint-Martin Blanmont.
          </p>
        </div>
        {/* The contact form, not a `mailto:`: the club has no confirmed mailbox, and it takes no attachments. */}
        <Link
          href="/contact"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-sm bg-brand px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-white shadow-2xs transition-colors hover:bg-brand-strong active:translate-y-px"
        >
          Transmettre des photos
        </Link>
      </section>
    </AnimatedContent>
  );
}
