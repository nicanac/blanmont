import React from 'react';
import Link from 'next/link';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import AdminHeaderActions, { type AdminHeaderAction } from './AdminHeaderActions';

export interface AdminSubpageHeaderProps {
  id?: string;
  title: string;
  /** Where the back link goes: the list this page belongs to. */
  backHref: string;
  backLabel?: string;
  description?: React.ReactNode;
  /** Status chips printed beside the title (never above it). */
  chips?: React.ReactNode;
  actions?: AdminHeaderAction[];
  /** Free-form controls printed with the actions (a delete button, a selector). */
  rightExtra?: React.ReactNode;
  className?: string;
}

/**
 * Compact admin header for new / edit / detail / import pages: back link, one semiwide title,
 * optional chips and actions, no map band. The index pages keep the cartouche (AdminPageHeader).
 */
export default function AdminSubpageHeader({
  id,
  title,
  backHref,
  backLabel = 'Retour',
  description,
  chips,
  actions,
  rightExtra,
  className,
}: AdminSubpageHeaderProps): React.ReactElement {
  return (
    <header
      id={id}
      className={cn('border-b border-line pb-5 dark:border-night-line', className)}
    >
      <Link
        href={backHref}
        className="inline-flex min-h-11 items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 transition-colors hover:text-ink dark:text-snow-3 dark:hover:text-snow sm:min-h-0"
      >
        <ArrowLeftIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="min-w-0 font-semiwide text-2xl font-bold tracking-tight text-ink wrap-anywhere dark:text-snow">
              {title}
            </h1>
            {chips}
          </div>
          {description && (
            <div className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-ink-3 dark:text-snow-3">
              {description}
            </div>
          )}
        </div>
        <AdminHeaderActions actions={actions} rightExtra={rightExtra} className="shrink-0" />
      </div>
    </header>
  );
}
