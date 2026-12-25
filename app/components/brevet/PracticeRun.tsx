'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { useAuth } from '@/app/context/AuthContext';
import { forgetPracticeStorage } from '@/app/lib/brevet/browser';
import { missionById } from '@/app/lib/brevet/missions';
import { OBJECTIVES } from '@/app/lib/brevet/missions/epreuve';
import { BREVET_HOME } from '@/app/lib/brevet/paths';
import { openPractice, type Practice } from '@/app/lib/brevet/practice';
import { forgetSession, loadSession, saveSession, type Saved, type SavedRun } from '@/app/lib/brevet/session';
import type { Mission } from '@/app/lib/brevet/steps';
import { buildWorld, type World } from '@/app/lib/brevet/world';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { CoachedRun, type PracticeKind } from './CoachedRun';
import { LeaveLink } from './course-kit';
import { ExamIntro, MembersArrival } from './ExamStages';
import { MissionIntro } from './MissionStages';
import { PracticeShell } from './PracticeShell';
import { Stage, stageTitle } from './Stage';
import { useBrevetProgress } from './use-progress';

export type { PracticeKind };

const EXAM = {
  win: 'Vous savez vous servir du site du club, de la première connexion au bon de commande. Votre diplôme est prêt à imprimer.',
  map: (passed: boolean, score: number) => <MembersArrival passed={passed} score={score} />,
};

/** Page of a mission, of the exam or of the free ride: the club's site itself, on invented data, with the coach. */
export default function PracticeRun({ kind, id }: { kind: PracticeKind; id: string }): React.ReactElement {
  const { user, isLoading } = useAuth();
  const [session, setSession] = useState<{ practice: Practice; saved: Saved } | null>(null);
  const mission = kind === 'mission' ? missionById(id) : undefined;

  // The practice carries the person's own name, so it waits for the session; it must be in place before the
  // first screen sends its first request.
  useEffect(() => {
    if (isLoading || session) return;
    const today = brusselsTodayIso();
    let saved = loadSession(id, today);
    if (!saved) {
      const base = buildWorld(today, user?.name ?? null);
      const world = mission?.stage ? mission.stage(base) : base;
      saved = { mission: world, world, step: 0, shown: [], started: false, reached: [] };
      forgetPracticeStorage();
    }
    const practice = openPractice(saved.world, mission?.start ?? '/');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- needs the browser and the session
    setSession({ practice, saved });
  }, [id, isLoading, mission, session, user]);

  if (!session) return <HeartbeatLoader label="On gonfle les pneus…" />;
  return <Running kind={kind} id={id} mission={mission} practice={session.practice} opened={session.saved} />;
}

function Running({
  kind,
  id,
  mission,
  practice,
  opened,
}: {
  kind: PracticeKind;
  id: string;
  mission?: Mission;
  practice: Practice;
  opened: Saved;
}): React.ReactElement {
  const progress = useBrevetProgress();
  const save = useCallback(
    (run: SavedRun<World> | null) => (run ? saveSession(id, { ...run, world: practice.world() }) : forgetSession(id)),
    [id, practice]
  );
  const intro = (start: () => void): React.ReactElement =>
    mission ? <MissionIntro mission={mission} onStart={start} /> : kind === 'exam' ? <ExamIntro total={OBJECTIVES.length} onStart={start} /> : <FreeIntro onStart={start} />;
  return (
    <>
      <div
        data-brevet-coach
        className="relative flex min-h-9 items-center justify-center gap-3 bg-ink px-4 text-center text-xs font-semibold text-snow print:hidden dark:bg-night-3"
      >
        <span>
          Entraînement : <span className="font-normal text-snow-2">rien n’est envoyé au club, rien n’est enregistré.</span>
        </span>
        <LeaveLink href={BREVET_HOME} className="inline-flex min-h-9 shrink-0 items-center font-bold underline underline-offset-4 max-lg:min-h-11">
          Quitter
        </LeaveLink>
      </div>
      {/* The neatline of the practice sheet, in sight while the page scrolls: nobody can mistake it for the real site. */}
      <div data-brevet-coach aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] border-[3px] border-brand-vif print:hidden" />

      <PracticeShell practice={practice} />

      <CoachedRun
        kind={kind}
        mission={mission}
        objectives={OBJECTIVES}
        practice={practice}
        opened={opened}
        progress={progress}
        intro={intro}
        exam={EXAM}
        onSave={save}
        // Loading the page again builds a new club.
        onRestart={() => window.location.replace(window.location.pathname)}
      />
    </>
  );
}

function FreeIntro({ onStart }: { onStart: () => void }): React.ReactElement {
  return (
    <Stage label="Sortie libre">
      <h1 className={stageTitle}>Sortie libre</h1>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        Tout le site, avec un club inventé : quinze membres, une saison de sorties, un sondage ouvert, une commande en cours. Votez,
        écrivez, commandez, trompez-vous. Personne ne le saura.
      </p>
      <div className="action-row mt-7 flex flex-wrap gap-3">
        <Button size="lg" onClick={onStart} data-brevet-start>
          Rouler
        </Button>
        <LeaveLink href={BREVET_HOME} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Le carnet
        </LeaveLink>
      </div>
    </Stage>
  );
}
