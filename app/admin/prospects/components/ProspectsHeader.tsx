'use client';

import React, { useState } from 'react';
import {
  UserPlusIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline';
import { TrialRideRequest } from '@/app/types';
import { memberNameParts } from '@/app/lib/member-name';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import ProspectsTutorialModal from './ProspectsTutorialModal';
import { useAdminTours } from '@/app/admin/components/tours/adminTours';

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

  // Headline facts live in the cartouche legend, not in a row of metric tiles.
  const legend = [
    {
      term: 'À CONTACTER',
      value: `${pendingCount}`,
      hint: 'Nouveaux candidats non contactés',
    },
    {
      term: 'EN ESSAI',
      value: `${inTrialCount}`,
      hint: 'Contactés ou sorties 1 à 3',
    },
    {
      term: 'CONVERTIS',
      value: totalCount > 0 ? `${convertedCount} (${Math.round((convertedCount / totalCount) * 100)} %)` : `${convertedCount}`,
      hint: 'Compte membre créé',
    },
    {
      term: 'DOSSIERS',
      value: `${totalCount}`,
      hint: 'Demandes enregistrées',
    },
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
      p.id,
      p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-BE') : '',
      `"${memberNameParts(p).lastName.replace(/"/g, '""')}"`,
      `"${memberNameParts(p).firstName.replace(/"/g, '""')}"`,
      p.email || '',
      p.phone || '',
      p.preferredGroup || '',
      p.bikeType || '',
      p.experienceLevel || '',
      p.firstRideDate || '',
      p.status || '',
      `"${(p.mentorCaptainName || '').replace(/"/g, '""')}"`,
      `"${(p.adminNotes || '').replace(/"/g, '""')}"`,
      `"${(p.message || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `prospects_cc_blanmont_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Title & Action Bar */}
      <AdminPageHeader
        id="prospects-header-section"
        title="Candidatures & Sorties d'essai"
        sheet="Feuille · CRM Prospects"
        badge={{ icon: UserPlusIcon, label: 'CRM Prospects' }}
        description={
          <span>
            Suivi des demandes d&apos;essai reçues via{' '}
            <code className="text-brand font-mono text-xs">/rejoindre</code>, parrainage par les capitaines et adhésions.
          </span>
        }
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
    </div>
  );
}
