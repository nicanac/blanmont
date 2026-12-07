'use client';

import React, { useState } from 'react';
import { DevicePhoneMobileIcon, DocumentArrowUpIcon } from '@heroicons/react/24/outline';
import { TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import SyncCarreVertButton from './SyncCarreVertButton';
import CarreVertTutorialModal from './CarreVertTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';

interface CarreVertHeaderProps {
  eventCount?: number;
  memberCount?: number;
}

export default function CarreVertHeader({
  eventCount,
  memberCount,
}: CarreVertHeaderProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startCarreVertTour } = useAdminTours();

  const legend = [
    {
      term: 'Challenge',
      value: 'Challenge Club 2026',
      hint: '1 pt / sortie (max 1 / WE)',
    },
    {
      term: 'Synchro',
      value: 'Google Sheets & Cron',
      hint: 'Mise à jour automatique',
    },
    ...(memberCount !== undefined && eventCount !== undefined
      ? [
          {
            term: 'Effectifs',
            value: `${memberCount} membres`,
            hint: `${eventCount} sorties au calendrier`,
          },
        ]
      : []),
  ];

  return (
    <>
      <AdminPageHeader
        id="carre-vert-header"
        title="Pointage Carré Vert"
        icon={TrophySquareIcon}
        sheet="Challenge d’assiduité"
        legend={legend}
        onOpenTutorial={() => setModalOpen(true)}
        tutorialLabel="Guide & Règles"
        rightExtra={<SyncCarreVertButton />}
        actions={[
          {
            id: 'carre-vert-import-season-link',
            label: 'Importer une saison',
            href: '/admin/carre-vert/import',
            icon: DocumentArrowUpIcon,
            variant: 'secondary',
            tooltip: 'Reprendre une ancienne saison depuis le tableau des sorties (CSV)',
          },
          {
            id: 'carre-vert-express-link',
            label: 'Pointage Express Mobile',
            href: '/admin/pointage-express',
            icon: DevicePhoneMobileIcon,
            variant: 'secondary',
            tooltip: 'Embarquement tactile rapide au départ du peloton',
            badge: 'Départ',
          },
        ]}
      />

      <CarreVertTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startCarreVertTour();
          }, 200);
        }}
      />
    </>
  );
}
