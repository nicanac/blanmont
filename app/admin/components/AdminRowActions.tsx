import React from 'react';
import Link from 'next/link';
import { ArrowTopRightOnSquareIcon, EyeIcon, PencilIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';

/**
 * The one row-action pattern of every admin list: square hairline icon buttons, ink, with a French
 * aria-label naming the row (« Modifier « Titre » »). Route red is not used on rows: the delete
 * button (AdminDeleteButton) only tints on hover. Icons live inside the components, so server pages
 * can use them.
 */
export const adminRowActionClass = cn(
  buttonVariants({ variant: 'admin-secondary', size: 'icon' }),
  'text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow'
);

export function AdminRowActions({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}): React.ReactElement {
  return <div className={cn('flex items-center justify-end gap-1.5', className)}>{children}</div>;
}

interface RowLinkProps {
  href: string;
  /** Name of the row (« Sortie du 28 novembre »): the accessible name is « Modifier « … » ». */
  itemName: string;
}

export function AdminEditLink({ href, itemName }: RowLinkProps): React.ReactElement {
  return (
    <Link href={href} className={adminRowActionClass} title="Modifier" aria-label={`Modifier « ${itemName} »`}>
      <PencilIcon className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

/** Opens the row's detail page in the back-office. */
export function AdminViewLink({ href, itemName }: RowLinkProps): React.ReactElement {
  return (
    <Link href={href} className={adminRowActionClass} title="Voir" aria-label={`Voir « ${itemName} »`}>
      <EyeIcon className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

/** Opens the public page of the row in a new tab. */
export function AdminPublicLink({ href, itemName }: RowLinkProps): React.ReactElement {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={adminRowActionClass}
      title="Voir sur le site"
      aria-label={`Voir « ${itemName} » sur le site (nouvel onglet)`}
    >
      <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}
