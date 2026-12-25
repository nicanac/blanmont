'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowsUpDownIcon, ArrowRightIcon, CheckIcon, ChevronDownIcon, ChevronUpIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import type { MissionCard } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import { wait } from '@/app/lib/brevet/dom';
import { neededOf, scoreOf, type Objective } from '@/app/lib/brevet/exam';
import { playStep } from '@/app/lib/brevet/play';
import { EXAM_PASS } from '@/app/lib/brevet/progress';
import { contextOf, speedOf, startOf, type CoachedPractice, type GroupNames } from '@/app/lib/brevet/session';
import { textOf, type Scene, type StepContext } from '@/app/lib/brevet/steps';
import { cn } from '@/app/utils/cn';
import { frenchTypography } from '@/app/utils/format';
import { panelClass, PanelButton, usePaneKey } from './CoachPanel';
import { LeaveLink, MEMBERS_KIT, useCourseKit } from './course-kit';
import { ControlPost, CourseMap } from './CourseMap';
import { margin } from './MissionStages';
import { Rich } from './Rich';
import { Stage, stageTitle } from './Stage';
import { Stamp } from './Stamp';
import { closeWindows } from './use-coach';

const ARRIVAL = ROUTE.controls.length - 1;

/** The last leg: what to reach, never how. Each result is seen in the practice data as soon as it is there. */
export function ExamPanel<W>({
  objectives,
  practice,
  world,
  names,
  reached,
  onReach,
  onScene,
  onEnd,
  onRestart,
  onQuit,
}: {
  objectives: readonly Objective<W>[];
  practice: CoachedPractice<W>;
  /** Practice data at the start of the exam. */
  world: W;
  names: GroupNames;
  reached: string[];
  onReach: (ids: string[]) => void;
  onScene: (scene: Scene<W>, c: StepContext<W>) => void;
  onEnd: () => void;
  onRestart: () => void;
  onQuit: () => void;
}): React.ReactElement {
  const kit = useCourseKit();
  const needed = neededOf(objectives.length, EXAM_PASS);
  const panelRef = useRef<HTMLElement>(null);
  // The whole list at the start where there is room for it: the order is free.
  const [open, setOpen] = useState(() => window.innerWidth >= 1024);
  const [moved, setMoved] = useState(false);
  const known = useRef(reached);
  usePaneKey(panelRef);
  useEffect(() => {
    known.current = reached;
  }, [reached]);

  useEffect(() => {
    const seen = new Set<string>();
    const timer = window.setInterval(() => {
      const c = contextOf(practice, world, { world, outgoing: 0 }, names);
      for (const { id, scene } of objectives) {
        if (!scene || seen.has(id) || known.current.includes(id) || !scene.when(c)) continue;
        seen.add(id);
        window.setTimeout(() => {
          practice.play(scene, id);
          onScene(scene, contextOf(practice, world, { world, outgoing: 0 }, names));
        }, scene.after * speedOf());
      }
      const fresh = objectives.filter((o) => !known.current.includes(o.id) && o.done(c)).map((o) => o.id);
      if (fresh.length > 0) onReach([...known.current, ...fresh]);
    }, 400);
    return () => window.clearInterval(timer);
  }, [names, objectives, onReach, onScene, practice, world]);

  // The end-to-end run (tests/e2e/11-brevet.spec.ts) rides the exam with this. It is there only for a sped-up run.
  useEffect(() => {
    if (speedOf() === 1) return;
    (window as unknown as { brevetExam: () => Promise<string[]> }).brevetExam = async () => {
      const missed: string[] = [];
      for (const objective of objectives) {
        const start = startOf(practice);
        const day = (): boolean => objective.done(contextOf(practice, world, { world, outgoing: 0 }, names));
        const context = (): StepContext<W> => contextOf(practice, world, start, names);
        const go = (): void => {
          closeWindows();
          practice.go(textOf(objective.at ?? kit.start, context()));
        };
        go();
        await wait(700);
        await playStep(objective, { context, over: day, speed: 0, onCursor: () => {}, onLost: go });
        await wait(900);
        if (!day()) missed.push(objective.id);
      }
      return missed;
    };
  }, [kit.start, names, objectives, practice, world]);

  const following = objectives.find((o) => !reached.includes(o.id));
  const context = contextOf(practice, world, { world, outgoing: 0 }, names);
  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      data-brevet-coach
      data-brevet-panel
      data-reached={reached.length}
      aria-label={kit.examName}
      onKeyDown={(e) => e.key === 'Tab' && e.stopPropagation()}
      data-corner={moved ? 'top' : 'bottom'}
      className={cn(panelClass, moved ? 'max-lg:top-[4.75rem] lg:bottom-4 lg:left-4' : 'bottom-2 lg:bottom-4 lg:right-4')}
    >
      <header className="flex items-center bg-ink pl-4 text-snow dark:bg-night-3">
        <p className="min-w-0 flex-1 truncate font-narrow text-xs font-bold uppercase tracking-[0.08em] tabular-nums" aria-live="polite">
          {kit.examName}
          <span className="ml-2 text-snow-3">
            {reached.length}/{objectives.length}
          </span>
        </p>
        <PanelButton label={open ? 'Replier la liste' : 'Voir toute la liste'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? <ChevronDownIcon /> : <ChevronUpIcon />}
        </PanelButton>
        <PanelButton label="Changer de côté" onClick={() => setMoved((v) => !v)}>
          <ArrowsUpDownIcon className="lg:rotate-90" />
        </PanelButton>
        <PanelButton label="Recommencer l’épreuve" onClick={onRestart}>
          <ArrowPathIcon />
        </PanelButton>
        <PanelButton label="Quitter" onClick={onQuit}>
          <XMarkIcon />
        </PanelButton>
      </header>
      {/* One segment per objective, as the kilometres of a scale bar. */}
      <div className="flex h-1.5 border-b border-ink bg-white dark:border-night-line-strong dark:bg-night-2" aria-hidden="true">
        {objectives.map((o, i) => (
          <span key={o.id} className={cn('flex-1 border-r border-ink last:border-r-0 dark:border-night-line-strong', i < reached.length && 'bg-brand-vif')} />
        ))}
      </div>
      <ul className={cn('divide-y divide-line dark:divide-night-line', open && 'max-h-[52dvh] overflow-y-auto overscroll-contain')} data-lenis-prevent>
        {(open ? objectives : following ? [following] : []).map((o) => (
          <Row key={o.id} objective={o} done={reached.includes(o.id)} context={context} />
        ))}
      </ul>
      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 dark:border-night-line">
        <Button size="sm" variant={reached.length >= needed ? 'default' : 'outline'} onClick={onEnd} data-brevet-end>
          Passer la ligne
        </Button>
        <p className="min-w-0 flex-1 text-xs text-ink-3 dark:text-snow-3">
          {reached.length >= needed ? 'C’est gagné. Vous pouvez viser le sans-faute.' : `Il en faut ${needed} pour le brevet.`}
        </p>
      </footer>
    </aside>
  );
}

function Row<W>({ objective, done, context }: { objective: Objective<W>; done: boolean; context: StepContext<W> }): React.ReactElement {
  return (
    <li className="flex gap-3 px-4 py-3">
      <span
        className={cn(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border',
          done ? 'border-vert bg-vert text-white' : 'border-line-strong dark:border-night-line-strong'
        )}
      >
        {done && <CheckIcon className="stamp-in size-3.5" strokeWidth={3} aria-label="Atteint" />}
      </span>
      <div className="min-w-0">
        <p className={cn('text-sm font-bold', done ? 'text-ink-3 dark:text-snow-3' : 'text-ink dark:text-snow')}>{frenchTypography(textOf(objective.title, context))}</p>
        {!done && (
          <p className="mt-0.5 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
            <Rich text={textOf(objective.text, context)} />
          </p>
        )}
      </div>
    </li>
  );
}

export function ExamIntro({ total, onStart }: { total: number; onStart: () => void }): React.ReactElement {
  const needed = neededOf(total, EXAM_PASS);
  return (
    <Stage
      label="Le grand samedi"
      map={
        <CourseMap ridden={ARRIVAL - 1} leg={ARRIVAL - 1} focus={{ x: 50, y: 48 }} zoom="calc(3.6 * max(100cqw, 100cqh))">
          <ControlPost control={ARRIVAL - 1} state="done" />
          <ControlPost control={ARRIVAL} state="next">
            <span className="sr-only">Arrivée</span>
            <span aria-hidden="true">★</span>
          </ControlPost>
        </CourseMap>
      }
    >
      <h1 className={stageTitle}>Le grand samedi</h1>
      <p className={cn(margin, 'mt-3')}>Mont-Saint-Guibert – Blanmont · l’épreuve</p>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        Une semaine de club, sans capitaine. Vous avez {total} choses à faire, dans l’ordre qui vous plaît. Le
        site les reconnaît dès qu’elles sont faites, quel que soit votre chemin.
      </p>
      <p className="mt-4 border-l-2 border-brand pl-4 text-sm leading-relaxed">
        {needed} sur {total} donnent le brevet. Prenez votre temps : il n’y a pas de chrono dans un brevet, on
        arrive.
      </p>
      <div className="action-row mt-7 flex flex-wrap gap-3">
        <Button size="lg" onClick={onStart} rightIcon={ArrowRightIcon} data-brevet-start>
          Dernière étape
        </Button>
        <LeaveLink href={MEMBERS_KIT.home} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Le carnet
        </LeaveLink>
      </div>
    </Stage>
  );
}

export function ExamResult<W>({
  objectives,
  reached,
  win,
  map,
  onContinue,
  onRestart,
}: {
  objectives: readonly Objective<W>[];
  reached: string[];
  /** What the person can do now, said when they pass. */
  win: string;
  /** Drawn behind the stamp of the arrival. */
  map: (passed: boolean, score: number) => React.ReactNode;
  onContinue: () => void;
  onRestart: () => void;
}): React.ReactElement {
  const kit = useCourseKit();
  const cardOf = (id: string): MissionCard | undefined => kit.cards.find((m) => m.id === id);
  const needed = neededOf(objectives.length, EXAM_PASS);
  const score = scoreOf(reached, objectives);
  const passed = score >= EXAM_PASS;
  const missed = objectives.filter((o) => !reached.includes(o.id));
  return (
    <Stage
      label="Résultat de l’épreuve"
      map={map(passed, score)}
    >
      <h1 className={stageTitle}>{passed ? 'Brevet réussi' : 'La ligne n’est plus loin'}</h1>
      <p className={cn(margin, 'mt-3')}>
        {reached.length} sur {objectives.length} · {score} %
      </p>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        {passed
          ? win
          : `Il en faut ${needed}. Revoyez les contrôles ci-dessous, ou reprenez l’épreuve où vous en étiez : rien n’est perdu.`}
      </p>
      {missed.length > 0 && (
        <ul className="mt-5 border-t border-line text-sm dark:border-night-line">
          {missed.map((o) => {
            const card = cardOf(o.review);
            return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 border-b border-line dark:border-night-line">
              <span className="py-2 text-ink-2 dark:text-snow-2">{typeof o.title === 'string' ? o.title : card?.title}</span>
              {card && (
                <LeaveLink
                  href={kit.hrefOf(card.id)}
                  className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline-offset-4 hover:underline dark:text-brand-soft"
                >
                  {kit.routeOf(card).controls[card.control].name}
                </LeaveLink>
              )}
            </li>
            );
          })}
        </ul>
      )}
      <div className="action-row mt-7 flex flex-wrap gap-3">
        {passed ? (
          <LeaveLink href={kit.certificate} className={buttonVariants({ size: 'lg' })}>
            Voir mon diplôme
          </LeaveLink>
        ) : (
          <Button size="lg" onClick={onContinue}>
            Reprendre l’épreuve
          </Button>
        )}
        <LeaveLink href={kit.home} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Le carnet
        </LeaveLink>
      </div>
      <button
        type="button"
        onClick={onRestart}
        className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2 underline-offset-4 hover:underline dark:text-snow-2"
      >
        <ArrowPathIcon className="size-4" aria-hidden="true" />
        Recommencer à zéro
      </button>
    </Stage>
  );
}

/** The arrival of the members' loop, stamped when the exam is passed. */
export function MembersArrival({ passed, score }: { passed: boolean; score: number }): React.ReactElement {
  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-paper dark:bg-night">
          <CourseMap ridden={passed ? ARRIVAL : ARRIVAL - 1} focus={{ x: 57, y: 62 }} zoom="calc(1.5 * min(100cqw, 100cqh))" className="opacity-60" />
          {passed && <Stamp control={ARRIVAL} level={score === 100 ? 3 : 2} date={new Date().toISOString()} animated className="relative h-[86%] max-h-80 w-auto" />}
        </div>
  );
}
