'use client';

import React, { useState } from 'react';
import { Cog6ToothIcon } from '@heroicons/react/24/outline';
import ThemeToggle from '../../components/layout/ThemeToggle';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSection from '../components/AdminSection';
import { adminStatTermClass } from '../components/admin-ui';
import SettingsTutorialModal from './components/SettingsTutorialModal';
import VisualFeedbackCard from './components/VisualFeedbackCard';
import RideReviewCard from './components/RideReviewCard';
import SaturdayRideVoteCard from './components/SaturdayRideVoteCard';
import { useAdminTours } from '../components/tours/adminTours';

/** What an officer may need to quote from the settings page; the rest lives in the tutorial. */
const CLUB_FACTS: { term: string; value: string; id?: string }[] = [
  { term: 'Club', value: 'Cyclo Club Saint-Martin Blanmont (CC Blanmont)' },
  { term: 'Rendez-vous', value: 'Place de la Féchère, 1450 Blanmont' },
  {
    term: 'Fédération',
    value: 'FFBC · Fédération Francophone Belge du Cyclotourisme',
    id: 'settings-federation-section',
  },
  { term: 'Peloton', value: 'Statut de groupe dès 15 cyclistes ; au-delà de 50, deux capitaines et deux véhicules obligatoires' },
  { term: 'Sécurité', value: 'Casque rigide obligatoire, fiche ICE accessible aux capitaines' },
];

export default function AdminSettingsPage(): React.ReactElement {
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const { startSettingsTour } = useAdminTours();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        id="settings-header-section"
        title="Paramètres"
        icon={Cog6ToothIcon}
        sheet="Configuration"
        onOpenTutorial={() => setTutorialOpen(true)}
        tutorialButtonId="settings-tutorial-btn"
      />

      <SettingsTutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startSettingsTour();
          }, 200);
        }}
      />

      {/* Dashboard split: the real settings on the left, the club reference card on the right. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <AdminSection
            id="settings-theme-section"
            tone="band"
            title="Apparence"
            description="Feuille de jour ou de nuit, pour le site et l’administration, mémorisée sur ce navigateur."
          >
            <ThemeToggle variant="cards" />
          </AdminSection>

          <RideReviewCard />

          <SaturdayRideVoteCard />

          <VisualFeedbackCard />
        </div>

        <AdminSection
          id="settings-club-identity-section"
          title="Repères du club"
          className="lg:col-span-4"
        >
          <dl className="divide-y divide-line text-xs dark:divide-night-line">
            {CLUB_FACTS.map((fact) => (
              <div key={fact.term} id={fact.id} className="py-2.5 first:pt-0 last:pb-0">
                <dt className={adminStatTermClass}>{fact.term}</dt>
                <dd className="mt-0.5 text-ink dark:text-snow">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </AdminSection>
      </div>
    </div>
  );
}
