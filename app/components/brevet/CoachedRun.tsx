'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChatBubbleLeftEllipsisIcon, ArrowTopRightOnSquareIcon, ArrowDownTrayIcon, ChevronDownIcon, MapIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { scoreOf, type Objective } from '@/app/lib/brevet/exam';
import type { Outgoing } from '@/app/lib/brevet/practice';
import { levelFor, withAnswer, withExam, withStamp, type StampLevel } from '@/app/lib/brevet/progress';
import type { CoachedPractice, GroupNames, SavedRun } from '@/app/lib/brevet/session';
import { textOf, type Mission, type Scene, type StepContext } from '@/app/lib/brevet/steps';
import { POLL_GROUP_OPTIONS, pollGroupName } from '@/app/lib/poll-slots';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { CoachPanel } from './CoachPanel';
import { LeaveLink, useCourseKit } from './course-kit';
import { ExamPanel, ExamResult } from './ExamStages';
import { MissionStamped, Quiz } from './MissionStages';
import { GhostCursor, Spotlight } from './Spotlight';
import { Stage } from './Stage';
import type { BrevetProgressState } from './use-progress';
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
  if (item.kind === 'page') return { icon: 'site', who: 'La page publique', text: 'Dans la vraie administration, elle s’ouvre dans un nouvel onglet. Ici, on reste sur le club inventé.' };
  if (item.kind === 'print') return { icon: 'download', who: 'Impression', text: 'Dans la vraie administration, la fenêtre d’impression s’ouvre maintenant.' };
  if (item.kind === 'message') return { icon: 'message', who: item.what, text: 'Sur le vrai site, votre messagerie s’ouvre avec le message prêt à envoyer. Ici, rien ne part.' };
  return {
    icon: 'site',
    who: item.kind === 'site' ? item.what : 'Une autre application',
    text: 'Sur le vrai site, ce lien ouvre une autre application. Vous restez dans l’entraînement.',
  };
}

/**
 * What happens around the practised screens, on the member side as in the back office: the coach, what others do, the
 * questions, the stamp, the exam. The screens themselves, and what stands in for the club, belong to the caller.
 */
export function CoachedRun<W>({
  kind,
  mission,
  objectives,
  practice,
  opened,
  progress: { progress, update },
  intro,
  exam,
  onSave,
  onRestart,
}: {
  kind: PracticeKind;
  mission?: Mission<W>;
  objectives: readonly Objective<W>[];
  practice: CoachedPractice<W>;
  opened: SavedRun<W>;
  progress: Pick<BrevetProgressState, 'progress' | 'update'>;
  /** Shown over the first screen until the person starts. */
  intro?: (start: () => void) => React.ReactNode;
  exam: { win: string; map: (passed: boolean, score: number) => React.ReactNode };
  /** Keeps the run for a reload; null when it is over. */
  onSave: (run: SavedRun<W> | null) => void;
  onRestart: () => void;
}): React.ReactElement {
  const kit = useCourseKit();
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
    (scene: Scene<W>, c: StepContext<W>) => tell({ icon: 'message', who: scene.notice.who, text: textOf(scene.notice.text, c) }),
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
      if (!leaving.current) onSave(saved);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [onSave, saved, world]);

  const start = (): void => {
    setSaved((s) => ({ ...s, started: true }));
    setPhase('steps');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const restart = (): void => {
    // A new club: nothing is left of the first try.
    leaving.current = true;
    onSave(null);
    onRestart();
  };
  const quit = (): void => (kit.leave ?? ((href) => window.location.assign(href)))(kit.home);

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
    onSave(null);
    setPhase('end');
  };
  const endExam = (): void => {
    update((p) => withExam(p, scoreOf(saved.reached, objectives), new Date()));
    setPhase('end');
  };

  const at = kit.cards.findIndex((m) => m.id === mission?.id);
  const left = kit.cards.filter((m) => m.id !== mission?.id && !progress.stamps[m.id]);
  const next = mission && (left.find((m) => kit.cards.indexOf(m) > at) ?? left[0]);

  return (
    <>
      <div aria-live="polite" data-brevet-coach className="brevet-notices pointer-events-none fixed inset-x-3 top-20 z-[72] flex flex-col items-center gap-2 lg:inset-x-auto lg:left-1/2 lg:w-[26rem] lg:-translate-x-1/2">
        {notices.map((n) => (
          <NoticeCard key={n.id} notice={n} onClose={() => setNotices((list) => list.filter((x) => x.id !== n.id))} />
        ))}
      </div>

      {phase === 'intro' && intro?.(start)}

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
          objectives={objectives}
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
      {kind === 'exam' && phase === 'end' && <ExamResult objectives={objectives} reached={saved.reached} win={exam.win} map={exam.map} onContinue={() => setPhase('steps')} onRestart={restart} />}

      {kind === 'free' && phase === 'steps' && <FreePanel onRestart={restart} />}
    </>
  );
}

/** The free ride asks for nothing: a small panel, that folds when it is in the way. */
function FreePanel({ onRestart }: { onRestart: () => void }): React.ReactElement {
  const kit = useCourseKit();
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
          <LeaveLink href={kit.home} className={buttonVariants({ size: 'sm' })}>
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

function Guided<W>({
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
  mission: Mission<W>;
  practice: CoachedPractice<W>;
  saved: SavedRun<W>;
  names: GroupNames;
  onStep: (index: number) => void;
  onShown: (step: string) => void;
  onScene: (scene: Scene<W>, c: StepContext<W>) => void;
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
