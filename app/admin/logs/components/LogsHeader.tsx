'use client';

import React, { useState } from 'react';
import {
  ArrowDownTrayIcon,
  ClipboardDocumentListIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import LogsTutorialModal from './LogsTutorialModal';
import { ActivityStats } from '@/app/types/logging';

interface Props {
  stats?: ActivityStats | null;
  onExportCsv: () => void;
  onOpenPurge: () => void;
  isPurging?: boolean;
}

export default function LogsHeader({
  stats,
  onExportCsv,
  onOpenPurge,
  isPurging,
}: Props): React.ReactElement {
  const [tutorialOpen, setTutorialOpen] = useState(false);

  const alerts = stats?.securityAlertsCount ?? 0;
  const legend = [
    { term: 'Journal', value: `${stats?.total ?? 0} événements`, hint: 'mois en cours' },
    { term: 'Visiteurs', value: `${stats?.uniqueVisitors ?? 0} distincts` },
    { term: 'Membres actifs', value: `${stats?.activeMembers ?? 0} cyclos` },
    {
      term: 'Sécurité',
      // Amber while there is something to look at, like « À traiter » on the dashboard.
      value: (
        <span
          className={alerts > 0 ? 'text-ambre-ink dark:text-ambre' : undefined}
        >{`${alerts} alertes`}</span>
      ),
      hint: alerts > 0 ? 'à surveiller' : 'nominal',
    },
  ];

  return (
    <>
      <AdminPageHeader
        id="logs-page-header"
        title="Journal d'Activité"
        sheet="Observabilité"
        icon={ClipboardDocumentListIcon}
        legend={legend}
        onOpenTutorial={() => setTutorialOpen(true)}
        tutorialLabel="Guide du Journal"
        actions={[
          {
            id: 'logs-export-csv-btn',
            label: 'Exporter CSV',
            onClick: onExportCsv,
            icon: ArrowDownTrayIcon,
            variant: 'secondary',
            tooltip: 'Télécharger les logs filtrés au format CSV',
          },
          {
            id: 'logs-purge-btn',
            label: isPurging ? 'Purge...' : 'Purger (>90j)',
            onClick: onOpenPurge,
            icon: TrashIcon,
            variant: 'secondary',
            tooltip: 'Nettoyer les logs plus anciens que 90 jours',
          },
        ]}
      />

      <LogsTutorialModal isOpen={tutorialOpen} onClose={() => setTutorialOpen(false)} />
    </>
  );
}
