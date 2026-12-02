'use client';

import React from 'react';
import Link from 'next/link';
import { WrenchScrewdriverIcon } from '@heroicons/react/24/outline';
import { useIsStandalone } from '@/app/hooks/useIsStandalone';
import { loginUrlFor } from '@/app/lib/auth/safe-redirect';
import { cn } from '@/app/utils/cn';

/** Where the member picks and orders the blocks of « Mon tableau » (docs/pwa.md). */
export const CUSTOMIZE_DASHBOARD_HREF = '/profile#mon-tableau';

const LABEL = 'Personnaliser mon tableau';

/**
 * Header entry of the installed app, next to the theme switch: a tool icon that leads to the
 * « Mon tableau de bord » settings. A guest is sent through the login first and lands on the
 * same settings. Hidden in a browser tab, where the dashboard does not exist.
 * Same footprint as ThemeToggle's `icon` variant so the two read as one pair.
 */
export default function CustomizeDashboardLink({
  isAuthenticated,
  className,
}: {
  isAuthenticated: boolean;
  className?: string;
}): React.ReactElement | null {
  const isApp = useIsStandalone();
  if (!isApp) return null;

  return (
    <Link
      href={isAuthenticated ? CUSTOMIZE_DASHBOARD_HREF : loginUrlFor(CUSTOMIZE_DASHBOARD_HREF)}
      title={LABEL}
      aria-label={LABEL}
      className={cn(
        'group inline-flex size-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line bg-white text-ink transition-colors duration-200 hover:border-ink/40 focus:outline-none focus-visible:outline-2 active:translate-y-px sm:min-h-[40px] sm:min-w-[40px] dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow-3',
        className
      )}
    >
      <WrenchScrewdriverIcon
        className="h-[18px] w-[18px] text-ink-2 transition-transform duration-500 ease-(--ease-plot) group-hover:-rotate-12 group-hover:text-ink dark:text-snow-2 dark:group-hover:text-snow"
        aria-hidden="true"
      />
    </Link>
  );
}
