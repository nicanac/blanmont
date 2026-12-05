'use client';

import React from 'react';
import Link from 'next/link';
import { AcademicCapIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import Tooltip from '@/app/components/ui/Tooltip';
import { cn } from '@/app/utils/cn';

export interface AdminHeaderAction {
  label: string;
  href?: string;
  /** Opens `href` in a new tab. */
  external?: boolean;
  onClick?: () => void;
  icon?: React.ComponentType<{ className?: string }>;
  /** `primary` is the one route-red action of the view; everything else is `secondary`. */
  variant?: 'primary' | 'secondary';
  id?: string;
  tooltip?: string;
  badge?: string;
}

export interface AdminHeaderActionsProps {
  actions?: AdminHeaderAction[];
  rightExtra?: React.ReactNode;
  onOpenTutorial?: () => void;
  tutorialLabel?: string;
  tutorialButtonId?: string;
  className?: string;
}

/**
 * Header action row shared by the cartouche and the sub-page header: the shared Button variants
 * (admin-primary / admin-secondary), so every admin action has the same height, case and radius.
 */
export default function AdminHeaderActions({
  actions = [],
  rightExtra,
  onOpenTutorial,
  tutorialLabel = 'Tutoriel & Guide',
  tutorialButtonId,
  className,
}: AdminHeaderActionsProps): React.ReactElement | null {
  if (!onOpenTutorial && actions.length === 0 && !rightExtra) return null;

  return (
    // action-row: on phones the actions fill each line with aligned edges (globals.css).
    <div className={cn('action-row flex flex-wrap items-center gap-2.5', className)}>
      {rightExtra}
      {onOpenTutorial && (
        // Icon only, like the dashboard guide: the page guide stays one click away without a
        // text button competing with the page actions. The tooltip and the accessible name say it.
        // Hidden on phones (max-sm): it takes a slot of the action row there and the guide is a desktop tool.
        <Tooltip content={tutorialLabel} badge="Guide" side="top" followPointer>
          <button
            id={tutorialButtonId}
            type="button"
            onClick={onOpenTutorial}
            aria-label={tutorialLabel}
            className={cn(buttonVariants({ variant: 'admin-secondary', size: 'icon' }), 'max-sm:hidden')}
          >
            <AcademicCapIcon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          </button>
        </Tooltip>
      )}

      {actions.map((action, idx) => {
        const isPrimary = action.variant !== 'secondary';
        const className = cn(
          buttonVariants({ variant: isPrimary ? 'admin-primary' : 'admin-secondary', size: 'sm' }),
          'shrink-0'
        );
        const content = (
          <>
            {action.icon && (
              <action.icon
                className={cn('h-4 w-4 shrink-0', isPrimary ? 'text-white' : 'text-brand')}
                aria-hidden="true"
              />
            )}
            <span>{action.label}</span>
          </>
        );

        const element = action.href ? (
          <Link
            key={idx}
            id={action.id}
            href={action.href}
            className={className}
            {...(action.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {content}
          </Link>
        ) : (
          <button key={idx} id={action.id} type="button" onClick={action.onClick} className={className}>
            {content}
          </button>
        );

        return action.tooltip ? (
          <Tooltip key={idx} content={action.tooltip} badge={action.badge} side="top" followPointer>
            {element}
          </Tooltip>
        ) : (
          element
        );
      })}
    </div>
  );
}
