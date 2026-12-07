'use client';

import React, { useState } from 'react';
import { CalendarDaysIcon, PlusIcon, ArrowUpTrayIcon, Square2StackIcon, TableCellsIcon } from '@heroicons/react/24/outline';
import type { SheetLegendRow } from '@/app/components/carte/SheetHeader';
import EventsTutorialModal from './EventsTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';

interface EventsHeaderProps {
  /** Key figures of the calendar (upcoming rides, trace coverage, past rides). */
  legend: SheetLegendRow[];
}

/** Command bar of /admin/events: the year planner, prefill of a season, PDF import and new ride, the page guide and its tour. */
export default function EventsHeader({ legend }: EventsHeaderProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startEventsTour } = useAdminTours();

  return (
    <>
      <AdminPageHeader
        id="events-header-section"
        title="Événements & Sorties"
        icon={CalendarDaysIcon}
        sheet="Planning officiel"
        legend={legend}
        onOpenTutorial={() => setModalOpen(true)}
        actions={[
          {
            id: 'events-planning-btn',
            label: 'Planning annuel',
            href: '/admin/events/planning',
            icon: TableCellsIcon,
            variant: 'secondary',
          },
          {
            id: 'events-prefill-btn',
            label: 'Préremplir',
            href: '/admin/events/prefill',
            icon: Square2StackIcon,
            variant: 'secondary',
          },
          {
            id: 'events-import-pdf-btn',
            label: 'Importer PDF',
            href: '/admin/events/import',
            icon: ArrowUpTrayIcon,
            variant: 'secondary',
          },
          {
            id: 'events-new-btn',
            label: 'Nouvelle Sortie',
            href: '/admin/events/new',
            icon: PlusIcon,
            variant: 'primary',
          },
        ]}
      />

      <EventsTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startEventsTour();
          }, 200);
        }}
      />
    </>
  );
}
