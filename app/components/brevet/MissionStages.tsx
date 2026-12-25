'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowRightIcon, CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import type { MissionCard } from '@/app/lib/brevet/catalogue';
import type { Route } from '@/app/lib/brevet/course';
import type { StampLevel } from '@/app/lib/brevet/progress';
import type { Mission, Question } from '@/app/lib/brevet/steps';
import { cn } from '@/app/utils/cn';
import { formatKm, formatMeters, frenchTypography } from '@/app/utils/format';
import { LeaveLink, useCourseKit } from './course-kit';
import { ControlPost, CourseMap } from './CourseMap';
import { Rich } from './Rich';
import { Stage, stageTitle } from './Stage';
import { LEVELS, Stamp } from './Stamp';

/** Facts in the margin of a stage. */
export const margin = 'font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 tabular-nums dark:text-snow-3';

const quiet =
  'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline dark:text-snow-2 dark:hover:text-snow [&>svg]:size-4';

/** The leg that leads to the control, plotted in front of the learner. */
export function LegMap({ route, control }: { route: Route; control: number }): React.ReactElement {
  const [from, to] = [route.controls[control - 1], route.controls[control]];
  // The leg fills the frame: its own size on the sheet decides the zoom.
  const span = Math.max(Math.abs(from.x - to.x) * 0.9, Math.abs(from.y - to.y), 7);
  const zoom = Math.round(5200 / span) / 100;
  return (
    <CourseMap route={route} ridden={control - 1} leg={control - 1} focus={{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }} zoom={`calc(${zoom} * min(100cqw, 100cqh))`} labels={0}>
      <ControlPost route={route} control={control - 1} state="done" />
      <ControlPost route={route} control={control} state="next" />
    </CourseMap>
  );
}

export function MissionIntro<W>({
  mission,
  onStart,
  busy = false,
  error,
  inline,
}: {
  mission: Pick<Mission<W>, 'id' | 'control' | 'title' | 'intro' | 'promise' | 'minutes' | 'steps'>;
  onStart: () => void;
  /** The invented club is being built on the server. */
  busy?: boolean;
  error?: string;
  inline?: boolean;
}): React.ReactElement {
  const kit = useCourseKit();
  const route = kit.routeOf(mission);
  const [from, to] = [route.controls[mission.control - 1], route.controls[mission.control]];
  return (
    <Stage inline={inline} label={mission.title} map={<LegMap route={route} control={mission.control} />}>
      <h1 className={stageTitle}>{mission.title}</h1>
      <p className={cn(margin, 'mt-3')}>
        {from.name} – {to.name} · {formatKm(to.km - from.km)} km
      </p>
      <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
        <Rich text={mission.intro} />
      </p>
      <dl className="mt-6 border-y border-line dark:border-night-line">
        <Fact term="Au contrôle, vous saurez">{mission.promise}</Fact>
        <Fact term="Durée">
          {mission.minutes} minutes, {mission.steps.length} étapes
        </Fact>
      </dl>
      <div className="action-row mt-7 flex flex-wrap gap-3">
        <Button size="lg" onClick={onStart} disabled={busy} rightIcon={ArrowRightIcon} data-brevet-start>
          {busy ? 'On prépare le club…' : 'C’est parti'}
        </Button>
        <LeaveLink href={kit.home} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Le carnet
        </LeaveLink>
      </div>
      {error && (
        <p role="alert" className="mt-4 border-l-2 border-brand pl-3 text-sm leading-relaxed">
          {error}
        </p>
      )}
    </Stage>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="grid gap-x-4 gap-y-0.5 border-b border-line py-3 last:border-b-0 sm:grid-cols-[8rem_1fr] dark:border-night-line">
      <dt className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">{term}</dt>
      <dd className="text-sm leading-relaxed">{children}</dd>
    </div>
  );
}

/** Two or three questions from memory. A wrong answer is explained, and comes back later in the review. */
export function Quiz({
  questions,
  title,
  onAnswer,
  onEnd,
  endLabel,
  heading: Heading = 'h1',
}: {
  questions: readonly Question[];
  title: string;
  onAnswer: (id: string, right: boolean) => void;
  onEnd: () => void;
  endLabel: string;
  /** `h2` under the title of a page. */
  heading?: 'h1' | 'h2';
}): React.ReactElement {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const nextRef = useRef<HTMLDivElement>(null);
  const question = questions[index];
  /** The answers change place each time: what is remembered is the answer, not its position. */
  const [orders] = useState(() =>
    questions.map((q) =>
      q.options
        .map((_, i) => ({ i, at: Math.random() }))
        .sort((a, b) => a.at - b.at)
        .map((o) => o.i)
    )
  );
  const last = index === questions.length - 1;
  useEffect(() => {
    if (picked !== null) nextRef.current?.querySelector('button')?.focus();
  }, [picked]);
  return (
    <div>
      <Heading className="font-semiwide text-xl font-bold leading-snug text-balance sm:text-2xl">{frenchTypography(question.ask)}</Heading>
      <p className={cn(margin, 'mt-3')}>
        {title} · question {index + 1} sur {questions.length}
      </p>
      <ul className="mt-6 border-t border-line dark:border-night-line">
        {orders[index].map((i, place) => {
          const option = question.options[i];
          const right = picked !== null && i === question.answer;
          const wrong = picked === i && i !== question.answer;
          return (
            <li key={option} className="border-b border-line dark:border-night-line">
              <button
                type="button"
                disabled={picked !== null}
                data-answer={i}
                onClick={() => {
                  setPicked(i);
                  onAnswer(question.id, i === question.answer);
                }}
                className={cn(
                  'flex min-h-14 w-full items-center gap-4 px-2 py-3 text-left text-base font-semibold transition-colors',
                  picked === null && 'cursor-pointer hover:bg-paper-2 dark:hover:bg-night-3',
                  right && 'bg-vert-tint text-vert-strong dark:bg-vert/20 dark:text-vert-vif',
                  wrong && 'bg-brand-tint text-brand-strong dark:bg-brand/15 dark:text-brand-soft',
                  picked !== null && !right && !wrong && 'text-ink-3 dark:text-snow-3'
                )}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-sm border border-current font-narrow text-xs font-extrabold" aria-hidden="true">
                  {right ? <CheckIcon className="size-4" strokeWidth={2.5} /> : wrong ? <XMarkIcon className="size-4" strokeWidth={2.5} /> : 'ABCD'[place]}
                </span>
                <span className="min-w-0 flex-1">
                  {frenchTypography(option)}
                  {right && <span className="sr-only"> (bonne réponse)</span>}
                  {wrong && <span className="sr-only"> (mauvaise réponse)</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite">
        {picked !== null && (
          <p className="mt-5 border-l-2 border-ambre pl-4 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
            <strong className="block text-ink dark:text-snow">{picked === question.answer ? 'Exact.' : 'Pas tout à fait.'}</strong>
            <Rich text={question.because} />
          </p>
        )}
      </div>
      <div ref={nextRef} className="mt-6 flex min-h-12">
        {picked !== null && (
          <Button
            size="lg"
            className="max-sm:w-full"
            data-brevet-next
            onClick={() => {
              if (last) return onEnd();
              setIndex(index + 1);
              setPicked(null);
            }}
          >
            {last ? endLabel : 'Question suivante'}
          </Button>
        )}
      </div>
    </div>
  );
}

const WORDS: Record<StampLevel, string> = {
  3: 'Contrôle passé seul, du début à la fin.',
  2: 'Contrôle passé avec quelques relais. Refaites-le seul pour un tampon rouge.',
  1: 'Vous avez tout vu dans la roue du capitaine. La prochaine fois, prenez le vent : le tampon passera au rouge.',
};

/** The page of the logbook, stamped. */
export function MissionStamped<W>({
  mission,
  level,
  date,
  next,
  allDone,
  onRestart,
}: {
  mission: Mission<W>;
  level: StampLevel;
  date: string;
  next?: MissionCard;
  allDone: boolean;
  onRestart: () => void;
}): React.ReactElement {
  const kit = useCourseKit();
  const route = kit.routeOf(mission);
  const control = route.controls[mission.control];
  return (
    <Stage
      label="Contrôle tamponné"
      map={
        <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-paper dark:bg-night">
          <CourseMap
            route={route}
            ridden={mission.control}
            focus={{ x: control.x, y: control.y }}
            zoom="calc(3.4 * max(100cqw, 100cqh))"
            className="opacity-35"
          />
          <Stamp control={mission.control} post={control} mark={kit.markOf(mission)} level={level} date={date} animated className="relative h-[86%] max-h-80 w-auto" />
        </div>
      }
    >
      <h1 className={stageTitle}>{control.name}, tamponné</h1>
      <p className={cn(margin, 'mt-3')}>
        Km {formatKm(control.km)} · altitude {formatMeters(control.alt)} m
      </p>
      <p className={cn('mt-3 text-sm font-semibold', LEVELS[level].ink)}>{WORDS[level]}</p>
      <h2 className="mt-6 font-semiwide text-base font-bold">À garder en poche</h2>
      <ul className="mt-2 space-y-2 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
        {mission.keep.map((keepLine) => (
          <li key={keepLine} className="border-l-2 border-brand pl-3">
            <Rich text={keepLine} />
          </li>
        ))}
      </ul>
      <div className="action-row mt-7 flex flex-wrap gap-3">
        <LeaveLink
          href={next ? kit.hrefOf(next.id) : allDone ? kit.exam : kit.home}
          className={cn(buttonVariants({ size: 'lg' }), 'max-w-full')}
          data-brevet-next
        >
          <span className="truncate">
            {next ? `Vers ${kit.routeOf(next).controls[next.control].name}` : allDone ? kit.examStart : 'Voir le carnet'}
          </span>
          <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
        </LeaveLink>
        {(next || allDone) && (
          <LeaveLink href={kit.home} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Le carnet
          </LeaveLink>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-6">
        {mission.teaches[0] && (
          <LeaveLink href={mission.teaches[0]} className={quiet}>
            Le faire pour de vrai
          </LeaveLink>
        )}
        <button type="button" onClick={onRestart} className={quiet}>
          <ArrowPathIcon aria-hidden="true" />
          Refaire ce contrôle
        </button>
      </div>
    </Stage>
  );
}
