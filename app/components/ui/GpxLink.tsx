import * as React from 'react';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { traceDownloadLabel } from '@/app/lib/ride-traces';
import { cn } from '@/app/utils/cn';

export interface GpxLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'children' | 'href' | 'title'> {
  href: string;
  /** Group or distance when a ride has several traces ("GR1", "110 km"); printed after the label. */
  title?: string;
  /** Dense lists and tables only: prints "GPX" instead of "Télécharger le GPX". The accessible name stays whole. */
  compact?: boolean;
  size?: 'default' | 'sm' | 'lg';
  /**
   * `text`: icon + label as a quiet link, for rows that already read as a table (home cover groups),
   * matching the « GPX » of the season timetable. Keeps a 44 px tall hit area. Default: outline button.
   */
  variant?: 'button' | 'text';
}

/**
 * The one way every public page offers a GPX file (#314): an outline button, the download icon and
 * « Télécharger le GPX » (« GPX » inside dense tables), or `variant="text"` in table-like rows. Never red text. The visible label is always
 * contained in the accessible name (WCAG 2.5.3).
 */
export default function GpxLink({
  href,
  title = '',
  compact = false,
  size,
  variant = 'button',
  className,
  ...props
}: GpxLinkProps): React.ReactElement {
  const label = compact ? 'GPX' : 'Télécharger le GPX';
  return (
    <a
      href={href}
      aria-label={traceDownloadLabel(title)}
      className={cn(
        variant === 'text'
          ? // Same ink, weight and icon as the timetable's « GPX » (SeasonTimetable); underline on hover only.
            'inline-flex min-h-11 items-center gap-1 rounded-sm px-1 text-xs font-semibold tabular-nums text-ink-2 underline-offset-4 transition-colors hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:min-h-10 dark:text-snow-2 dark:hover:text-snow'
          : buttonVariants({ variant: 'outline', size: size ?? (compact ? 'sm' : 'default') }),
        className,
      )}
      {...props}
    >
      <ArrowDownTrayIcon className={variant === 'text' ? 'size-3 shrink-0' : 'size-4 shrink-0'} aria-hidden="true" />
      {title ? `${label} · ${title}` : label}
    </a>
  );
}
