'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowRightIcon, CheckIcon, PlayCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import { SignalDemo } from './SignalDemo';
import {
  SignalDeviationIcon,
  SignalIntersectionIcon,
  SignalPotholeIcon,
  SignalRelayIcon,
  SignalSingleFileIcon,
  SignalStopIcon,
  SignalVehicleIcon,
} from './SignalIcons';
import { SIGNAL_CATEGORIES, SIGNALS, buildQuiz, type QuizQuestion, type Signal, type SignalCategory } from './data';

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  trou: SignalPotholeIcon,
  obstacle: SignalDeviationIcon,
  ralentissement: SignalStopIcon,
  'voiture-face': SignalVehicleIcon,
  'voiture-arriere': SignalVehicleIcon,
  file: SignalSingleFileIcon,
  carrefour: SignalIntersectionIcon,
  relais: SignalRelayIcon,
};

const formatCalls = (signal: Signal): string => signal.calls.map((c) => `« ${c} »`).join(' ou ');

function SignalGlyph({ signal, size = 'md' }: { signal: Signal; size?: 'md' | 'lg' }): React.ReactElement {
  const Icon = ICONS[signal.id];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-sm border border-line bg-paper text-brand dark:border-night-line dark:bg-night',
        size === 'lg' ? 'size-16' : 'size-12'
      )}
    >
      <Icon className={size === 'lg' ? 'size-9' : 'size-7'} />
    </span>
  );
}

function Lexicon(): React.ReactElement {
  const [filter, setFilter] = useState<SignalCategory | 'all'>('all');
  /** The signal whose demo is open (one at a time: a single clip plays). */
  const [open, setOpen] = useState<string | null>(null);
  const baseId = useId();
  const shown = SIGNALS.filter((s) => filter === 'all' || s.category === filter);
  const filters: { id: SignalCategory | 'all'; label: string; count: number }[] = [
    { id: 'all', label: 'Tous', count: SIGNALS.length },
    ...SIGNAL_CATEGORIES.map((c) => ({ ...c, count: SIGNALS.filter((s) => s.category === c.id).length })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer les signaux">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-2 transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3 dark:aria-pressed:border-snow dark:aria-pressed:bg-snow dark:aria-pressed:text-night"
          >
            {f.label}
            <span className="tabular-nums opacity-70">{f.count}</span>
          </button>
        ))}
      </div>

      {/* Printed like a map legend: symbol, call, gesture, what the group does. */}
      <div className="hidden grid-cols-12 gap-4 border-b border-ink pb-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:border-snow-3 dark:text-snow-3 lg:grid" aria-hidden="true">
        <span className="col-span-5 pl-16">Situation et annonce</span>
        <span className="col-span-4">Geste</span>
        <span className="col-span-3">Le groupe</span>
      </div>
      <ul className="divide-y divide-line border-b border-line dark:divide-night-line dark:border-night-line">
        {shown.map((signal) => {
          const isOpen = open === signal.id;
          const panelId = `${baseId}-demo-${signal.id}`;
          return (
            <li key={signal.id} className="grid gap-3 py-4 transition-colors hover:bg-paper-2/60 dark:hover:bg-night-3/50 lg:grid-cols-12 lg:gap-4">
              <div className="flex gap-4 lg:col-span-5">
                <SignalGlyph signal={signal} />
                <div className="min-w-0">
                  <p className="font-semiwide text-lg font-extrabold uppercase leading-tight text-brand-strong dark:text-brand-soft">
                    {formatCalls(signal)}
                  </p>
                  <h3 className="mt-0.5 text-sm font-bold text-ink dark:text-snow">{signal.title}</h3>
                  {/* The demo: the gesture on the bike and the group from above (motion/signal-demos). */}
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpen(isOpen ? null : signal.id)}
                    className="group mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-line px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:border-ink aria-expanded:border-ink aria-expanded:bg-ink aria-expanded:text-white dark:border-night-line dark:text-snow dark:hover:border-snow-3 dark:aria-expanded:border-snow dark:aria-expanded:bg-snow dark:aria-expanded:text-night"
                  >
                    <PlayCircleIcon className="size-4 transition-transform group-hover:translate-x-0.5 group-aria-expanded:hidden" aria-hidden="true" />
                    {isOpen ? 'Masquer la démo' : 'Voir la démo'}
                  </button>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2 lg:col-span-4">
                <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3 lg:sr-only">Geste : </span>
                {signal.gesture}
              </p>
              <p className="text-sm font-medium leading-relaxed text-ink dark:text-snow lg:col-span-3">
                <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3 lg:sr-only">Le groupe : </span>
                {signal.action}
              </p>
              {isOpen && (
                <div id={panelId} className="lg:col-span-12 lg:pl-16">
                  <SignalDemo id={signal.id} label={`${signal.title}. Geste : ${signal.gesture} Le groupe : ${signal.action}`} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Quiz({ scopeRef }: { scopeRef: React.RefObject<HTMLDivElement | null> }): React.ReactElement {
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => buildQuiz());
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLParagraphElement>(null);
  const done = index >= questions.length;
  const question = questions[index];

  const answer = useCallback(
    (id: string) => {
      if (picked || !question) return;
      setPicked(id);
      if (id === question.signal.id) setScore((s) => s + 1);
    },
    [picked, question]
  );

  const next = (): void => {
    setPicked(null);
    setIndex((i) => i + 1);
  };

  const restart = (): void => {
    setQuestions(buildQuiz());
    setIndex(0);
    setPicked(null);
    setScore(0);
  };

  // Keys 1 to 3 answer, so the test can be run without the pointer: only while focus is in
  // this block (its tabs included), and never with a modifier (Ctrl/Cmd+1 switches tabs).
  useEffect(() => {
    if (done || picked) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (!target || !scopeRef.current?.contains(target)) return;
      if (target.closest('input, textarea, [contenteditable="true"]')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 3 && question) answer(question.options[n - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, done, picked, question, scopeRef]);

  useEffect(() => {
    if (picked) nextRef.current?.focus();
  }, [picked]);

  useEffect(() => {
    if (index > 0) headingRef.current?.focus();
  }, [index]);

  if (done) {
    const perfect = score === questions.length;
    return (
      <div className="corner-ticks space-y-4 border border-line bg-white p-6 text-center dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)] sm:p-10">
        <p ref={headingRef} tabIndex={-1} className="font-wide text-6xl font-extrabold tabular-nums text-ink outline-none dark:text-snow">
          {score}/{questions.length}
        </p>
        <p className="mx-auto max-w-md text-base text-ink-2 dark:text-snow-2">
          {perfect
            ? 'Sans faute. Vous connaissez les annonces du peloton.'
            : 'Relisez les signaux manqués dans le lexique, puis refaites le test.'}
        </p>
        <button
          type="button"
          onClick={restart}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-ink px-5 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-[background-color,color,translate] hover:bg-ink hover:text-white active:translate-y-px dark:border-snow dark:text-snow dark:hover:bg-snow dark:hover:text-night"
        >
          <ArrowPathIcon className="size-4" aria-hidden="true" />
          Refaire le test
        </button>
      </div>
    );
  }

  const correct = picked === question.signal.id;

  return (
    <div className="grid gap-6 border border-line bg-white p-5 dark:border-night-line dark:bg-night-2 sm:p-7 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <div className="flex items-center justify-between font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 tabular-nums dark:text-snow-3">
          <span>
            Question {index + 1}/{questions.length}
          </span>
          <span>Score {score}</span>
        </div>
        {/* A scale strip that fills with the questions already answered. */}
        <div aria-hidden="true" className="flex gap-1">
          {questions.map((q, i) => (
            <span key={q.signal.id} className={cn('h-1 flex-1', i < index ? 'bg-ink dark:bg-snow' : i === index ? 'bg-brand' : 'bg-line dark:bg-night-line')} />
          ))}
        </div>
        <div className="flex gap-4">
          <SignalGlyph signal={question.signal} size="lg" />
          <div>
            <p ref={headingRef} tabIndex={-1} className="font-semiwide text-lg font-bold text-ink outline-none dark:text-snow">
              {question.signal.title}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{question.signal.gesture}</p>
          </div>
        </div>
      </div>

      <fieldset className="space-y-2 lg:col-span-7">
        <legend className="mb-3 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
          Que criez-vous ? <span className="normal-case tracking-normal">(touches 1, 2, 3)</span>
        </legend>
        {question.options.map((option, i) => {
          const isAnswer = option.id === question.signal.id;
          const isPicked = option.id === picked;
          return (
            <button
              key={option.id}
              type="button"
              disabled={picked !== null}
              onClick={() => answer(option.id)}
              className={cn(
                'flex min-h-14 w-full items-center gap-4 rounded-md border px-4 text-left transition-[border-color,background-color,translate] active:translate-y-px disabled:cursor-default',
                picked === null && 'border-line hover:border-ink dark:border-night-line dark:hover:border-snow-3',
                picked !== null && isAnswer && 'border-vert bg-vert-tint dark:bg-vert/20',
                picked !== null && isPicked && !isAnswer && 'border-brand bg-brand-tint dark:bg-brand/15',
                picked !== null && !isAnswer && !isPicked && 'border-line opacity-60 dark:border-night-line'
              )}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-sm border border-current font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3">
                {i + 1}
              </span>
              <span className="flex-1 font-semiwide text-base font-bold uppercase text-ink dark:text-snow">{formatCalls(option)}</span>
              {picked !== null && isAnswer && <CheckIcon className="size-5 text-vert-strong dark:text-vert-vif" aria-label="Bonne réponse" />}
              {picked !== null && isPicked && !isAnswer && <XMarkIcon className="size-5 text-brand-strong dark:text-brand-soft" aria-label="Votre réponse" />}
            </button>
          );
        })}

        <div aria-live="polite" className="min-h-6 pt-2">
          {picked && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={cn('text-sm font-semibold', correct ? 'text-vert-strong dark:text-vert-vif' : 'text-brand-strong dark:text-brand-soft')}>
                {correct ? 'Exact.' : `Non : on crie ${formatCalls(question.signal)}.`}{' '}
                <span className="font-normal text-ink-2 dark:text-snow-2">{question.signal.action}</span>
              </p>
              <button
                ref={nextRef}
                type="button"
                onClick={next}
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-ink px-4 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-white transition-[background-color,translate] hover:bg-ink-2 active:translate-y-px dark:bg-snow dark:text-night dark:hover:bg-snow-2"
              >
                {index + 1 === questions.length ? 'Voir le score' : 'Suivante'}
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </fieldset>
    </div>
  );
}

const MODES = [
  { id: 'lexique', label: 'Lexique' },
  { id: 'test', label: 'S’entraîner' },
] as const;

/** The eight calls of the peloton, as a filterable legend and as a self-test. */
export default function SignalLexicon(): React.ReactElement {
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('lexique');
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  const onTabKey = (e: React.KeyboardEvent, index: number): void => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIndex = (index + (e.key === 'ArrowRight' ? 1 : -1) + MODES.length) % MODES.length;
    setMode(MODES[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div ref={rootRef} className="space-y-6">
      <div role="tablist" aria-label="Mode" className="inline-flex border border-ink dark:border-snow-3">
        {MODES.map((m, i) => (
          <button
            key={m.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            id={`${baseId}-tab-${m.id}`}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            aria-controls={`${baseId}-panel`}
            tabIndex={mode === m.id ? 0 : -1}
            onClick={() => setMode(m.id)}
            onKeyDown={(e) => onTabKey(e, i)}
            className="min-h-11 px-5 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 aria-selected:bg-ink aria-selected:text-white dark:text-snow dark:hover:bg-night-3 dark:aria-selected:bg-snow dark:aria-selected:text-night"
          >
            {m.label}
          </button>
        ))}
      </div>
      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${mode}`}>
        {mode === 'lexique' ? <Lexicon /> : <Quiz scopeRef={rootRef} />}
      </div>
    </div>
  );
}
