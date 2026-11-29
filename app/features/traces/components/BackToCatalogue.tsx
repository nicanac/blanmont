'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';

/** sessionStorage key holding the catalogue's last query string (filters, sort, view). */
export const CATALOGUE_QUERY_KEY = 'traces:catalogue-query';

function readSavedQuery(): string {
  try {
    const saved = window.sessionStorage.getItem(CATALOGUE_QUERY_KEY) ?? '';
    return /^[\w\-=&%+.~]*$/.test(saved) ? saved : '';
  } catch {
    return '';
  }
}

const noSubscribe = (): (() => void) => () => {};

/** « Tous les parcours », back to the catalogue with the filters the member left it with. */
export default function BackToCatalogue(): React.ReactElement {
  const query = useSyncExternalStore(noSubscribe, readSavedQuery, () => '');
  return (
    <Link
      href={query ? `/traces?${query}` : '/traces'}
      className="inline-flex min-h-11 items-center gap-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-2 transition-colors hover:text-ink dark:text-snow-2 dark:hover:text-snow"
    >
      <ArrowLeftIcon className="size-4" aria-hidden="true" />
      Tous les parcours
    </Link>
  );
}
