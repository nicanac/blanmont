'use client';

import React, { useState } from 'react';
import { buttonVariants } from '@/app/components/ui/Button';
import { nextDue, withAnswer, type CourseId } from '@/app/lib/brevet/progress';
import { dueQuestions, knownQuestions, type ReviewQuestion } from '@/app/lib/brevet/review';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { formatRideDay, pluralize } from '@/app/utils/format';
import { useCourseKit } from './course-kit';
import { Quiz } from './MissionStages';
import { useBrevetProgress } from './use-progress';

const link =
  'inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline-offset-4 hover:underline dark:text-brand-soft';

/** « La révision du matin »: the questions that are due today, five at most. */
export function Review({ course = 'members', bank }: { course?: CourseId; bank: readonly ReviewQuestion[] }): React.ReactElement {
  const kit = useCourseKit();
  const { progress, ready, update } = useBrevetProgress(course);
  const today = brusselsTodayIso();
  // The list of the sitting is taken once: answering moves the questions away from today.
  const [sitting, setSitting] = useState<ReviewQuestion[] | null>(null);
  const [wrong, setWrong] = useState<ReviewQuestion[]>([]);
  const [over, setOver] = useState(false);
  if (!ready) return <p className="min-h-72 text-sm text-ink-3 dark:text-snow-3">On ouvre votre carnet…</p>;

  const due = dueQuestions(bank, progress, today);
  const start = (questions: ReviewQuestion[]): void => {
    setSitting(questions);
    setWrong([]);
    setOver(false);
  };
  const upcoming = nextDue(progress);
  const comingBack = upcoming && upcoming > today ? `La prochaine question revient ${formatRideDay(upcoming)}.` : '';

  if (sitting && !over) {
    return (
      <div className="max-w-2xl">
        <Quiz
          key={sitting.map((q) => q.id).join()}
          heading="h2"
          title="Révision"
          questions={sitting}
          endLabel="Terminer"
          onAnswer={(id, right) => {
            const question = sitting.find((q) => q.id === id);
            if (!right && question) setWrong((list) => [...list, question]);
            update((p) => withAnswer(p, id, right, today));
          }}
          onEnd={() => setOver(true)}
        />
      </div>
    );
  }
  if (sitting) {
    const right = sitting.length - wrong.length;
    return (
      <div role="status">
        <h2 className="font-semiwide text-xl font-bold sm:text-2xl">
          {right} sur {sitting.length}
        </h2>
        <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
          {wrong.length === 0 ? 'Rien d’oublié. ' : 'Les questions ratées reviennent demain. '}
          {comingBack}
        </p>
        {wrong.length > 0 && (
          <ul className="mt-4 border-t border-line dark:border-night-line">
            {[...new Map(wrong.map((q) => [q.mission.id, q.mission])).values()].map((m) => (
              <li key={m.id} className="border-b border-line dark:border-night-line">
                <a href={kit.hrefOf(m.id)} className={link}>
                  Revoir : {m.title}
                </a>
              </li>
            ))}
          </ul>
        )}
        <div className="action-row mt-6 flex flex-wrap gap-3">
          {due.length > 0 ? (
            <button type="button" className={buttonVariants({ size: 'lg' })} onClick={() => start(due)}>
              Continuer
            </button>
          ) : null}
          <a href={kit.home} className={buttonVariants({ variant: due.length > 0 ? 'outline' : 'default', size: 'lg' })}>
            Le carnet
          </a>
        </div>
      </div>
    );
  }
  const known = knownQuestions(bank, progress);
  return (
    <div>
      <h2 className="font-semiwide text-xl font-bold text-balance sm:text-2xl">
        {due.length > 0 ? `${pluralize(due.length, 'question vous attend', 'questions vous attendent')}` : known.length > 0 ? 'Rien à réviser aujourd’hui' : 'Pas encore de question'}
      </h2>
      <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
        {due.length > 0
          ? 'Répondez de mémoire. Une bonne réponse éloigne la question, une mauvaise la ramène demain.'
          : known.length > 0
            ? comingBack
            : 'Les questions viennent des contrôles que vous avez passés. Passez le premier, elles suivront dès demain.'}
      </p>
      <div className="action-row mt-6 flex flex-wrap gap-3">
        {due.length > 0 && (
          <button type="button" className={buttonVariants({ size: 'lg' })} onClick={() => start(due)} data-review-start>
            C’est parti
          </button>
        )}
        {due.length === 0 && known.length > 0 && (
          <button type="button" className={buttonVariants({ variant: 'outline', size: 'lg' })} onClick={() => start(known)}>
            Réviser quand même
          </button>
        )}
        <a href={kit.home} className={buttonVariants({ variant: known.length === 0 && due.length === 0 ? 'default' : 'outline', size: 'lg' })}>
          Le carnet
        </a>
      </div>
    </div>
  );
}
