import React from 'react';
import Link from 'next/link';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { cn } from '@/app/utils/cn';

/** Full-bleed page of the auth screens: the night/day sheet of the territory behind one card. */
export function AuthShell({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div data-full-map className="relative flex min-h-[85vh] items-center justify-center overflow-hidden bg-paper px-4 py-12 text-ink dark:bg-night dark:text-white [--sheet:1700px] sm:px-6 sm:[--sheet:2400px] lg:px-8">
      <TerritoryMap
        labels={2}
        marker="hero"
        sheetClassName="w-(--sheet) left-[calc(50%-var(--sheet)/2)] top-[calc(50%-var(--sheet)/2)]"
        layersClassName="opacity-80"
      />
      {children}
    </div>
  );
}

/**
 * The one auth card: opaque raised paper (no map lettering behind the text) framed by the
 * neatline alone, flat, like the 404 card.
 */
export function AuthCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={cn('neatline space-y-6 bg-white p-7 dark:bg-night-2 sm:p-9', className)}>
      {children}
    </div>
  );
}

/** Title of every auth card: wide display uppercase, as in a cartouche. */
export function AuthTitle({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <h1
      lang="fr"
      className="text-balance font-wide text-2xl font-extrabold uppercase leading-[1.05] tracking-[0.01em] text-ink dark:text-white sm:text-3xl"
    >
      {children}
    </h1>
  );
}

const linkClass =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 px-2 text-xs font-semibold text-ink-2 transition-colors hover:text-ink dark:text-snow-2 dark:hover:text-white';

/** Text link of an auth card (44 px tall). */
export function AuthLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Link href={href} className={linkClass}>
      {children}
    </Link>
  );
}

/** Link back to the club's home under the card, on its own opaque paper chip (readable over the map). */
export function AuthHomeLink(): React.ReactElement {
  return (
    <div className="text-center">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-line bg-paper px-4 text-xs font-semibold text-ink-2 transition-colors hover:text-ink dark:border-night-line dark:bg-night dark:text-snow-2 dark:hover:text-white"
      >
        <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
        <span>Retour à l’accueil du club</span>
      </Link>
    </div>
  );
}

/** Button-looking-like-a-link inside an auth card (same 44 px target as {@link AuthLink}). */
export const authLinkButtonClass = linkClass;
