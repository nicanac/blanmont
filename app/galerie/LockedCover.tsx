import React from 'react';
import { LockClosedIcon } from '@heroicons/react/24/outline';

/**
 * Stands in for the cover of an album whose photos stay with the members: the server sends no
 * address for it, so there is no picture to load.
 */
export default function LockedCover(): React.ReactElement {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-paper-2 text-ink-3 dark:bg-night-3 dark:text-snow-3">
      <LockClosedIcon className="size-7" aria-hidden="true" />
      <span className="font-narrow text-xs font-bold uppercase tracking-[0.06em]">Photos réservées aux membres</span>
    </div>
  );
}
