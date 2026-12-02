'use client';

import React, { useState } from 'react';
import { ClipboardDocumentCheckIcon } from '@heroicons/react/24/outline';
import { TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import PointageExpressTutorialModal from './PointageExpressTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';

interface PointageExpressHeaderProps {
  eventCount?: number;
  memberCount?: number;
}

export default function PointageExpressHeader({
  eventCount,
  memberCount,
}: PointageExpressHeaderProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startPointageExpressTour } = useAdminTours();

  // Key figures only: the guide explains the tablet workflow.
  const legend = [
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
        id="pointage-express-header"
        title="Pointage Express"
        icon={ClipboardDocumentCheckIcon}
        sheet="Départ peloton"
        legend={legend}
        onOpenTutorial={() => setModalOpen(true)}
        tutorialLabel="Guide & Secours ICE"
        actions={[
          {
            id: 'pointage-express-carre-vert-link',
            label: 'Pointage Carré Vert',
            href: '/admin/carre-vert',
            icon: TrophySquareIcon,
            variant: 'secondary',
          },
        ]}
      />

      <PointageExpressTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startPointageExpressTour();
          }, 200);
        }}
      />
    </>
  );
}
