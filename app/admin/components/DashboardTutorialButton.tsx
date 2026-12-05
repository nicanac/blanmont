'use client';

import React, { useState } from 'react';
import { AcademicCapIcon } from '@heroicons/react/24/outline';
import Tooltip from '@/app/components/ui/Tooltip';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import DashboardTutorialModal from './DashboardTutorialModal';
import { useAdminTours } from './tours/adminTours';

export default function DashboardTutorialButton(): React.ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const { startDashboardTour } = useAdminTours();

  return (
    <>
      <Tooltip
        content="Guide & Visite interactive du Quartier Général"
        badge="Guide"
        side="top"
        followPointer
      >
        <button
          id="dashboard-tutorial-btn"
          type="button"
          onClick={() => setIsOpen(true)}
          // Hidden on phones: it only takes room in the action row there.
          className={cn(buttonVariants({ variant: 'admin-secondary', size: 'icon' }), 'max-sm:hidden')}
          aria-label="Ouvrir le guide du Quartier Général"
        >
          <AcademicCapIcon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
        </button>
      </Tooltip>

      <DashboardTutorialModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startDashboardTour();
          }, 200);
        }}
      />
    </>
  );
}
