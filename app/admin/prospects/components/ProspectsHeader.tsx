'use client';

import React, { useState } from 'react';
import {
  UserPlusIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline';
import { TrialRideRequest } from '@/app/types';
import { memberNameParts } from '@/app/lib/member-name';
import { csvCell } from '@/app/lib/csv';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import ProspectsTutorialModal from './ProspectsTutorialModal';
import { useAdminTours } from '@/app/admin/components/tours/adminTours';
import { getBrusselsTodayIso } from '@/app/utils/date';

interface ProspectsHeaderProps {
  prospects: TrialRideRequest[];
}

export default function ProspectsHeader({ prospects }: ProspectsHeaderProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startProspectsTour } = useAdminTours();
  const pendingCount = prospects.filter((p) => p.status === 'pending').length;
  const inTrialCount = prospects.filter((p) =>
    ['contacted', 'ride_1', 'ride_2', 'ride_3'].includes(p.status)
  ).length;
  const convertedCount = prospects.filter((p) =>
    ['converted', 'completed'].includes(p.status)
  ).length;
  const totalCount = prospects.length;

  // Headline facts live in the command bar legend, not in a row of metric tiles.
  const legend = [
    { term: 'À CONTACTER', value: pendingCount },
    { term: 'EN ESSAI', value: inTrialCount },
    {
      term: 'CONVERTIS',
      value: convertedCount,
      hint: totalCount > 0 ? `${Math.round((convertedCount / totalCount) * 100)} %` : undefined,
    },
    { term: 'DOSSIERS', value: totalCount },
  ];

  const handleExportCsv = (): void => {
    if (prospects.length === 0) return;

    const headers = [
      'ID',
      'Date demande',
      'Nom',
      'Prénom',
      'Email',
      'Téléphone',
      'Groupe souhaité',
      'Type de vélo',
      'Niveau',
      'Première sortie souhaitée',
      'Statut',
      'Capitaine Mentor',
      'Notes internes',
      'Message',
    ];

    const rows = prospects.map((p) => [
      csvCell(p.id),
      csvCell(p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-BE') : ''),
      csvCell(memberNameParts(p).lastName),
      csvCell(memberNameParts(p).firstName),
      csvCell(p.email || ''),
      csvCell(p.phone || ''),
      csvCell(p.preferredGroup || ''),
      csvCell(p.bikeType || ''),
      csvCell(p.experienceLevel || ''),
      csvCell(p.firstRideDate || ''),
      csvCell(p.status || ''),
      csvCell(p.mentorCaptainName || ''),
      csvCell(p.adminNotes || ''),
      csvCell(p.message || ''),
    ]);

    const csvContent =
      '\uFEFF' + [headers.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `prospects_cc_blanmont_${getBrusselsTodayIso()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <AdminPageHeader
        id="prospects-header-section"
        title="Candidatures & Essais"
        sheet="Candidatures"
        icon={UserPlusIcon}
        legend={legend}
        onOpenTutorial={() => setModalOpen(true)}
        tutorialButtonId="prospects-tutorial-btn"
        actions={[
          {
            label: 'Formulaire public',
            href: '/rejoindre',
            icon: ArrowTopRightOnSquareIcon,
            variant: 'secondary',
            tooltip: 'Consulter le formulaire public de demande d’essai',
          },
          {
            label: 'Exporter CSV',
            onClick: handleExportCsv,
            icon: ArrowDownTrayIcon,
            variant: 'primary',
            tooltip: 'Exporter les coordonnées des candidats au format CSV',
          },
        ]}
      />

      <ProspectsTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startProspectsTour();
          }, 200);
        }}
      />
    </>
  );
}
