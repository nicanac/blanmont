'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChatBubbleLeftEllipsisIcon, ArrowTopRightOnSquareIcon, ArrowDownTrayIcon, ChevronDownIcon, MapIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { useAuth } from '@/app/context/AuthContext';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { scoreOf } from '@/app/lib/brevet/exam';
import { missionById } from '@/app/lib/brevet/missions';
import { OBJECTIVES } from '@/app/lib/brevet/missions/epreuve';
import { BREVET_HOME } from '@/app/lib/brevet/paths';
import { forgetPracticeStorage, openPractice, type Outgoing, type Practice } from '@/app/lib/brevet/practice';
import { levelFor, withAnswer, withExam, withStamp, type StampLevel } from '@/app/lib/brevet/progress';
import { forgetSession, loadSession, saveSession, type GroupNames, type Saved } from '@/app/lib/brevet/session';
import { textOf, type Mission, type Scene, type StepContext } from '@/app/lib/brevet/steps';
import { buildWorld } from '@/app/lib/brevet/world';
import { POLL_GROUP_OPTIONS, pollGroupName } from '@/app/lib/poll-slots';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { CoachPanel } from './CoachPanel';
import { ExamIntro, ExamPanel, ExamResult } from './ExamStages';
import { LeaveLink, MissionIntro, MissionStamped, Quiz } from './MissionStages';
import { PracticeShell } from './PracticeShell';
import { GhostCursor, Spotlight } from './Spotlight';
import { Stage, stageTitle } from './Stage';
import { useBrevetProgress } from './use-progress';
import { useCoach } from './use-coach';

export type PracticeKind = 'mission' | 'exam' | 'free';
type Phase = 'intro' | 'steps' | 'quiz' | 'end';

interface Notice {
  id: number;
  icon: 'message' | 'site' | 'download';
  who: string;
  text: string;
}

/** What a link out of the site means, said instead of followed. */
function noticeOf(item: Outgoing): Omit<Notice, 'id'> {
  if (item.kind === 'download') {
    return { icon: 'download', who: item.what, text: 'Sur le vrai site, le fichier arrive sur votre appareil. Ici, c’est comme si c’était fait.' };
  }
  if (/^webcal:|calendar\.google|outlook/.test(item.href)) {
    return { icon: 'site', who: 'Votre agenda', text: 'Sur le vrai site, votre agenda s’ouvre et vous demande de confirmer l’abonnement.' };
  }
  return {
    icon: 'site',
    who: item.kind === 'site' ? item.what : 'Une autre application',
    text: 'Sur le vrai site, ce lien ouvre une autre application. Vous restez dans l’entraînement.',
  };
}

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
  const { progress, update } = useBrevetProgress();
  const { label } = useGroupLabels();
  const [saved, setSaved] = useState(opened);
  const [phase, setPhase] = useState<Phase>(opened.started ? 'steps' : 'intro');
  const [level, setLevel] = useState<StampLevel>(1);
  const [notices, setNotices] = useState<Notice[]>([]);
  /** The practice is over: it is not kept any more. */
  const leaving = useRef(false);
  const noticeId = useRef(0);

  const world = useSyncExternalStore(practice.subscribe, practice.world, practice.world);
  const outgoing = useSyncExternalStore(practice.subscribe, practice.outgoing, practice.outgoing);

  const names = useMemo<GroupNames>(
    () => ({
      group: label,
      choice: (key) => {
        const option = POLL_GROUP_OPTIONS.find((o) => o.key === key);
        return option ? pollGroupName({ groupChoice: option.group, groupVariant: option.variant }, label) : key;
      },
    }),
    [label]
  );

  const tell = useCallback((notice: Omit<Notice, 'id'>) => {
    noticeId.current += 1;
    const next = { ...notice, id: noticeId.current };
    setNotices([next]);
    window.setTimeout(() => setNotices((list) => list.filter((n) => n.id !== next.id)), 9000);
  }, []);
  const onScene = useCallback(
    (scene: Scene, c: StepContext) => tell({ icon: 'message', who: scene.notice.who, text: textOf(scene.notice.text, c) }),
    [tell]
  );
  const seen = useRef(0);
  useEffect(() => {
    if (outgoing.length <= seen.current) return;
    seen.current = outgoing.length;
    // An event of the practice, told once.
    tell(noticeOf(outgoing[outgoing.length - 1]));
  }, [outgoing, tell]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!leaving.current) saveSession(id, { ...saved, world });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [id, saved, world]);

  const start = (): void => {
    setSaved((s) => ({ ...s, started: true }));
    setPhase('steps');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const restart = (): void => {
    // Loading the page again builds a new club: nothing is left of the first try.
    leaving.current = true;
    forgetSession(id);
    window.location.replace(window.location.pathname);
  };
  const quit = (): void => window.location.assign(BREVET_HOME);

  const total = mission?.steps.length ?? 0;
  const goStep = useCallback(
    (next: number) => {
      if (next >= total) setPhase('quiz');
      setSaved((s) => ({ ...s, step: Math.min(next, total) }));
    },
    [total]
  );
  const markShown = useCallback(
    (step: string) => setSaved((s) => (s.shown.includes(step) ? s : { ...s, shown: [...s.shown, step] })),
    []
  );
  const reach = useCallback((reached: string[]) => setSaved((s) => ({ ...s, reached })), []);

  const finish = (): void => {
    if (!mission) return;
    const earned = levelFor(mission.steps.filter((s) => s.done).length, saved.shown.length);
    setLevel(earned);
    update((p) => withStamp(p, mission.id, earned, new Date()));
    leaving.current = true;
    forgetSession(id);
    setPhase('end');
  };
  const endExam = (): void => {
    update((p) => withExam(p, scoreOf(saved.reached, OBJECTIVES), new Date()));
    setPhase('end');
  };

  const left = CATALOGUE.filter((m) => m.id !== mission?.id && !progress.stamps[m.id]);
  const next = mission && (left.find((m) => m.control > mission.control) ?? left[0]);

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

      <div aria-live="polite" data-brevet-coach className="brevet-notices pointer-events-none fixed inset-x-3 top-20 z-[72] flex flex-col items-center gap-2 lg:inset-x-auto lg:left-1/2 lg:w-[26rem] lg:-translate-x-1/2">
        {notices.map((n) => (
          <NoticeCard key={n.id} notice={n} onClose={() => setNotices((list) => list.filter((x) => x.id !== n.id))} />
        ))}
      </div>

      {phase === 'intro' && (mission ? <MissionIntro mission={mission} onStart={start} /> : kind === 'exam' ? <ExamIntro onStart={start} /> : <FreeIntro onStart={start} />)}

      {mission && phase === 'steps' && saved.step < total && (
        <Guided
          mission={mission}
          practice={practice}
          saved={saved}
          names={names}
          onStep={goStep}
          onShown={markShown}
          onScene={onScene}
          onRestart={restart}
          onQuit={quit}
        />
      )}
      {mission && (phase === 'quiz' || (phase === 'steps' && saved.step >= total)) && (
        <Stage label="Questions" wide>
          <Quiz
            title={mission.title}
            questions={mission.questions}
            onAnswer={(card, right) => update((p) => withAnswer(p, card, right, brusselsTodayIso()))}
            onEnd={finish}
            endLabel="Tamponner mon carnet"
          />
        </Stage>
      )}
      {mission && phase === 'end' && (
        <MissionStamped mission={mission} level={level} date={progress.stamps[mission.id]?.doneAt ?? new Date().toISOString()} next={next} allDone={left.length === 0} onRestart={restart} />
      )}

      {kind === 'exam' && phase === 'steps' && (
        <ExamPanel
          practice={practice}
          world={saved.mission}
          names={names}
          reached={saved.reached}
          onReach={reach}
          onScene={onScene}
          onEnd={endExam}
          onRestart={restart}
          onQuit={quit}
        />
      )}
      {kind === 'exam' && phase === 'end' && <ExamResult reached={saved.reached} onContinue={() => setPhase('steps')} onRestart={restart} />}

      {kind === 'free' && phase === 'steps' && <FreePanel onRestart={restart} />}
    </>
  );
}

/** The free ride asks for nothing: a small panel, that folds when it is in the way. */
function FreePanel({ onRestart }: { onRestart: () => void }): React.ReactElement {
  const [folded, setFolded] = useState(false);
  return (
    <aside
      data-brevet-coach
      data-brevet-panel
      aria-label="Sortie libre"
      className="brevet-panel-in fixed bottom-2 left-2 z-[70] flex items-center gap-2 border border-ink bg-white p-2 shadow-xl dark:border-night-line-strong dark:bg-night-2 lg:bottom-4 lg:left-4 print:hidden"
    >
      {!folded && (
        <>
          <Button size="sm" variant="outline" onClick={onRestart}>
            Remettre à zéro
          </Button>
          <LeaveLink href={BREVET_HOME} className={buttonVariants({ size: 'sm' })}>
            Le carnet
          </LeaveLink>
        </>
      )}
      <button
        type="button"
        aria-expanded={!folded}
        aria-label={folded ? 'Déplier la sortie libre' : 'Replier la sortie libre'}
        onClick={() => setFolded((v) => !v)}
        className="inline-flex size-11 items-center justify-center text-ink-2 hover:text-ink dark:text-snow-2 dark:hover:text-snow"
      >
        {folded ? <MapIcon className="size-5" aria-hidden="true" /> : <ChevronDownIcon className="size-5" aria-hidden="true" />}
      </button>
    </aside>
  );
}

const ICONS = { message: ChatBubbleLeftEllipsisIcon, site: ArrowTopRightOnSquareIcon, download: ArrowDownTrayIcon };

/** What happens on the other side: the captain who scans, a friend who answers, a file that arrives. */
function NoticeCard({ notice, onClose }: { notice: Notice; onClose: () => void }): React.ReactElement {
  const Icon = ICONS[notice.icon];
  return (
    <div
      data-brevet-notice
      className="brevet-panel-in pointer-events-auto flex w-full items-start gap-3 border border-ink bg-white py-3 pl-4 pr-1 text-ink shadow-xl dark:border-night-line-strong dark:bg-night-3 dark:text-snow"
    >
      <Icon className="mt-0.5 size-5 shrink-0 text-brand dark:text-brand-soft" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semiwide text-sm font-bold">{notice.who}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{notice.text}</p>
      </div>
      <button type="button" aria-label="Fermer" onClick={onClose} className="inline-flex size-11 shrink-0 items-center justify-center text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow">
        <XMarkIcon className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

function Guided({
  mission,
  practice,
  saved,
  names,
  onStep,
  onShown,
  onScene,
  onRestart,
  onQuit,
}: {
  mission: Mission;
  practice: Practice;
  saved: Saved;
  names: GroupNames;
  onStep: (index: number) => void;
  onShown: (step: string) => void;
  onScene: (scene: Scene, c: StepContext) => void;
  onRestart: () => void;
  onQuit: () => void;
}): React.ReactElement {
  const coach = useCoach({ practice, mission, world: saved.mission, index: saved.step, names, onStep, onShown, onScene });
  return (
    <>
      <Spotlight target={coach.lit && !coach.playing && !coach.done ? (coach.current?.el ?? null) : null} />
      <CoachPanel key={saved.step} mission={mission} index={saved.step} coach={coach} onNext={() => onStep(saved.step + 1)} onRestart={onRestart} onQuit={onQuit} />
      <GhostCursor cursor={coach.cursor} />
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
