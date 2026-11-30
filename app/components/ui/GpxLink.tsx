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
}

/**
 * The one way every public page offers a GPX file (#314): an outline button, the download icon and
 * « Télécharger le GPX » (« GPX » inside dense tables). Never red text. The visible label is always
 * contained in the accessible name (WCAG 2.5.3).
 */
export default function GpxLink({
  href,
  title = '',
  compact = false,
  size,
  className,
  ...props
}: GpxLinkProps): React.ReactElement {
  const label = compact ? 'GPX' : 'Télécharger le GPX';
  return (
    <a
      href={href}
      aria-label={traceDownloadLabel(title)}
      className={cn(buttonVariants({ variant: 'outline', size: size ?? (compact ? 'sm' : 'default') }), className)}
      {...props}
    >
      <ArrowDownTrayIcon className="size-4 shrink-0" aria-hidden="true" />
      {title ? `${label} · ${title}` : label}
    </a>
  );
}
