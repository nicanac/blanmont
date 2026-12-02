'use client';

import React, { useState } from 'react';
import { ChartBarIcon } from '@heroicons/react/24/outline';
import StatisticsTutorialModal from './StatisticsTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';

export default function StatisticsHeader(): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startStatisticsTour } = useAdminTours();

  return (
    <>
      {/* The season, its exports and its figures live in the season band below. */}
      <AdminPageHeader
        id="stats-header-section"
        title="Statistiques"
        sheet="Statistiques"
        icon={ChartBarIcon}
        onOpenTutorial={() => setModalOpen(true)}
      />

      <StatisticsTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startStatisticsTour();
          }, 200);
        }}
      />
    </>
  );
}
