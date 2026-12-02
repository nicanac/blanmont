'use client';

import React from 'react';
import { ChatBubbleBottomCenterTextIcon, Cog6ToothIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSection from '../components/AdminSection';
import ReportsBoard from '@/app/components/feedback/reports/ReportsBoard';

export default function AdminRetoursPage(): React.ReactElement {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        id="retours-header-section"
        title="Retours visuels"
        sheet="Retours"
        icon={ChatBubbleBottomCenterTextIcon}
        description="Captures et remarques envoyées depuis le site : répondez, puis marquez-les résolues ou écartez-les."
        actions={[
          {
            label: 'Réglages',
            href: '/admin/settings#settings-feedback-section',
            icon: Cog6ToothIcon,
            variant: 'secondary',
            tooltip: 'Activer ou couper l’outil, choisir qui voit le bouton',
          },
        ]}
      />
      {/* The board is shared with the officers' page /retours: it keeps its own toolbar and list,
          the band only gives it the dashboard sheet. */}
      <AdminSection tone="band" title="Retours reçus">
        <ReportsBoard />
      </AdminSection>
    </div>
  );
}
