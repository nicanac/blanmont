'use client';

import React, { useState } from 'react';
import { ClipboardDocumentCheckIcon } from '@heroicons/react/24/outline';
import { TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import PointageExpressTutorialModal from './PointageExpressTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';

export interface PointageGroupFigure {
  key: string;
  label: string;
  value: number;
}

interface PointageExpressHeaderProps {
  /** Riders ticked on the selected ride. */
  present?: number;
  /** Club members (the roster size). */
  total?: number;
  /** Riders ticked per group, in the club's group order. */
  groups?: PointageGroupFigure[];
}

/**
 * Command bar of the tablet check-in: the live count of riders at the start sits beside the title,
 * the split per group in the figures line, so the page needs no separate counters block.
 */
export default function PointageExpressHeader({
  present,
  total,
  groups = [],
}: PointageExpressHeaderProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startPointageExpressTour } = useAdminTours();

  const titleStatus =
    present !== undefined && total !== undefined ? (
      <span
        id="pointage-express-present"
        className="inline-flex items-baseline gap-1 rounded-full border border-vert/30 bg-vert/10 px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-wider tabular-nums text-vert-strong dark:text-vert-vif"
      >
        <span className="font-semiwide text-sm">{present}</span>
        <span className="font-semibold opacity-70">/ {total}</span>
        <span>{present > 1 ? 'présents' : 'présent'}</span>
      </span>
    ) : undefined;

  // Zero groups stay listed: the captain reads « GR3 0 » as « nobody yet », not as a missing group.
  const legend = groups.map((g) => ({ term: g.label, value: String(g.value) }));

  return (
    <>
      <AdminPageHeader
        id="pointage-express-header"
        title="Pointage Express"
        icon={ClipboardDocumentCheckIcon}
        sheet="Départ peloton"
        titleStatus={titleStatus}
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
