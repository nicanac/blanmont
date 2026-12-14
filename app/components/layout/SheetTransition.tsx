'use client';

import React, { ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Route change on the sheet: the header and its navigation stay printed (they carry their own
 * `site-header` view-transition name), the old page lifts away and the new one slides in from the
 * right, like the next sheet of the map series laid on top. CSS lives in `app/globals.css`
 * (`.sheet-turn`), switched off under `prefers-reduced-motion`.
 *
 * Keyed by pathname so React mounts a new boundary per route: enter and exit only fire on a
 * remount, a persistent layout boundary would never animate. `default="none"` keeps Suspense
 * reveals and in-page updates still, so only navigations move.
 */
export default function SheetTransition({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const pathname = usePathname();

  return (
    <ViewTransition key={pathname} enter="sheet-turn" exit="sheet-turn" default="none">
      <div data-slot="sheet-transition">{children}</div>
    </ViewTransition>
  );
}
