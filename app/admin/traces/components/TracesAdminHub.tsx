'use client';

import React, { useState } from 'react';
import { DocumentArrowUpIcon, MapIcon, MapPinIcon, PlusIcon } from '@heroicons/react/24/outline';
import type { SheetLegendRow } from '@/app/components/carte/SheetHeader';
import TracesTutorialModal from './TracesTutorialModal';
import EventTraceLinker from './EventTraceLinker';
import { useAdminTours } from '../../components/tours/adminTours';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminHeaderActions from '../../components/AdminHeaderActions';

interface TracesAdminHubProps {
  /** The library table, rendered by the server page. */
  library?: React.ReactNode;
  /** Key figures of the catalogue, printed in the command bar. */
  legend?: SheetLegendRow[];
}

/**
 * Client part of /admin/traces: the command bar with the three tools (catalogue, import, manual
 * add), the library (rendered by the server page and passed in) and the ride linker.
 */
export default function TracesAdminHub({
  library,
  legend,
}: TracesAdminHubProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startTracesTour } = useAdminTours();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        id="traces-header-section"
        sheet="Traces & Parcours"
        title="Traces & Parcours GPS"
        icon={MapIcon}
        legend={legend}
        actionsSlot={
          // The three ways to add a route, kept together for the guided tour (#traces-action-grid).
          <div id="traces-action-grid">
            <AdminHeaderActions
              onOpenTutorial={() => setModalOpen(true)}
              actions={[
                {
                  label: 'Catalogue',
                  href: '/traces',
                  icon: MapIcon,
                  variant: 'secondary',
                  tooltip: 'Reprendre un parcours déjà publié sur la plateforme',
                },
                {
                  label: 'Planificateur',
                  href: '/admin/traces/planificateur',
                  icon: MapPinIcon,
                  variant: 'secondary',
                  tooltip: 'Tracer un parcours et lire le vent au départ choisi',
                },
                {
                  label: 'Importer un parcours',
                  href: '/admin/traces/import',
                  icon: DocumentArrowUpIcon,
                  variant: 'secondary',
                  tooltip: 'Fichier GPX ou lien Strava, Komoot, Garmin Connect',
                },
                {
                  label: 'Ajouter une trace',
                  href: '/admin/add-trace',
                  icon: PlusIcon,
                  variant: 'primary',
                },
              ]}
            />
          </div>
        }
      />

      {/* Every trace of the catalogue, with its edit link */}
      {library}

      {/* Link a catalog trace to an upcoming ride (#255); the tour's last step points here. */}
      <div id="traces-info-section">
        <EventTraceLinker />
      </div>

      <TracesTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startTracesTour();
          }, 200);
        }}
      />
    </div>
  );
}
