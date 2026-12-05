'use client';

import React from 'react';
import Link from 'next/link';
import { AdjustmentsHorizontalIcon, CheckIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import DashboardTutorialButton from '../DashboardTutorialButton';
import { useDashboardLayout } from './DashboardLayoutContext';
import { QUICK_ACTION_TONE_CLASS, quickActionDefinition } from '../../lib/dashboard-actions-catalog';

/** The header's buttons, in the admin's order, then the switch into the customise mode. */
export default function DashboardQuickActions(): React.ReactElement {
  const { layout, editing, setEditing, actionContext } = useDashboardLayout();

  return (
    <div className="action-row flex flex-wrap items-center gap-2">
      <DashboardTutorialButton />
      {layout.quickActions.map((id) => {
        const action = quickActionDefinition(id);
        const resolved = action?.resolve(actionContext);
        if (!action || !resolved) return null;
        const Icon = action.icon;
        return (
          <Link
            key={id}
            href={resolved.href}
            className={buttonVariants({ variant: action.primary ? 'admin-primary' : 'admin-secondary', size: 'sm' })}
          >
            <Icon
              className={cn('h-4 w-4', action.primary ? 'stroke-[2.5]' : QUICK_ACTION_TONE_CLASS[action.tone])}
              aria-hidden="true"
            />
            <span>{resolved.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        aria-expanded={editing}
        aria-controls="dashboard-customizer"
        onClick={() => setEditing(!editing)}
        className={buttonVariants({ variant: editing ? 'admin-primary' : 'admin-secondary', size: 'sm' })}
      >
        {editing ? (
          <CheckIcon className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
        ) : (
          <AdjustmentsHorizontalIcon className="h-4 w-4 text-ink-3 dark:text-snow-3" aria-hidden="true" />
        )}
        <span>{editing ? 'Terminer' : 'Personnaliser'}</span>
      </button>
    </div>
  );
}
