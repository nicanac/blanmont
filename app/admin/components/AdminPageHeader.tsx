'use client';

import React from 'react';
import { SheetHeader, SheetLegendRow } from '@/app/components/carte/SheetHeader';
import AdminHeaderActions, { type AdminHeaderAction } from './AdminHeaderActions';
import AdminSubpageHeader from './AdminSubpageHeader';

export type { AdminHeaderAction } from './AdminHeaderActions';

export interface AdminPageHeaderProps {
  id?: string;
  /** Bare sheet name: the cartouche prints « Feuille · {sheet} » itself. */
  sheet?: string;
  title: string;
  badge?: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
  };
  description?: string | React.ReactNode;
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
   * `index` (default): the cartouche with its map band, for the section pages.
   * `compact`: back link, title, chips and actions without the map band, for new / edit / detail /
   * import pages. `backHref` is then required.
   */
  variant?: 'index' | 'compact';
  backHref?: string;
  backLabel?: string;
}

export default function AdminPageHeader({
  id,
  sheet,
  title,
  badge,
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
  // The chip sits beside the h1, never inside it, so the heading reads as the title alone.
  const chip = badge && (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-2 dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow">
      <badge.icon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
      <span>{badge.label}</span>
    </span>
  );

  if (variant === 'compact' && backHref) {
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
          </>
        }
        actions={actions}
        rightExtra={rightExtra}
      />
    );
  }

  const hasActions = Boolean(actionsSlot || onOpenTutorial || rightExtra || actions.length > 0);

  return (
    <div id={id} className={className}>
      <SheetHeader
        // SheetHeader prints « Feuille · {sheet} » itself: pass the bare sheet name.
        sheet={sheet || badge?.label || 'Administration'}
        title={title}
        titleBadge={chip}
        description={description}
        legend={legend}
        actions={
          actionsSlot ??
          (hasActions ? (
            <AdminHeaderActions
              actions={actions}
              rightExtra={rightExtra}
              onOpenTutorial={onOpenTutorial}
              tutorialLabel={tutorialLabel}
              tutorialButtonId={tutorialButtonId}
            />
          ) : undefined)
        }
      >
        {children}
      </SheetHeader>
    </div>
  );
}
