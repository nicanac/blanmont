'use client';

import React from 'react';
import type { SheetLegendRow } from '@/app/components/carte/SheetHeader';
import { GeodeticMark } from '@/app/components/carte/GeodeticMark';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import { CommitteeHint } from '@/app/components/brevet/comite/CommitteeHint';
import AdminHeaderActions, { type AdminHeaderAction } from './AdminHeaderActions';
import AdminSubpageHeader from './AdminSubpageHeader';
import {
  ADMIN_SHEET_COORDINATES,
  adminBandClass,
  adminStatTermClass,
  adminStatValueClass,
} from './admin-ui';

export type { AdminHeaderAction } from './AdminHeaderActions';

export interface AdminPageHeaderProps {
  id?: string;
  /** Bare sheet name: the bar prints « Feuille · {sheet} » itself. */
  sheet?: string;
  title: string;
  /** Section icon leading the title (the sidebar icon of the page). Defaults to `badge.icon`, then the geodetic mark. */
  icon?: React.ComponentType<{ className?: string }>;
  /**
   * Chip beside the title, for a label that adds information (« 3 à payer »): never a repeat of the
   * title. Its icon leads the title (the label only names the sheet when `sheet` is not set).
   * On the compact variant the label is printed as a status chip beside the title.
   */
  badge?: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
  };
  /** Live figure beside the title (« 6 / 116 présents »): a short chip, never a sentence. */
  titleStatus?: React.ReactNode;
  description?: string | React.ReactNode;
  /** Key figures, printed inline under the title like the dashboard command bar. */
  legend?: SheetLegendRow[];
  onOpenTutorial?: () => void;
  tutorialLabel?: string;
  tutorialButtonId?: string;
  actions?: AdminHeaderAction[];
  /**
   * Ready-made action row for server pages, which cannot pass icon components through `actions`.
   * Use the shared Button variants (admin-primary / admin-secondary) for its buttons.
   */
  actionsSlot?: React.ReactNode;
  rightExtra?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /**
   * `index` (default): the command bar of a section page.
   * `compact`: the same bar with a back link, for new / edit / detail / import pages. `backHref` is
   * then required.
   */
  variant?: 'index' | 'compact';
  backHref?: string;
  backLabel?: string;
}

/**
 * Command bar of an admin page, the header of the « Quartier Général » dashboard: ink top rule,
 * one wide uppercase title, the actions on the right, key figures in one line underneath and the
 * sheet name in the margin. No map band: the back office is a working sheet, not a cover.
 */
export default function AdminPageHeader({
  id,
  sheet,
  title,
  icon,
  badge,
  titleStatus,
  description,
  legend,
  onOpenTutorial,
  tutorialLabel = 'Tutoriel & Guide',
  tutorialButtonId,
  actions = [],
  actionsSlot,
  rightExtra,
  children,
  className = '',
  variant = 'index',
  backHref,
  backLabel,
}: AdminPageHeaderProps): React.ReactElement {
  if (variant === 'compact' && backHref) {
    // The chip sits beside the h1, never inside it, so the heading reads as the title alone.
    const chip = badge && (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper-2 px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:border-night-line dark:bg-night dark:text-snow">
        <badge.icon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
        <span>{badge.label}</span>
      </span>
    );
    return (
      <AdminSubpageHeader
        id={id}
        className={className}
        title={title}
        backHref={backHref}
        backLabel={backLabel}
        description={description}
        chips={
          <>
            {chip}
            {children}
            <CommitteeHint />
          </>
        }
        actions={actions}
        rightExtra={rightExtra}
        onOpenTutorial={onOpenTutorial}
        tutorialLabel={tutorialLabel}
        tutorialButtonId={tutorialButtonId}
      />
    );
  }

  const Mark = icon ?? badge?.icon;
  const sheetName = sheet || badge?.label || 'Administration';
  const hasActions = Boolean(actionsSlot || onOpenTutorial || rightExtra || actions.length > 0);
  const hasLegend = Boolean(legend && legend.length > 0);

  return (
    <header
      id={id}
      className={cn(adminBandClass, 'space-y-2.5 px-4 py-3 sm:px-5 sm:py-3.5', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
          {/* Icon and title never part: on a phone the title wraps beside its mark. */}
          <div className="flex min-w-0 items-center gap-2.5">
            {Mark ? (
              <Mark className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            ) : (
              <GeodeticMark className="h-4 w-4 shrink-0 text-brand" />
            )}
            <h1
              lang="fr"
              className="min-w-0 font-wide text-lg font-extrabold uppercase tracking-tight text-ink wrap-anywhere hyphens-auto dark:text-snow sm:text-xl"
            >
              {title}
            </h1>
          </div>
          {/* Beside the h1, never inside it: the heading reads as the title alone. */}
          {badge && (
            <Badge variant="paper" size="sm">
              {badge.label}
            </Badge>
          )}
          {titleStatus}
          <CommitteeHint />
        </div>

        {hasActions &&
          (actionsSlot ?? (
            <AdminHeaderActions
              actions={actions}
              rightExtra={rightExtra}
              onOpenTutorial={onOpenTutorial}
              tutorialLabel={tutorialLabel}
              tutorialButtonId={tutorialButtonId}
            />
          ))}
      </div>

      {description && (
        <div className="max-w-[72ch] text-sm leading-relaxed text-ink-3 dark:text-snow-3">
          {description}
        </div>
      )}

      {children && <div>{children}</div>}

      {/* Figures line + sheet margin. Without figures the line only exists on wide screens. */}
      <div
        className={cn(
          'flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-line pt-2.5 text-xs dark:border-night-line',
          hasLegend ? 'flex' : 'hidden xl:flex'
        )}
      >
        {hasLegend && (
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {legend!.map((row) => (
              <div key={row.term} className="flex items-baseline gap-1.5">
                <dt className={adminStatTermClass}>{row.term}</dt>
                <dd className={adminStatValueClass}>
                  {row.value}
                  {row.hint && (
                    <>
                      <span aria-hidden="true" className="font-normal text-ink-3 dark:text-snow-3">
                        {' · '}
                      </span>
                      <span className="font-normal text-ink-3 dark:text-snow-3">{row.hint}</span>
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <p className="ml-auto hidden font-narrow uppercase tracking-wider tabular-nums text-ink-3 dark:text-snow-3 xl:block">
          <span>Feuille · {sheetName}</span>
          <span aria-hidden="true"> · {ADMIN_SHEET_COORDINATES}</span>
        </p>
      </div>
    </header>
  );
}
