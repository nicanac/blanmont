'use client';

import React from 'react';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import { useAuth } from '@/app/context/AuthContext';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { neededOf } from '@/app/lib/brevet/exam';
import { BREVET_CERTIFICATE, BREVET_EXAM, BREVET_FREE, BREVET_REVIEW } from '@/app/lib/brevet/paths';
import { dueCards, EXAM_PASS, nextDue } from '@/app/lib/brevet/progress';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { cn } from '@/app/utils/cn';
import { formatRideDay, pluralize } from '@/app/utils/format';
import { Diploma } from './Diploma';
import { useHubProgress } from './HubProgress';

/** Objectives of the exam (tests/brevet/exam.test.ts holds this to the list, which only the practice loads). */
export const EXAM_OBJECTIVES = 10;

/** The last control: the exam, the diploma it gives, and how what was learnt stays. */
export function Arrival(): React.ReactElement {
  const { progress } = useHubProgress();
  const { user } = useAuth();
  const { exam } = progress;
  const missing = CATALOGUE.filter((m) => !progress.stamps[m.id]).length;
  const due = dueCards(progress, brusselsTodayIso()).length;
  const upcoming = nextDue(progress);
  return (
    <section id="arrivee" aria-labelledby="arrivee-titre" className="mt-16 scroll-mt-16 border-y border-line bg-paper-2 py-14 sm:mt-24 sm:py-20 dark:border-night-line dark:bg-night-2">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8">
        <div className="lg:col-span-5">
          <h2 id="arrivee-titre" className={SECTION_HEADLINE}>
            {exam ? 'Brevet en poche' : 'L’arrivée : le grand samedi'}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
            {exam
              ? `Épreuve réussie avec ${exam.score} % des objectifs. Votre diplôme est prêt à imprimer, et il se colle très bien sur un frigo.`
              : `Une semaine de club, sans personne pour vous montrer. ${EXAM_OBJECTIVES} choses à faire, dans l’ordre qui vous plaît : ${neededOf(EXAM_OBJECTIVES, EXAM_PASS)} donnent le brevet.`}
          </p>
          {!exam && missing > 0 && (
            <p className="mt-3 text-sm leading-relaxed text-ink-3 dark:text-snow-3">
              {missing === CATALOGUE.length
                ? 'Déjà un habitué du site ? Rien n’oblige à passer par les contrôles.'
                : `${pluralize(missing, 'contrôle')} avant la ligne, mais l’épreuve est ouverte à tout moment.`}
            </p>
          )}
          <div className="action-row mt-7 flex flex-wrap gap-3">
            <a href={exam ? BREVET_CERTIFICATE : BREVET_EXAM} className={buttonVariants({ size: 'lg', variant: exam || missing === 0 ? 'default' : 'outline' })}>
              {exam ? 'Voir mon diplôme' : 'Passer l’épreuve'}
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
        <a
          href={exam ? BREVET_CERTIFICATE : BREVET_EXAM}
          tabIndex={-1}
          aria-hidden="true"
          className={cn('block border border-line-strong shadow-xl lg:col-span-7 dark:border-night-line-strong', !exam && 'rotate-1')}
        >
          <Diploma name={user?.name ?? 'Votre nom ici'} progress={progress} />
        </a>
      </div>
      <div className="mx-auto mt-12 grid max-w-7xl gap-x-12 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
        <Line
          title="La révision du matin"
          text="On oublie vite ce qu’on ne sert pas. Les questions des contrôles reviennent après 1, 3, 7, 21 puis 60 jours : trente secondes, le temps d’un café."
          href={BREVET_REVIEW}
          action={
            due > 0
              ? `${pluralize(due, 'question')} aujourd’hui`
              : upcoming
                ? `Prochaine question ${formatRideDay(upcoming)}`
                : 'Voir la révision'
          }
        />
        <Line
          title="Sortie libre"
          text="Le site entier avec un club inventé, sans consigne. Commandez, votez, écrivez à qui vous voulez : rien n’en sort."
          href={BREVET_FREE}
          action="Partir sans carnet"
        />
      </div>
    </section>
  );
}

function Line({ title, text, href, action }: { title: string; text: string; href: string; action: string }): React.ReactElement {
  return (
    <div className="border-t border-ink py-6 dark:border-snow-3">
      <h3 className="font-semiwide text-lg font-bold">{title}</h3>
      <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">{text}</p>
      <a href={href} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline dark:text-brand-soft">
        {action}
        <ArrowRightIcon className="size-4" aria-hidden="true" />
      </a>
    </div>
  );
}
