'use client';

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/app/context/AuthContext';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import { committeeMissionById } from '@/app/lib/comite/missions';
import { objectivesFor } from '@/app/lib/comite/missions/epreuve';
import type { Club } from '@/app/lib/comite/club';
import { depart, keepTabRun, openClubPractice, tabRunOf, type ClubPractice } from '@/app/lib/comite/practice';
import { leavePractice } from '@/app/lib/practice-club/tab';
import { COMMITTEE_HOME } from '@/app/lib/brevet/paths';
import type { SavedRun } from '@/app/lib/brevet/session';
import { CoachedRun, type PracticeKind } from '../CoachedRun';
import { CourseKitProvider } from '../course-kit';
import { Stage, stageTitle } from '../Stage';
import { useBrevetProgress } from '../use-progress';
import { committeeKit } from './kit';
import { CloverArrival } from './CloverArrival';

const leave = (href: string): void => void leavePractice(href);
const kindOf = (course: string): PracticeKind => (course === 'epreuve' ? 'exam' : course === 'libre' ? 'free' : 'mission');
const EXAM = {
  win: 'Votre part de la semaine du club tient toute seule, sans personne pour vous montrer. Votre diplôme est prêt à imprimer.',
  map: (passed: boolean, score: number) => <CloverArrival passed={passed} score={score} />,
};

/** The coach over the real back office, while this tab shows the invented club `run` (docs/brevet.md). */
export default function CommitteePractice({ run, access }: { run: string; access: MyAdminAccess }): React.ReactElement | null {
  const router = useRouter();
  const [practice, setPractice] = useState<ClubPractice | null>(null);
  const [closed, setClosed] = useState(false);
  /** What this tab was doing in this club; null for a tab that opened on it without being asked. */
  const [tab, setTab] = useState(() => tabRunOf(run));

  useEffect(() => {
    let left = false;
    let opened: ClubPractice | null = null;
    openClubPractice(run, router).then(
      (p) => {
        opened = p;
        if (left) p?.close();
        else if (p) setPractice(p);
        else setClosed(true);
      },
      () => !left && setClosed(true)
    );
    return () => {
      left = true;
      opened?.close();
    };
  }, [router, run]);

  const kit = useMemo(() => committeeKit(access, leave), [access]);
  if (closed) return <Over />;
  if (!practice) return null;
  return (
    <CourseKitProvider value={kit}>
      {tab ? (
        <Riding run={run} practice={practice} access={access} saved={tab.saved} />
      ) : (
        <Door
          onResume={() => {
            keepTabRun(run);
            setTab({});
          }}
        />
      )}
    </CourseKitProvider>
  );
}

function Riding({ run, practice, access, saved }: { run: string; practice: ClubPractice; access: MyAdminAccess; saved?: SavedRun<Club> }): React.ReactElement {
  const over = useSyncExternalStore(practice.subscribe, practice.isOver, () => false);
  const progress = useBrevetProgress('committee');
  const { user } = useAuth();
  const { course } = practice;
  const mission = committeeMissionById(course);
  const [opened] = useState<SavedRun<Club>>(() => saved ?? { mission: practice.world(), step: 0, shown: [], started: true, reached: [] });
  const objectives = useMemo(() => objectivesFor(access), [access]);
  const save = useCallback((next: SavedRun<Club> | null) => keepTabRun(run, next ?? undefined), [run]);
  if (over || !user) return over ? <Over /> : <></>;
  return (
    <CoachedRun
      kind={kindOf(course)}
      mission={mission}
      objectives={objectives}
      practice={practice}
      opened={opened}
      progress={progress}
      exam={EXAM}
      onSave={save}
      onRestart={() => void depart(course)}
    />
  );
}

/** A tab opened on the practice club without its coach: nobody must take it for the real one. */
function Door({ onResume }: { onResume: () => void }): React.ReactElement {
  return (
    <Stage label="Un entraînement est ouvert">
      <h1 className={stageTitle}>Un entraînement est ouvert</h1>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        Vous avez commencé une étape du Brevet du comité et vous ne l’avez pas quittée. Cette page montre donc le club inventé, pas
        le vrai.
      </p>
      <div className="action-row mt-7 flex flex-wrap gap-3">
        <Button size="lg" onClick={() => leave(window.location.href)} data-practice-leave>
          Ouvrir la vraie administration
        </Button>
        <Button size="lg" variant="outline" onClick={onResume}>
          Reprendre l’entraînement
        </Button>
      </div>
    </Stage>
  );
}

/** The server closed the club: three hours have passed, or the site was updated. */
function Over(): React.ReactElement {
  return (
    <Stage label="Entraînement terminé">
      <h1 className={stageTitle}>Entraînement terminé</h1>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        Le club inventé a été refermé : il ne reste ouvert que trois heures, et une mise à jour du site le ferme aussi. Vos tampons
        sont gardés. L’étape en cours recommence du début, elle dure quelques minutes.
      </p>
      <div className="action-row mt-7 flex flex-wrap gap-3">
        <a
          href={COMMITTEE_HOME}
          data-brevet-out
          className={buttonVariants({ size: 'lg' })}
          onClick={(event) => {
            event.preventDefault();
            leave(COMMITTEE_HOME);
          }}
        >
          Le carnet du comité
        </a>
      </div>
    </Stage>
  );
}
