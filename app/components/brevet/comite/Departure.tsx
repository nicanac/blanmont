'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import { neededOf } from '@/app/lib/brevet/exam';
import { COMMITTEE_HOME } from '@/app/lib/brevet/paths';
import { EXAM_PASS } from '@/app/lib/brevet/progress';
import { cardsFor } from '@/app/lib/comite/catalogue';
import { committeeMissionById } from '@/app/lib/comite/missions';
import { objectivesFor } from '@/app/lib/comite/missions/epreuve';
import { depart } from '@/app/lib/comite/practice';
import { cn } from '@/app/utils/cn';
import { CourseKitProvider } from '../course-kit';
import { margin, MissionIntro } from '../MissionStages';
import { Stage, stageTitle } from '../Stage';
import { CloverMap } from './CloverMap';
import { committeeKit } from './kit';

/** The start of a stage, of the exam or of the sandbox: the server then opens an invented club, and the real screens show it. */
export function Departure({ course, access }: { course: string; access: MyAdminAccess }): React.ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const kit = useMemo(() => committeeKit(access), [access]);
  const start = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    setError(await depart(course));
    setBusy(false);
  };
  const mission = committeeMissionById(course);
  if (mission && !kit.cards.some((m) => m.id === mission.id)) return <Closed title={mission.title} />;
  return (
    <CourseKitProvider value={kit}>
      {mission ? <MissionIntro inline mission={mission} onStart={start} busy={busy} error={error} /> : <OpenStart exam={course === 'epreuve'} access={access} onStart={start} busy={busy} error={error} />}
    </CourseKitProvider>
  );
}

function OpenStart({ exam, access, onStart, busy, error }: { exam: boolean; access: MyAdminAccess; onStart: () => void; busy: boolean; error?: string }): React.ReactElement {
  const total = objectivesFor(access).length;
  const lit = new Set(cardsFor(access).map((m) => m.petal));
  const title = exam ? 'La semaine du comité' : 'Le bac à sable';
  return (
    <Stage inline label={title} map={<CloverMap lit={lit} className="absolute inset-0" />}>
      <h1 className={stageTitle}>{title}</h1>
      <p className={cn(margin, 'mt-3')}>{exam ? `${total} objectifs · sans aide` : 'Le club inventé, sans consigne'}</p>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        {exam
          ? 'Le comité part en vacances et vous laisse les clés. On vous dit ce qu’il faut obtenir, jamais où cliquer. Le site reconnaît chaque résultat dès qu’il est là, quel que soit votre chemin.'
          : 'Un club de dix-neuf membres, des commandes à payer, des messages à lire, un sondage ouvert. Publiez, supprimez, clôturez. Personne ne le saura, et tout est comme avant au prochain départ.'}
      </p>
      {exam && (
        <p className="mt-4 border-l-2 border-brand pl-4 text-sm leading-relaxed">
          {neededOf(total, EXAM_PASS)} sur {total} donnent le brevet. Pas de chrono : on arrive, c’est tout.
        </p>
      )}
      <div className="action-row mt-7 flex flex-wrap gap-3">
        <Button size="lg" onClick={onStart} disabled={busy} rightIcon={ArrowRightIcon} data-brevet-start>
          {busy ? 'On prépare le club…' : exam ? 'Prendre les clés' : 'Entrer'}
        </Button>
        <a href={COMMITTEE_HOME} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Le carnet
        </a>
      </div>
      {error && (
        <p role="alert" className="mt-4 border-l-2 border-brand pl-3 text-sm leading-relaxed">
          {error}
        </p>
      )}
    </Stage>
  );
}

/** A stage whose page this officer may not open. */
function Closed({ title }: { title: string }): React.ReactElement {
  return (
    <Stage inline label={title}>
      <h1 className={stageTitle}>{title}</h1>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        Cette étape apprend une page qui n’est pas ouverte à votre rôle. Un administrateur peut vous l’ouvrir, l’étape viendra avec.
      </p>
      <a href={COMMITTEE_HOME} className={cn(buttonVariants({ size: 'lg' }), 'mt-7')}>
        Mes étapes
      </a>
    </Stage>
  );
}
