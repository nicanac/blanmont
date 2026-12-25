'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { adminBandClass } from '@/app/admin/components/admin-ui';
import { buttonVariants } from '@/app/components/ui/Button';
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import { neededOf } from '@/app/lib/brevet/exam';
import { COMMITTEE_CERTIFICATE, COMMITTEE_EXAM, COMMITTEE_FREE, COMMITTEE_REVIEW, committeeHref } from '@/app/lib/brevet/paths';
import { dueCards, EXAM_PASS, nextDue, type CourseProgress } from '@/app/lib/brevet/progress';
import type { CommitteeCard } from '@/app/lib/comite/catalogue';
import { howTosFor } from '@/app/lib/comite/howto';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { cn } from '@/app/utils/cn';
import { formatRideDay, pluralize } from '@/app/utils/format';
import { CourseKitProvider } from '../course-kit';
import { HowToList } from '../HowToList';
import { HubProgress, useHubProgress } from '../HubProgress';
import { CloverIcon } from './CloverIcon';
import { CommitteeDiploma } from './CommitteeDiploma';
import { CommitteeLogbook } from './CommitteeLogbook';
import { committeeKit } from './kit';

interface HubProps {
  access: MyAdminAccess;
  name: string;
  /** Objectives of this officer's exam. */
  objectives: number;
  /** The table of the officers, for an administrator. */
  children?: React.ReactNode;
}

/** « Le Brevet du comité »: the hub, in the real back office (docs/brevet.md). */
export function CommitteeHub(props: HubProps): React.ReactElement {
  const kit = useMemo(() => committeeKit(props.access), [props.access]);
  return (
    <CourseKitProvider value={kit}>
      <HubProgress course="committee">
        <Hub {...props} cards={kit.cards as readonly CommitteeCard[]} />
      </HubProgress>
    </CourseKitProvider>
  );
}

/** The one thing to do next. */
export function committeeNext(progress: CourseProgress, cards: readonly CommitteeCard[], today: string): { href: string; label: string } {
  const next = cards.find((m) => !progress.stamps[m.id]);
  const due = dueCards(progress, today).length;
  if (next) return { href: committeeHref(next.id), label: Object.keys(progress.stamps).length === 0 ? 'Prendre le départ' : `Continuer : ${next.title}` };
  if (!progress.exam) return { href: COMMITTEE_EXAM, label: 'Prendre la semaine du comité' };
  return due > 0 ? { href: COMMITTEE_REVIEW, label: `Réviser ${pluralize(due, 'question')}` } : { href: COMMITTEE_CERTIFICATE, label: 'Voir mon diplôme' };
}

function Hub({ access, name, objectives, cards, children }: HubProps & { cards: readonly CommitteeCard[] }): React.ReactElement {
  const { progress, ready, offline } = useHubProgress();
  const howtos = useMemo(() => howTosFor(access), [access]);
  const done = cards.filter((m) => progress.stamps[m.id]).length;
  const minutes = cards.filter((m) => !progress.stamps[m.id]).reduce((sum, m) => sum + m.minutes, 0);
  const main = committeeNext(progress, cards, brusselsTodayIso());

  // The search of the back office leads to one answer: it is opened on arrival.
  useEffect(() => {
    const show = (): void => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const answer = id.startsWith('comment-') ? document.getElementById(id) : null;
      if (!(answer instanceof HTMLDetailsElement)) return;
      answer.open = true;
      answer.scrollIntoView({ block: 'center' });
    };
    const timer = window.setTimeout(show, 60);
    window.addEventListener('hashchange', show);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', show);
    };
  }, []);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Le Brevet du comité"
        sheet="Brevet du comité"
        icon={CloverIcon}
        legend={[
          { term: 'Étapes', value: `${done} / ${cards.length}` },
          { term: 'Reste', value: minutes > 0 ? `${minutes} min` : 'Rien', hint: minutes > 0 ? 'en une fois, ou une étape par soir' : undefined },
          { term: 'Épreuve', value: progress.exam ? `${progress.exam.score} %` : 'À passer' },
        ]}
        actionsSlot={
          <div className="action-row flex flex-wrap items-center gap-2.5">
            {/* Page loads, not soft navigations: the practice begins with a page of its own. */}
            <a href={main.href} className={cn(buttonVariants({ variant: 'admin-primary', size: 'sm' }), 'h-auto max-w-full whitespace-normal text-center')} data-brevet-continue>
              {main.label}
              <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
            </a>
            <a href="#comment" className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
              Comment faire…
            </a>
          </div>
        }
      />
      {ready && offline && (
        <p role="status" className="rounded-md border border-ambre/40 bg-ambre/10 px-4 py-3 text-sm">
          Pas de connexion au club pour le moment : vos tampons restent dans ce navigateur, et partiront à la prochaine visite.
        </p>
      )}
      <CommitteeLogbook cards={cards} />
      <Finish name={name} cards={cards} objectives={objectives} />
      <div className={cn(adminBandClass, 'px-4 py-8 sm:px-6 lg:px-8')}>
        <HowToList
          entries={howtos}
          className=""
          placeholder="cotisation, virement, annuler…"
          onNone={
            <>
              Essayez-en un autre, ou écrivez à l’administrateur du site dans{' '}
              <Link href="/messages" className="font-semibold text-brand-strong underline underline-offset-4 dark:text-brand-soft">
                vos messages
              </Link>
              .
            </>
          }
        />
      </div>
      {children}
    </div>
  );
}

/** The exam, the diploma it gives, and how what was learnt stays. */
function Finish({ name, cards, objectives }: { name: string; cards: readonly CommitteeCard[]; objectives: number }): React.ReactElement {
  const { progress } = useHubProgress();
  const { exam } = progress;
  const due = dueCards(progress, brusselsTodayIso()).length;
  const upcoming = nextDue(progress);
  const target = exam ? COMMITTEE_CERTIFICATE : COMMITTEE_EXAM;
  return (
    <section aria-labelledby="semaine-comite" className={cn(adminBandClass, 'px-4 py-8 sm:px-6 lg:px-8 lg:py-12')}>
      <div className="grid items-center gap-8 xl:grid-cols-12 xl:gap-12">
        <div className="xl:col-span-5">
          <h2 id="semaine-comite" className="font-wide text-xl font-extrabold uppercase leading-tight tracking-tight sm:text-2xl">
            {exam ? 'Brevet du comité en poche' : 'L’épreuve : la semaine du comité'}
          </h2>
          <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-ink-2 sm:text-base dark:text-snow-2">
            {exam
              ? `Épreuve réussie avec ${exam.score} % des objectifs. Le diplôme est prêt à imprimer, pour le mur du local ou la porte du garage.`
              : `Une semaine du club à tenir seul. ${objectives} résultats à obtenir, dans l’ordre qui vous plaît, sans personne pour montrer du doigt : ${neededOf(objectives, EXAM_PASS)} donnent le brevet.`}
          </p>
          {!exam && <p className="mt-3 text-sm text-ink-3 dark:text-snow-3">Vous tenez déjà la maison ? L’épreuve est ouverte tout de suite.</p>}
          <a href={target} className={cn(buttonVariants({ size: 'lg', variant: exam || cards.every((m) => progress.stamps[m.id]) ? 'default' : 'outline' }), 'mt-6')}>
            {exam ? 'Voir mon diplôme' : 'Passer l’épreuve'}
            <ArrowRightIcon className="size-4" aria-hidden="true" />
          </a>
        </div>
        <a href={target} tabIndex={-1} aria-hidden="true" className={cn('block border border-line-strong shadow-xl xl:col-span-7 dark:border-night-line-strong', !exam && 'rotate-1')}>
          <CommitteeDiploma name={name} cards={cards} progress={progress} />
        </a>
      </div>
      <div className="mt-10 grid gap-x-12 md:grid-cols-2">
        <Line
          title="La révision du matin"
          text="On n’ouvre pas la page des virements tous les jours. Les questions des étapes reviennent après 1, 3, 7, 21 puis 60 jours, juste avant qu’on oublie."
          href={COMMITTEE_REVIEW}
          action={due > 0 ? `${pluralize(due, 'question')} aujourd’hui` : upcoming ? `Prochaine question ${formatRideDay(upcoming)}` : 'Voir la révision'}
        />
        <Line
          title="Le bac à sable"
          text="Toute l’administration avec le club inventé, sans consigne. Pour essayer le bouton qui vous a toujours fait peur."
          href={COMMITTEE_FREE}
          action="Ouvrir le club inventé"
        />
      </div>
    </section>
  );
}

function Line({ title, text, href, action }: { title: string; text: string; href: string; action: string }): React.ReactElement {
  return (
    <div className="border-t border-ink py-5 dark:border-snow-3">
      <h3 className="font-semiwide text-lg font-bold">{title}</h3>
      <p className="mt-1.5 max-w-[56ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">{text}</p>
      <a href={href} className="mt-1.5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline dark:text-brand-soft">
        {action}
        <ArrowRightIcon className="size-4" aria-hidden="true" />
      </a>
    </div>
  );
}
