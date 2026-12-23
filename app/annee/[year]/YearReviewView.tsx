'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import type { YearReview, YearReviewRide } from '@/app/lib/year-review';
import type { YearFilmData } from '@/app/lib/year-film';
import { buildStorySteps, type StoryStep } from '@/app/lib/year-review-story';
import type { YearVideoFile } from '@/app/lib/year-video';
import { cn } from '@/app/utils/cn';
import { useAuth } from '@/app/context/AuthContext';
import { getYearPodiumNamesAction } from '@/app/actions/year-review';
import YearFilm from './film/YearFilm';
import YearVideo from './film/YearVideo';

const nf = new Intl.NumberFormat('fr-BE');
const nf1 = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 2 });
const NBSP = '\u00a0';
const km = (n: number): string => `${nf.format(n)}${NBSP}km`;
const plural = (n: number, one: string, many: string): string => `${nf.format(n)}${NBSP}${n > 1 ? many : one}`;

/** A figure that counts up once when it scrolls into view; the final value is what React renders. */
function CountFigure({ value, format = (n) => nf.format(n) }: { value: number; format?: (n: number) => string }): React.ReactElement {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        el.textContent = format(0);
        const start = performance.now();
        const tick = (now: number): void => {
          const t = Math.min(1, (now - start) / 1400);
          el.textContent = format(Math.round((1 - Math.pow(1 - t, 4)) * value));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.1 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = format(value);
    };
  }, [value, format]);
  return (
    <span ref={ref} className="tabular-nums">
      {format(value)}
    </span>
  );
}

/** `data` with the podium's names put back, in rank order. */
function withNames<T extends { podium: Array<{ name: string }> }>(data: T, names: string[] | null): T {
  if (!names) return data;
  return { ...data, podium: data.podium.map((p, i) => ({ ...p, name: names[i] ?? p.name })) };
}

const sectionTitle =
  'text-balance font-wide text-[clamp(1.7rem,3.4vw,2.75rem)] font-extrabold uppercase leading-[0.95] text-ink dark:text-snow';
const chapterTitle = 'font-semiwide text-2xl font-bold uppercase leading-none text-ink dark:text-snow';
const body = 'max-w-[52ch] text-base leading-relaxed text-ink-2 dark:text-snow-2';
const label = 'font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3';
const linkClass =
  'inline-flex min-h-[44px] items-center gap-2 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink underline decoration-ink/30 underline-offset-[0.3em] hover:decoration-brand dark:text-snow dark:decoration-snow/30';

function RideLine({ ride, review }: { ride: YearReviewRide; review: YearReview }): React.ReactElement {
  const route = ride.routeId ? review.routes[ride.routeId] : undefined;
  return (
    <li className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-line py-2 text-sm dark:border-night-line">
      <span className="font-narrow font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3">{ride.dayLabel}</span>
      <span className="truncate text-ink dark:text-snow">{route?.name ?? ride.location}</span>
      <span className="tabular-nums text-ink-2 dark:text-snow-2">
        {km(ride.distance)} · {ride.riders}
        <span className="sr-only"> coureurs</span>
        <span aria-hidden="true">{NBSP}cour.</span>
      </span>
    </li>
  );
}

function StepContent({ step, review, firstOfKind }: { step: StoryStep; review: YearReview; firstOfKind: boolean }): React.ReactElement {
  const { totals } = review;
  switch (step.kind) {
    case 'intro':
      return (
        <>
          <h2 className={sectionTitle}>La saison en un trait</h2>
          <p className="mt-8 font-wide text-[clamp(3rem,8vw,5.5rem)] font-extrabold leading-[0.9] text-brand-strong dark:text-brand-soft">
            <CountFigure value={totals.pelotonKm} />
            <span className="ml-2 text-[0.45em]">km</span>
          </p>
          <p className={cn(body, 'mt-3')}>
            parcourus à plusieurs : la distance de chaque sortie multipliée par le nombre de coureurs pointés au Carré Vert.
          </p>
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t-2 border-ink pt-6 sm:grid-cols-3 dark:border-snow-2">
            {[
              ['Sorties', nf.format(totals.rides)],
              ['Présences', nf.format(totals.attendances)],
              ['Peloton moyen', plural(totals.avgPeloton, 'coureur', 'coureurs')],
              ['Dénivelé cumulé', `${nf.format(totals.pelotonElevation)}${NBSP}m${NBSP}D+`],
              ['Membres actifs', `${nf.format(totals.activeMembers)} sur ${nf.format(totals.totalMembers)}`],
              // Zero only means that no route is linked to the season's rides.
              ...(totals.courses > 0 ? [['Parcours différents', nf.format(totals.courses)]] : []),
            ].map(([term, value]) => (
              <div key={term}>
                <dt className={label}>{term}</dt>
                <dd className="mt-1 font-semiwide text-base min-[360px]:text-lg sm:text-xl font-bold tabular-nums text-ink dark:text-snow">{value}</dd>
              </div>
            ))}
          </dl>
          {(totals.earthLaps >= 0.1 || totals.everest >= 1) && (
            <p className={cn(body, 'mt-6')}>
              De quoi faire {nf2.format(totals.earthLaps)}{NBSP}fois le tour de la Terre
              {totals.everest >= 1 && <> et gravir {nf1.format(totals.everest)}{NBSP}fois l’Everest</>}.
            </p>
          )}
        </>
      );
    case 'month': {
      const month = review.months[step.month - 1];
      const rides = review.rides.slice(step.from, step.to);
      const shown = rides.slice(0, 6);
      return (
        <>
          {firstOfKind && <h2 className={cn(sectionTitle, 'mb-10')}>Mois après mois</h2>}
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <h3 className={chapterTitle}>{month.name}</h3>
            {review.peakMonth === month.index && (
              <span className="rounded-full bg-vert-tint px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-vert-strong dark:bg-vert/20 dark:text-vert-vif">
                Mois le plus fréquenté
              </span>
            )}
          </div>
          <p className="mt-2 text-sm tabular-nums text-ink-2 dark:text-snow-2">
            {plural(month.rides, 'sortie', 'sorties')} · {plural(month.attendance, 'présence', 'présences')} ·{' '}
            {km(month.pelotonKm)} à plusieurs
          </p>
          <ol className="mt-5 border-t border-ink dark:border-snow-2">
            {shown.map((ride) => (
              <RideLine key={ride.isoDate} ride={ride} review={review} />
            ))}
          </ol>
          {rides.length > shown.length && (
            <p className="mt-2 text-sm text-ink-3 dark:text-snow-3">
              et {plural(rides.length - shown.length, 'autre sortie', 'autres sorties')}
            </p>
          )}
        </>
      );
    }
    case 'record': {
      const ride = review.rides[step.ride];
      const route = ride.routeId ? review.routes[ride.routeId] : undefined;
      const [title, figure] =
        step.record === 'biggestPeloton'
          ? ['Le plus gros peloton', plural(ride.riders, 'coureur', 'coureurs')]
          : step.record === 'longest'
            ? ['La plus longue', km(ride.distance)]
            : ['La plus exigeante', `${nf.format(ride.elevation)}${NBSP}m${NBSP}D+`];
      return (
        <>
          {firstOfKind && <h2 className={cn(sectionTitle, 'mb-10')}>Les records de la saison</h2>}
          <h3 className={label}>{title}</h3>
          <p className="mt-2 font-wide text-[clamp(2.4rem,6vw,4rem)] font-extrabold leading-none tabular-nums text-ink dark:text-snow">
            {figure}
          </p>
          <p className={cn(body, 'mt-4')}>
            Le {ride.dayLabel}, {route ? <>sur « {route.name} »</> : ride.location}.{' '}
            {step.record !== 'biggestPeloton' && <>{plural(ride.riders, 'coureur était', 'coureurs étaient')} au départ.</>}
            {step.record === 'biggestPeloton' && <>{km(ride.distance)} roulés ensemble.</>}
          </p>
        </>
      );
    }
    case 'carre-vert': {
      const tiers: Array<[string, number]> = [
        ['Or · 80 % et plus', review.tiers.or],
        ['Argent · 60 % et plus', review.tiers.argent],
        ['Bronze · 40 % et plus', review.tiers.bronze],
        ['Peloton · 20 % et plus', review.tiers.peloton],
      ];
      return (
        <>
          <h2 className={sectionTitle}>Le Carré Vert</h2>
          <p className={cn(body, 'mt-4')}>
            Les plus assidus de la saison, sur {plural(review.possibleCarres, 'sortie pointée', 'sorties pointées')}.
          </p>
          <ol className="mt-8 border-t-2 border-ink dark:border-snow-2">
            {review.podium.map((p) => (
              <li
                key={p.rank}
                className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-line py-3 dark:border-night-line"
              >
                <span className="font-wide text-2xl font-extrabold tabular-nums text-vert-strong dark:text-vert-vif">{p.rank}</span>
                <span className="truncate font-semiwide text-lg font-bold text-ink dark:text-snow">{p.name}</span>
                <span className="text-sm tabular-nums text-ink-2 dark:text-snow-2">
                  {plural(p.rides, 'sortie', 'sorties')} · {p.percent}{NBSP}%
                </span>
              </li>
            ))}
          </ol>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3">
            {tiers.map(([term, count]) => (
              <div key={term} className="flex items-baseline justify-between gap-3 border-b border-line pb-2 dark:border-night-line">
                <dt className="text-sm text-ink-2 dark:text-snow-2">{term}</dt>
                <dd className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">{count}</dd>
              </div>
            ))}
          </dl>
          <Link href={`/leaderboard?year=${review.year}`} className={cn(linkClass, 'mt-6')}>
            Tout le classement {review.year}
            <ArrowRightIcon className="size-4" aria-hidden="true" />
          </Link>
        </>
      );
    }
    case 'routes': {
      // Every course ridden once is a season without a favourite: nothing is ranked then.
      const ranked = review.favouriteRoutes.some((id) => review.routes[id].rides > 1);
      return (
        <>
          <h2 className={sectionTitle}>{ranked ? 'Les parcours préférés' : 'Les parcours'}</h2>
          <p className={cn(body, 'mt-4')}>
            {ranked ? 'Les routes que le peloton a le plus roulées, en rouge plein sur la feuille.' : 'Des routes de la saison, roulées une fois chacune.'}
          </p>
          <ol className="mt-8 border-t-2 border-ink dark:border-snow-2">
            {review.favouriteRoutes.map((id) => {
              const route = review.routes[id];
              return (
                <li
                  key={id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-line py-3 dark:border-night-line"
                >
                  <Link href={`/traces/${id}`} className="truncate font-semibold text-ink hover:text-brand dark:text-snow dark:hover:text-brand-soft">
                    {route.name}
                  </Link>
                  <span className="text-sm tabular-nums text-ink-2 dark:text-snow-2">
                    {plural(route.rides, 'fois', 'fois')} · {km(route.distance)}
                  </span>
                </li>
              );
            })}
          </ol>
          {review.topRated.length > 0 && (
            <>
              <h3 className={cn(label, 'mt-8')}>Les mieux notés de la saison</h3>
              <ul className="mt-3">
                {review.topRated.map((r) => (
                  <li key={r.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2 text-sm dark:border-night-line">
                    <span className="truncate text-ink dark:text-snow">{r.name}</span>
                    <span className="tabular-nums text-ink-2 dark:text-snow-2">
                      {nf1.format(r.rating)}/5 · {plural(r.reviews, 'avis', 'avis')}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Link href="/traces" className={cn(linkClass, 'mt-6')}>
            Tous les parcours
            <ArrowRightIcon className="size-4" aria-hidden="true" />
          </Link>
        </>
      );
    }
    case 'end':
      return (
        <>
          <h2 className={sectionTitle}>Rendez-vous en {review.year + 1}</h2>
          <p className={cn(body, 'mt-4')}>
            {plural(totals.rides, 'sortie', 'sorties')}, {km(totals.pelotonKm)} à plusieurs et une feuille couverte de rouge.
            La prochaine saison repart de la Place de la Féchère.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/calendrier"
              className="group inline-flex min-h-[48px] items-center gap-2.5 rounded-md bg-brand px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-colors hover:bg-brand-strong"
            >
              Voir le calendrier
              <ArrowRightIcon className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            <Link
              href="/rejoindre"
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-md border border-ink px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
            >
              Rouler avec le club
            </Link>
          </div>
        </>
      );
  }
}

type YearReviewViewProps = {
  review: YearReview;
  film: YearFilmData;
  /** The season's video, when one was made: it opens the page in place of the scroll-driven film. */
  video?: YearVideoFile | null;
};

/** The podium's names, for a signed-in member only: the page itself is public and holds none. */
function usePodiumNames(year: number): string[] | null {
  const { isAuthenticated } = useAuth();
  const [names, setNames] = useState<string[] | null>(null);
  useEffect(() => {
    if (!isAuthenticated) return;
    let live = true;
    getYearPodiumNamesAction(year)
      .then((list) => live && setNames(list))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [isAuthenticated, year]);
  return isAuthenticated ? names : null;
}

export default function YearReviewView({ review: publicReview, film: publicFilm, video }: YearReviewViewProps): React.ReactElement {
  const names = usePodiumNames(publicReview.year);
  const review = useMemo(() => withNames(publicReview, names), [publicReview, names]);
  const film = useMemo(() => withNames(publicFilm, names), [publicFilm, names]);
  const steps = useMemo(() => buildStorySteps(review), [review]);

  return (
    <>
      {video ? <YearVideo year={review.year} video={video} /> : <YearFilm data={film} />}
      <section aria-label={`La saison ${review.year} en détail`} className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <p className={label}>La saison en détail</p>
        <div className="mt-6">
          {steps.map((step, i) => {
            const firstOfKind = steps.findIndex((s) => s.kind === step.kind) === i;
            return (
              <article
                key={`${step.kind}-${i}`}
                className="border-t border-line py-10 dark:border-night-line"
              >
                <StepContent step={step} review={review} firstOfKind={firstOfKind} />
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
