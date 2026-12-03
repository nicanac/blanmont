'use client';

import React, { useState } from 'react';
import { UsersIcon, PlusIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import MembersTutorialModal from './MembersTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';

export interface MembersFigures {
  total: number;
  paid: number;
  pending: number;
  withIce: number;
  withBadge: number;
}

interface MembersHeaderProps {
  figures: MembersFigures;
}

export default function MembersHeader({ figures }: MembersHeaderProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startMembersTour } = useAdminTours();

  return (
    <>
      <AdminPageHeader
        id="members-header-section"
        title="Membres du Club"
        icon={UsersIcon}
        sheet="Annuaire"
        legend={[
          { term: 'Membres', value: figures.total },
          {
            term: 'Cotisations',
            value: `${figures.paid} à jour`,
            hint: `${figures.pending} en attente`,
          },
          { term: 'Contacts ICE', value: `${figures.withIce} / ${figures.total}` },
          { term: 'Badges NFC', value: `${figures.withBadge} / ${figures.total}` },
        ]}
        onOpenTutorial={() => setModalOpen(true)}
        actions={[
          {
            label: 'Portraits & Cadrage',
            href: '/admin/members/photos',
            icon: UserCircleIcon,
            variant: 'secondary',
          },
          {
            id: 'members-new-btn',
            label: 'Nouveau Membre',
            href: '/admin/members/new',
            icon: PlusIcon,
            variant: 'primary',
          },
        ]}
      />

      <MembersTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startMembersTour();
          }, 200);
        }}
      />
    </>
  );
}
