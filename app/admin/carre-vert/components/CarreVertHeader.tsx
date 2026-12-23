'use client';

import React, { useState } from 'react';
import { DevicePhoneMobileIcon, DocumentArrowUpIcon } from '@heroicons/react/24/outline';
import { TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import CarreVertTutorialModal from './CarreVertTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { clubSeasonYear } from '@/app/lib/member-pass';
import { pluralize } from '@/app/utils/format';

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
      value: `Challenge Club ${clubSeasonYear()}`,
      hint: '1 pt / sortie (max 1 / WE)',
    },
    {
      term: 'Source',
      value: 'Pointages du site',
      hint: 'Classement calculé en direct',
    },
    ...(memberCount !== undefined && eventCount !== undefined
      ? [
          {
            term: 'Effectifs',
            value: `${pluralize(memberCount, 'personne')} au classement`,
            hint: `${pluralize(eventCount, 'sortie')} au calendrier`,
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
