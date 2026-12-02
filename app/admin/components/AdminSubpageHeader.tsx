import React from 'react';
import Link from 'next/link';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import AdminHeaderActions, { type AdminHeaderAction } from './AdminHeaderActions';
import { adminBandClass } from './admin-ui';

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
  onOpenTutorial?: () => void;
  tutorialLabel?: string;
  tutorialButtonId?: string;
  className?: string;
}

/**
 * Command bar of a new / edit / detail / import page: the dashboard bar (ink top rule, wide
 * uppercase title, actions on the right) with a back link to the list above the title.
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
  onOpenTutorial,
  tutorialLabel,
  tutorialButtonId,
  className,
}: AdminSubpageHeaderProps): React.ReactElement {
  return (
    <header
      id={id}
      className={cn(adminBandClass, 'space-y-2 px-4 py-3 sm:px-5 sm:py-3.5', className)}
    >
      <Link
        href={backHref}
        className="inline-flex min-h-11 items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 transition-colors hover:text-ink dark:text-snow-3 dark:hover:text-snow sm:min-h-0"
      >
        <ArrowLeftIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1
              lang="fr"
              className="min-w-0 font-wide text-lg font-extrabold uppercase tracking-tight text-ink wrap-anywhere hyphens-auto dark:text-snow sm:text-xl"
            >
              {title}
            </h1>
            {chips}
          </div>
          {description && (
            <div className="mt-1 max-w-[72ch] text-sm leading-relaxed text-ink-3 dark:text-snow-3">
              {description}
            </div>
          )}
        </div>
        <AdminHeaderActions
          actions={actions}
          rightExtra={rightExtra}
          onOpenTutorial={onOpenTutorial}
          tutorialLabel={tutorialLabel}
          tutorialButtonId={tutorialButtonId}
          className="shrink-0"
        />
      </div>
    </header>
  );
}
