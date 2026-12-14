import React from 'react';
import Link from 'next/link';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import { formatReleaseDate } from '@/app/lib/changelog';

export interface VersionBadgeProps {
  /** Deployed version, without the "v" ("0.52.0"). */
  version: string;
  /** Release day of that version, ISO `YYYY-MM-DD`. */
  date: string | null;
  className?: string;
}

/**
 * The edition stamp of the sheet: the version of the site that is live, printed as a
 * small paper chip in the footer imprint. The red dot marks it as the live edition;
 * the chip opens the changelog (/nouveautes).
 */
export default function VersionBadge({
  version,
  date,
  className,
}: VersionBadgeProps): React.ReactElement {
  const released = date ? `, mise en ligne le ${formatReleaseDate(date)}` : '';

  return (
    <Link
      href="/nouveautes"
      // Starts with the visible « v0.52.0 » (WCAG 2.5.3 label in name).
      aria-label={`v${version}, version du site${released}. Voir les nouveautés`}
      title={`Version ${version}${released}`}
      className={cn(
        // The chip stays 11px tall; the pseudo-element gives it a 44px touch target.
        "group relative inline-flex rounded-full before:absolute before:-inset-x-1 before:-inset-y-3 before:content-['']",
        className
      )}
    >
      <Badge
        variant="paper"
        size="sm"
        className="normal-case tracking-[0.04em] text-ink-2 group-hover:border-ink group-hover:text-ink dark:text-snow-2 dark:group-hover:border-snow-3 dark:group-hover:text-snow"
      >
        <span
          className="mr-1.5 inline-block size-1.5 rounded-full bg-brand align-middle dark:bg-brand-soft"
          aria-hidden="true"
        />
        <span className="tabular-nums">v{version}</span>
      </Badge>
    </Link>
  );
}
