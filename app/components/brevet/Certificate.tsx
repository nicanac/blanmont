'use client';

import React, { useState } from 'react';
import { PrinterIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { Field } from '@/app/components/ui/Field';
import { useAuth } from '@/app/context/AuthContext';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import { BREVET_EXAM, BREVET_HOME } from '@/app/lib/brevet/paths';
import { formatDateShort, formatKm } from '@/app/utils/format';
import { Diploma } from './Diploma';
import { useBrevetProgress } from './use-progress';

/** The diploma, to print or to keep as a PDF. Before the exam it is shown blank, with what is missing. */
export function Certificate(): React.ReactElement {
  const { progress, ready } = useBrevetProgress();
  const { user } = useAuth();
  const [typed, setTyped] = useState('');
  const { exam } = progress;
  const stamps = CATALOGUE.filter((m) => progress.stamps[m.id]).length;
  const name = user?.name ?? (typed.trim() || 'Votre nom');
  return (
    <>
      <SheetHeader
        title="Le diplôme"
        sheet="Le Brevet, diplôme"
        focus={{ x: 49.4, y: 50.7 }}
        description={
          !ready
            ? 'On ouvre votre carnet…'
            : exam
              ? 'Une feuille A4 en paysage, à imprimer ou à garder en PDF. Les fonds de carte s’impriment avec l’option « Graphiques d’arrière-plan ».'
              : 'Il attend votre nom et le tampon de l’arrivée. Passez l’épreuve pour l’imprimer.'
        }
        legend={[
          { term: 'Distance', value: `${formatKm(ROUTE.totalKm)} km` },
          { term: 'Contrôles', value: `${stamps} sur ${CATALOGUE.length}` },
          { term: 'Épreuve', value: exam ? `${exam.score} %` : 'À passer', hint: exam ? formatDateShort(exam.passedAt) : undefined },
        ]}
        actions={
          <>
            {exam ? (
              <Button size="lg" leftIcon={PrinterIcon} onClick={() => window.print()}>
                Imprimer
              </Button>
            ) : (
              <a href={BREVET_EXAM} className={buttonVariants({ size: 'lg' })}>
                Passer l’épreuve
              </a>
            )}
            <a href={BREVET_HOME} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
              Le carnet
            </a>
          </>
        }
      >
        {exam && !user && (
          <div className="max-w-sm">
            <Field label="Nom à écrire sur le diplôme" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={60} autoComplete="name" />
          </div>
        )}
      </SheetHeader>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <Diploma name={name} progress={progress} className="brevet-print border border-line-strong shadow-xl dark:border-night-line-strong" />
      </div>
    </>
  );
}
