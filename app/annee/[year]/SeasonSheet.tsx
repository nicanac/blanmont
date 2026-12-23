import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import type { YearReview, YearReviewRecord } from '@/app/lib/year-review';
import { cn } from '@/app/utils/cn';

const nf = new Intl.NumberFormat('fr-BE');
const nf1 = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 2 });
const NBSP = '\u00a0';
const km = (n: number): string => `${nf.format(n)}${NBSP}km`;
const plural = (n: number, one: string, many: string): string => `${nf.format(n)}${NBSP}${n > 1 ? many : one}`;

const sectionTitle = 'text-balance font-semiwide text-[clamp(1.5rem,2.6vw,2.125rem)] font-bold uppercase leading-none text-ink dark:text-snow';
const body = 'text-base leading-relaxed text-ink-2 dark:text-snow-2';
const label = 'font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3';
const rule = 'border-line dark:border-night-line';
const linkClass =
  'inline-flex min-h-[44px] items-center gap-2 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink underline decoration-ink/30 underline-offset-[0.3em] hover:decoration-brand dark:text-snow dark:decoration-snow/30';

function Totals({ review }: { review: YearReview }): React.ReactElement {
  const { totals } = review;
  const rows: Array<[string, string]> = [
    ['Sorties', nf.format(totals.rides)],
    ['Présences', nf.format(totals.attendances)],
    ['À plusieurs', km(totals.pelotonKm)],
    ['Dénivelé cumulé', `${nf.format(totals.pelotonElevation)}${NBSP}m${NBSP}D+`],
    ['Membres actifs', `${nf.format(totals.activeMembers)} sur ${nf.format(totals.totalMembers)}`],
    ['Parcours différents', nf.format(totals.courses)],
  ];
  return (
    <section aria-labelledby="annee-chiffres">
      <h2 id="annee-chiffres" className={sectionTitle}>
        La saison en chiffres
      </h2>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-6 border-t-2 border-ink pt-5 sm:grid-cols-3 lg:grid-cols-6 dark:border-snow-2">
        {rows.map(([term, value]) => (
          <div key={term}>
            <dt className={label}>{term}</dt>
            <dd className="mt-1 font-semiwide text-xl font-bold tabular-nums text-ink dark:text-snow">{value}</dd>
          </div>
        ))}
      </dl>
      <p className={cn(body, 'mt-6 max-w-[68ch]')}>
        Les kilomètres à plusieurs comptent la distance de chaque sortie autant de fois qu’il y avait de coureurs pointés au Carré Vert.
        {totals.earthLaps >= 0.1 && (
          <>
            {' '}
            De quoi faire {nf2.format(totals.earthLaps)}
            {NBSP}fois le tour de la Terre
            {totals.everest >= 1 && (
              <>
                {' '}
                et gravir {nf1.format(totals.everest)}
                {NBSP}fois l’Everest
              </>
            )}
            .
          </>
        )}
      </p>
    </section>
  );
}

/** Twelve lines on one scale; each month opens on its rides. */
function Months({ review }: { review: YearReview }): React.ReactElement {
  const most = Math.max(1, ...review.months.map((m) => m.pelotonKm));
  return (
    <section aria-labelledby="annee-mois">
      <h2 id="annee-mois" className={sectionTitle}>
        Mois après mois
      </h2>
      <p className={cn(body, 'mt-3')}>Kilomètres à plusieurs. Ouvrez un mois pour lire ses sorties.</p>
      <div className="mt-6 border-t-2 border-ink dark:border-snow-2">
        {review.months.map((month) => {
          const rides = review.rides.filter((r) => r.month === month.index);
          const isPeak = review.peakMonth === month.index;
          const line = (
            <>
              <span className="font-semiwide font-bold text-ink dark:text-snow">{month.name}</span>
              <svg viewBox="0 0 100 1" preserveAspectRatio="none" className="col-span-3 row-start-2 h-2 w-full sm:col-span-1 sm:row-start-auto" aria-hidden="true">
                <rect width={(month.pelotonKm / most) * 100} height="1" className={isPeak ? 'fill-vert dark:fill-vert-vif' : 'fill-brand'} />
              </svg>
              <span className="text-right text-sm tabular-nums text-ink-2 dark:text-snow-2">
                {month.rides > 0 ? (
                  <>
                    {km(month.pelotonKm)}
                    <span className="hidden md:inline">
                      {' '}
                      · {plural(month.rides, 'sortie', 'sorties')} · {plural(month.attendance, 'présence', 'présences')}
                    </span>
                  </>
                ) : (
                  'Pas de sortie pointée'
                )}
              </span>
            </>
          );
          const grid =
            'grid min-h-[48px] grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto_1.25rem] md:grid-cols-[7.5rem_minmax(0,1fr)_21rem_1.25rem]';
          if (rides.length === 0) {
            return (
              <div key={month.index} className={cn(grid, 'border-b', rule)}>
                {line}
              </div>
            );
          }
          return (
            <details key={month.index} className={cn('group border-b', rule)}>
              <summary className={cn(grid, 'cursor-pointer list-none hover:bg-paper-2 dark:hover:bg-night-2 [&::-webkit-details-marker]:hidden')}>
                {line}
                <ChevronDownIcon className="size-4 justify-self-end text-ink-3 transition-transform duration-200 group-open:rotate-180 dark:text-snow-3" aria-hidden="true" />
              </summary>
              <div className="pb-5 sm:pl-[8.5rem]">
                {isPeak && (
                  <p className="mb-2 inline-block rounded-full bg-vert-tint px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-vert-strong dark:bg-vert/20 dark:text-vert-vif">
                    Mois le plus fréquenté
                  </p>
                )}
                <p className="text-sm tabular-nums text-ink-2 md:hidden dark:text-snow-2">
                  {plural(month.rides, 'sortie', 'sorties')} · {plural(month.attendance, 'présence', 'présences')}
                </p>
                <ol>
                  {rides.map((ride) => (
                    <li
                      key={`${ride.isoDate}-${ride.location}`}
                      className={cn('grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-t py-2 text-sm first:border-t-0', rule)}
                    >
                      <span className="font-narrow font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3">{ride.dayLabel}</span>
                      <span className="truncate text-ink dark:text-snow">{(ride.routeId && review.routes[ride.routeId]?.name) || ride.location}</span>
                      <span className="tabular-nums text-ink-2 dark:text-snow-2">
                        {km(ride.distance)} · {ride.riders}
                        <span className="sr-only"> coureurs</span>
                        <span aria-hidden="true">{NBSP}cour.</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

function Records({ review }: { review: YearReview }): React.ReactElement | null {
  const all: Array<[string, YearReviewRecord | null, (r: YearReview['rides'][number]) => string]> = [
    ['Le plus gros peloton', review.records.biggestPeloton, (r) => plural(r.riders, 'coureur', 'coureurs')],
    ['La plus exigeante', review.records.toughest, (r) => `${nf.format(r.elevation)}${NBSP}m${NBSP}D+`],
    ['La plus longue', review.records.longest, (r) => km(r.distance)],
  ];
  const records = all.flatMap(([title, record, figure]) => (record ? [{ title, ride: review.rides[record.ride], figure }] : []));
  if (records.length === 0) return null;
  return (
    <section aria-labelledby="annee-records">
      <h2 id="annee-records" className={sectionTitle}>
        Les records de la saison
      </h2>
      <div className="mt-6 grid gap-x-10 gap-y-8 border-t-2 border-ink pt-6 md:grid-cols-3 dark:border-snow-2">
        {records.map(({ title, ride, figure }) => {
          const route = ride.routeId ? review.routes[ride.routeId] : undefined;
          return (
            <div key={title}>
              <h3 className={label}>{title}</h3>
              <p className="mt-2 font-wide text-[clamp(1.75rem,3vw,2.5rem)] font-extrabold leading-none tabular-nums text-ink dark:text-snow">{figure(ride)}</p>
              <p className={cn(body, 'mt-3')}>
                Le {ride.dayLabel}, {route ? <>sur « {route.name} »</> : ride.location} : {km(ride.distance)},{' '}
                {plural(ride.riders, 'coureur', 'coureurs')} au départ.
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CarreVert({ review }: { review: YearReview }): React.ReactElement {
  const tiers: Array<[string, number]> = [
    ['Or · 80 % et plus', review.tiers.or],
    ['Argent · 60 % et plus', review.tiers.argent],
    ['Bronze · 40 % et plus', review.tiers.bronze],
    ['Peloton · 20 % et plus', review.tiers.peloton],
  ];
  return (
    <section aria-labelledby="annee-carre-vert">
      <h2 id="annee-carre-vert" className={sectionTitle}>
        Le Carré Vert
      </h2>
      <p className={cn(body, 'mt-3')}>Les plus assidus de la saison, sur {plural(review.possibleCarres, 'sortie pointée', 'sorties pointées')}.</p>
      <ol className="mt-6 border-t-2 border-ink dark:border-snow-2">
        {review.podium.map((p) => (
          <li key={p.rank} className={cn('grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b py-3', rule)}>
            <span className="font-wide text-2xl font-extrabold tabular-nums text-vert-strong dark:text-vert-vif">{p.rank}</span>
            <span className="truncate font-semiwide text-lg font-bold text-ink dark:text-snow">{p.name}</span>
            <span className="text-sm tabular-nums text-ink-2 dark:text-snow-2">
              {plural(p.rides, 'sortie', 'sorties')} · {p.percent}
              {NBSP}%
            </span>
          </li>
        ))}
      </ol>
      <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {tiers.map(([term, count]) => (
          <div key={term} className={cn('flex items-baseline justify-between gap-3 border-b pb-2', rule)}>
            <dt className="text-sm text-ink-2 dark:text-snow-2">{term}</dt>
            <dd className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">{count}</dd>
          </div>
        ))}
      </dl>
      <Link href={`/leaderboard?year=${review.year}`} className={cn(linkClass, 'mt-4')}>
        Tout le classement {review.year}
        <ArrowRightIcon className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

function Routes({ review }: { review: YearReview }): React.ReactElement {
  const ranked = review.favouriteRoutes.length > 0;
  return (
    <section aria-labelledby="annee-parcours">
      <h2 id="annee-parcours" className={sectionTitle}>
        {ranked ? 'Les parcours préférés' : 'Les parcours'}
      </h2>
      {ranked && <p className={cn(body, 'mt-3')}>Les routes que le peloton a le plus roulées.</p>}
      {ranked && (
        <ol className="mt-6 border-t-2 border-ink dark:border-snow-2">
          {review.favouriteRoutes.map((id) => {
            const route = review.routes[id];
            return (
              <li key={id} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b', rule)}>
                <Link href={`/traces/${id}`} className="flex min-h-[48px] min-w-0 items-center font-semibold text-ink hover:text-brand dark:text-snow dark:hover:text-brand-soft">
                  <span className="truncate">{route.name}</span>
                </Link>
                <span className="text-sm tabular-nums text-ink-2 dark:text-snow-2">
                  {plural(route.rides, 'fois', 'fois')} · {km(route.distance)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {review.topRated.length > 0 && (
        <>
          <h3 className={cn(label, 'mt-6')}>Les mieux notés de la saison</h3>
          <ul className="mt-2">
            {review.topRated.map((r) => (
              <li key={r.id} className={cn('flex items-baseline justify-between gap-3 border-b py-2 text-sm', rule)}>
                <span className="truncate text-ink dark:text-snow">{r.name}</span>
                <span className="tabular-nums text-ink-2 dark:text-snow-2">
                  {nf1.format(r.rating)}/5 · {plural(r.reviews, 'avis', 'avis')}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link href="/traces" className={cn(linkClass, 'mt-4')}>
        Tous les parcours
        <ArrowRightIcon className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

/** The season in text and figures, under the film: everything the film shows can be read here. */
export default function SeasonSheet({ review }: { review: YearReview }): React.ReactElement {
  const next = review.year + 1;
  const routes = review.favouriteRoutes.length > 0 || review.topRated.length > 0;
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-16 px-4 py-16 sm:px-6 lg:gap-20 lg:px-8">
      <Totals review={review} />
      <Months review={review} />
      <Records review={review} />
      {(review.podium.length > 0 || routes) && (
        <div className="grid gap-x-12 gap-y-16 lg:grid-cols-2">
          {review.podium.length > 0 && <CarreVert review={review} />}
          {routes && <Routes review={review} />}
        </div>
      )}
      <section aria-labelledby="annee-suite">
        <h2 id="annee-suite" className={sectionTitle}>
          Rendez-vous en {next}
        </h2>
        <p className={cn(body, 'mt-3 max-w-[60ch]')}>La prochaine saison repart de la Place de la Féchère.</p>
        <div className="mt-6 flex flex-wrap gap-3">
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
      </section>
    </div>
  );
}
