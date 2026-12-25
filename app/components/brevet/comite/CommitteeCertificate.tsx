'use client';

import React from 'react';
import { PrinterIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import { COMMITTEE_EXAM, COMMITTEE_HOME } from '@/app/lib/brevet/paths';
import { cardsFor } from '@/app/lib/comite/catalogue';
import { formatDateShort } from '@/app/utils/format';
import { useBrevetProgress } from '../use-progress';
import { CloverIcon } from './CloverIcon';
import { CommitteeDiploma } from './CommitteeDiploma';

/** The diploma of the committee, to print or to keep as a PDF. Before the exam it is shown blank. */
export function CommitteeCertificate({ name, access }: { name: string; access: MyAdminAccess }): React.ReactElement {
  const { progress, ready } = useBrevetProgress('committee');
  const { exam } = progress;
  const cards = cardsFor(access);
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Le diplôme du comité"
        sheet="Brevet du comité"
        icon={CloverIcon}
        description={
          !ready
            ? 'On ouvre votre carnet…'
            : exam
              ? 'Une feuille A4 en paysage. Dans la fenêtre d’impression, l’option « Graphiques d’arrière-plan » imprime aussi la carte.'
              : 'Il attend votre nom et le tampon de l’arrivée. Passez l’épreuve pour l’imprimer.'
        }
        legend={[
          { term: 'Étapes', value: `${cards.filter((m) => progress.stamps[m.id]).length} / ${cards.length}` },
          { term: 'Épreuve', value: exam ? `${exam.score} %` : 'À passer', hint: exam ? formatDateShort(exam.passedAt) : undefined },
        ]}
        actionsSlot={
          <div className="action-row flex flex-wrap items-center gap-2.5">
            {exam ? (
              <Button size="sm" variant="admin-primary" leftIcon={PrinterIcon} onClick={() => window.print()}>
                Imprimer
              </Button>
            ) : (
              <a href={COMMITTEE_EXAM} className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
                Passer l’épreuve
              </a>
            )}
            <a href={COMMITTEE_HOME} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
              Le carnet
            </a>
          </div>
        }
      />
      <CommitteeDiploma name={name} cards={cards} progress={progress} className="brevet-print mx-auto max-w-6xl border border-line-strong shadow-xl dark:border-night-line-strong" />
    </div>
  );
}
