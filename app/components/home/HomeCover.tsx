import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, MapPinIcon } from '@heroicons/react/24/outline';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import WindField from '@/app/components/carte/WindField';
import { WindRose } from '@/app/components/carte/WindRose';
import { WeatherGlyph } from '@/app/components/carte/WeatherGlyph';
import { ScaleBar, NorthArrow } from '@/app/components/carte/ScaleBar';
import { DEPARTURE_POINT, MAP_CREDITS } from '@/app/components/carte/territory';
import type { PaceGroupCode } from '@/app/constants/cycling';
import type { RideWeather } from '@/app/lib/weather';
import type { HeroSettings, WeekendPoll } from '@/app/types';
import type { ScheduledRideInfo } from '@/app/lib/firebase/calendar';
import { rideTraceLinks } from '@/app/lib/ride-traces';
import {
  departureDateParts,
  departureHourScale,
  formatDistance,
  windAdvice,
  windFrom,
  type HourScale,
} from './homeData';
import { cn } from '@/app/utils/cn';
import type { WeekendSchedule } from '@/app/lib/weekendSchedule';
import TraceDownloads from './TraceDownloads';
import CoverGroups from './CoverGroups';

/** The club's geodetic point, printed in the margin of the sheet. */
const COORDINATES = '50°37′23″ N · 4°38′32″ E';

/**
 * The departure hour is the poster of the cover. Its size follows the title's width
 * (container units) and the hour's length, so "13h" and "08h15" both hold on one line;
 * phones keep it small enough to show "Je roule" without scrolling (#359).
 */
const HOUR_SIZE: Record<HourScale, string> = {
  short: 'text-[clamp(3.5rem,34cqi,5rem)] lg:text-[clamp(4rem,34cqi,9.5rem)]',
  medium: 'text-[clamp(3rem,26cqi,5rem)] lg:text-[clamp(3.5rem,26cqi,8rem)]',
  long: 'text-[clamp(2.75rem,20cqi,4.5rem)] lg:text-[clamp(3rem,20cqi,6.5rem)]',
};

/** Source order is title, riders and place, action; this prints title, action, riders, place. */
const ORDER = ['', 'order-1', 'order-2', 'order-3', 'order-4'];
const ORDER_LG = ['', 'lg:order-1', 'lg:order-2', 'lg:order-3', 'lg:order-4'];

const primaryButton =
  'group inline-flex min-h-11 items-center gap-2 rounded-md bg-brand px-5 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-colors hover:bg-brand-strong lg:min-h-12';
/**
 * Below the cartouche (phones, tablets) the action and the traces share one block: each
 * grows, so on one line they fill it together and, once a long label ("Contrôler mon
 * vote") wraps the traces, both rows run the block's full width instead of two ragged
 * pills. The cartouche keeps their own widths.
 */
const actionFill = 'grow justify-center lg:grow-0';
const marginLabel =
  'font-narrow text-[11px] font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

interface HomeCoverProps {
  nextRide: ScheduledRideInfo;
  weather: RideWeather | null;
  heroSettings: HeroSettings;
  /** Seasonal Saturday/Sunday departures; replaces the stored Samedi/Dimanche cards. */
  schedule: WeekendSchedule;
  /** Configured group names ("GR1, GR2, GR3, GR4 & VTT"); replaces the stored Allures card. */
  groupNames: string;
  activePoll: WeekendPoll | null;
  ridersAnnounced: number;
  /** Riders announced per group in the open poll (`tallyPoll().byGroup`). */
  groupCounts?: Partial<Record<PaceGroupCode, number>>;
  /** The signed-in member already answered the open poll: the action becomes "Contrôler mon vote". */
  hasVoted?: boolean;
}

/** "BLANMONT / Place de la Féchère" lettered beside the departure mark, with the map's halo. */
function DepartureLabel({ small = false }: { small?: boolean }): React.ReactElement {
  return (
    <span className="absolute left-1/2 top-1/2 ml-5 -translate-y-[85%] whitespace-nowrap">
      <span
        className={cn(
          'map-label block font-wide font-extrabold uppercase leading-none tracking-[0.12em] text-(--map-label)',
          small ? 'text-[13px]' : 'text-[15px]'
        )}
      >
        Blanmont
      </span>
      <span
        className={cn(
          'map-label mt-1 block font-medium italic leading-none text-(--map-label)',
          small ? 'text-[10px]' : 'text-[11px]'
        )}
      >
        {DEPARTURE_POINT.name}
      </span>
    </span>
  );
}

/**
 * The cover of the sheet. On a large screen the club's territory fills it, the wind
 * streams across it, the departure is printed in a cartouche and the conditions hang
 * from the departure mark. On a phone the departure comes first, then the framed map
 * with its conditions, then the groups.
 */
export default function HomeCover({
  nextRide,
  weather,
  heroSettings,
  schedule,
  groupNames,
  activePoll,
  ridersAnnounced,
  groupCounts,
  hasVoted = false,
}: HomeCoverProps): React.ReactElement {
  const date = departureDateParts(nextRide.isoDate);
  const forecast = weather?.isAvailable ? weather : null;
  const advice = windAdvice(forecast);
  const distance = formatDistance(nextRide.distances);
  const traces = rideTraceLinks(nextRide);
  // The default cards (ids card-2..4) are computed, not stored text.
  const dynamicCards: Record<string, Partial<HeroSettings['cards'][number]>> = {
    'card-2': schedule.saturday,
    'card-3': schedule.sunday,
    'card-4': { value: groupNames },
  };
  const cards = heroSettings.cards.map((card) => ({ ...card, ...dynamicCards[card.id] }));
  const pollOpen = activePoll?.status === 'active';
  const atClubSquare = !nextRide.address || /f[ée]ch[èe]re/i.test(nextRide.address);
  // A long hour ("08h15") leaves no room beside it: the note then stays under the action.
  const sideNote = departureHourScale(nextRide.departure) !== 'long';
  const order = (n: 1 | 2 | 3 | 4): string => (sideNote ? ORDER_LG : ORDER)[n];

  return (
    <section
      aria-labelledby="depart-title"
      className="relative isolate border-b border-ink bg-(--map-paper) lg:[--ax:71%] lg:[--ay:46%] dark:border-night-line-strong"
    >
      {/* Large screens: the territory sheet fills the cover, behind the cartouche. */}
      <div
        className="absolute inset-0 -z-10 hidden overflow-hidden lg:block [--sheet:max(2700px,calc(var(--ax)*2+100px))]"
        aria-hidden="true"
      >
        <TerritoryMap
          develop
          labels={3}
          marker="hero"
          sheetClassName="w-(--sheet) left-[calc(var(--ax)-var(--sheet)/2)] top-[calc(var(--ay)-var(--sheet)/2)]"
        >
          <DepartureLabel />
        </TerritoryMap>
        <div className="map-grid pointer-events-none absolute inset-0 [--grid:calc(var(--sheet)/16)] [--grid-x:calc(var(--ax)-var(--sheet)/2)] [--grid-y:calc(var(--ay)-var(--sheet)/2)]" />
        {forecast && <WindField fromDeg={forecast.windDirection} speedKmh={forecast.windSpeed} />}
        {/* Leader line from the departure mark down to the conditions callout. */}
        <span className="absolute left-(--ax) top-[calc(var(--ay)+0.875rem)] h-[3.125rem] w-px bg-ink dark:bg-snow-2" />
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-8 pt-5 sm:px-6 lg:grid lg:min-h-[calc(100svh-4rem-5.5rem)] lg:grid-cols-[minmax(0,37rem)] lg:content-center lg:px-8 lg:py-12">
        {/* Large screens: the cartouche paper, drawn behind both halves of its content. */}
        <div
          className="neatline hidden bg-white shadow-md lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block dark:bg-night-2"
          aria-hidden="true"
        />

        <div className="lg:relative lg:col-start-1 lg:row-start-1 lg:mx-px lg:mt-px lg:px-9 lg:pt-9">
          {/*
            Phones: when the hour is short enough, the riders already announced and the meeting
            place sit in the free space beside it; the hour's own grid rows are shared (subgrid)
            so the note lines up with it. Long hours ("08h15") and large screens stack as before.
          */}
          <div
            className={cn(
              '@container',
              sideNote
                ? 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 lg:flex lg:flex-col lg:gap-x-0'
                : 'flex flex-col'
            )}
          >
            <h1
              id="depart-title"
              className={cn(
                'text-ink dark:text-snow',
                order(1),
                sideNote &&
                  'col-span-2 col-start-1 row-span-2 row-start-1 grid grid-cols-subgrid grid-rows-subgrid lg:block'
              )}
            >
              <span className="sr-only">Prochain départ du CC Saint-Martin Blanmont : </span>
              <span className="rise-in col-span-2 block text-balance font-semiwide text-[1.0625rem] font-extrabold uppercase leading-[1.1] sm:text-xl lg:text-[1.625rem]">
                <span className="text-brand-strong dark:text-brand-soft">Départ</span>{' '}
                {date.weekday} {date.dayMonth}
              </span>
              <span className="sr-only"> à </span>
              <span
                className={cn(
                  'rise-in rise-in-2 -ml-[0.07em] mt-1 block whitespace-nowrap font-wide font-extrabold uppercase leading-[0.82] tracking-[-0.03em] tabular-nums lg:mt-2',
                  HOUR_SIZE[departureHourScale(nextRide.departure)]
                )}
              >
                {nextRide.departure}
              </span>
            </h1>

            {/* Riders announced and meeting place: beside the hour on phones, under the action on large screens. */}
            <div
              className={cn(
                'min-w-0',
                sideNote ? 'col-start-2 row-start-2 self-center lg:contents' : 'contents'
              )}
            >
              {pollOpen && ridersAnnounced > 0 && (
                <p
                  className={cn(
                    'rise-in rise-in-4 flex items-center gap-2 text-[13px] text-ink-3 sm:text-sm lg:mt-3 dark:text-snow-3',
                    order(3),
                    !sideNote && 'mt-3'
                  )}
                >
                  <span className="size-2 shrink-0 rounded-full bg-vert" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold tabular-nums text-ink dark:text-snow">
                      {ridersAnnounced}
                    </strong>{' '}
                    déjà annoncé{ridersAnnounced > 1 ? 's' : ''}
                  </span>
                </p>
              )}

              <p
                className={cn(
                  'rise-in rise-in-5 flex items-start gap-2 text-[13px] leading-snug text-ink-2 sm:text-base lg:mt-4 dark:text-snow-2',
                  order(4),
                  sideNote ? 'mt-2' : 'mt-3.5'
                )}
              >
                <MapPinIcon
                  className="mt-0.5 size-4 shrink-0 text-ink sm:size-[1.125rem] dark:text-snow"
                  aria-hidden="true"
                />
                {atClubSquare ? (
                  <span>
                    <span className="font-semibold text-ink dark:text-snow">
                      {DEPARTURE_POINT.clubName}
                    </span>{' '}
                    · <span className="italic">la Féchère, {DEPARTURE_POINT.commune}</span>
                  </span>
                ) : (
                  <span>
                    <span className="font-semibold text-ink dark:text-snow">
                      {nextRide.location}
                    </span>
                    {nextRide.address ? ` · ${nextRide.address}` : ''}
                  </span>
                )}
              </p>
            </div>

            {/* The action sits right under the title, with the traces beside it (#359). */}
            <div
              className={cn(
                'rise-in rise-in-3 mt-4 flex max-w-md flex-wrap items-center gap-2.5 lg:mt-6 lg:max-w-none',
                order(2),
                sideNote && 'col-span-2 row-start-3'
              )}
            >
              {pollOpen ? (
                <Link
                  href="/sondage"
                  // Short on screen (#359); the full name keeps the visible label inside it (WCAG 2.5.3).
                  aria-label={
                    hasVoted ? 'Contrôler mon vote pour ce week-end' : 'Je roule ce week-end'
                  }
                  className={cn(primaryButton, actionFill)}
                >
                  {hasVoted ? 'Contrôler mon vote' : 'Je roule'}
                  <ArrowRightIcon
                    className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
              ) : (
                <Link href="/calendrier" className={cn(primaryButton, actionFill)}>
                  Voir le calendrier
                  <ArrowRightIcon
                    className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
              )}
              <TraceDownloads traces={traces} className={actionFill} />
            </div>
          </div>
        </div>

        {/* Phones: the territory framed as a sheet, its conditions printed under it. */}
        <div className="mt-7 lg:hidden" aria-hidden="true">
          <div className="flex items-center justify-between font-narrow text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
            <span className="tabular-nums">{COORDINATES}</span>
            <span className="flex items-center gap-1 text-ink dark:text-snow">
              <NorthArrow className="h-3.5" />N
            </span>
          </div>
          <div className="neatline isolate mt-2 h-52 overflow-hidden [--sheet:1400px] sm:h-64 sm:[--sheet:1900px]">
            <TerritoryMap labels={1} marker="hero" className="-z-10">
              <DepartureLabel small />
            </TerritoryMap>
            {forecast && (
              <WindField
                fromDeg={forecast.windDirection}
                speedKmh={forecast.windSpeed}
                className="-z-10"
              />
            )}
          </div>
        </div>

        {/* Conditions at the departure: under the framed map on phones, hung from the mark on large screens. */}
        <div className="border border-t-0 border-line-strong bg-white lg:absolute lg:left-[calc(var(--ax)-1.5rem)] lg:top-[calc(var(--ay)+4rem)] lg:w-[18.5rem] lg:rounded-sm lg:border-t lg:shadow-md xl:w-80 dark:border-night-line-strong dark:bg-night-2">
          <p className={cn(marginLabel, 'px-4 pt-3')}>Au départ · {nextRide.departure}</p>
          <dl className="grid grid-cols-2 px-4 pb-3.5 pt-2">
            <div className="min-w-0 border-r border-line pr-3 dark:border-night-line">
              <dt className={cn(marginLabel, 'flex items-center gap-2')}>
                <WeatherGlyph
                  code={forecast?.weatherCode}
                  className="size-5 text-ink dark:text-snow"
                />
                Météo
              </dt>
              <dd className="mt-1.5 font-semiwide text-2xl font-extrabold leading-none tabular-nums text-ink lg:text-[1.75rem] dark:text-snow">
                {forecast ? `${forecast.temperature} °C` : '—'}
              </dd>
              <dd className="mt-1 text-[13px] text-ink-2 lg:text-sm dark:text-snow-2">
                {forecast ? (
                  <>
                    {forecast.condition}
                    {forecast.precipitationProb > 0 && (
                      <span className="text-hydro dark:text-hydro-soft">
                        {' '}
                        · pluie {forecast.precipitationProb}&nbsp;%
                      </span>
                    )}
                  </>
                ) : (
                  'Prévisions disponibles à J-14'
                )}
              </dd>
            </div>
            <div className="min-w-0 pl-3.5">
              <dt className={cn(marginLabel, 'flex items-center gap-2')}>
                <WindRose
                  fromDeg={forecast?.windDirection ?? 0}
                  className={cn('size-5', !forecast && 'opacity-40')}
                />
                Vent
              </dt>
              <dd className="mt-1.5 font-semiwide text-2xl font-extrabold leading-none tabular-nums text-ink lg:text-[1.75rem] dark:text-snow">
                {forecast ? `${forecast.windSpeed} km/h` : '—'}
              </dd>
              <dd className="mt-1 text-[13px] text-ink-2 lg:text-sm dark:text-snow-2">
                {forecast ? windFrom(forecast.windCardinal) : 'À venir'}
              </dd>
            </div>
          </dl>
          {advice && (
            <p className="border-t border-line px-4 py-2.5 text-[13px] italic text-ink-2 lg:text-sm dark:border-night-line dark:text-snow-2">
              {advice}
            </p>
          )}
        </div>

        <div className="mt-8 lg:relative lg:col-start-1 lg:row-start-2 lg:mx-px lg:mb-px lg:mt-7 lg:px-9">
          <p
            id="cover-groups"
            className={cn(marginLabel, 'border-b border-ink pb-2 dark:border-snow-3')}
          >
            Groupes{distance ? ` · ${distance}` : ''}
          </p>
          <CoverGroups traces={traces} counts={pollOpen ? groupCounts : undefined} />

          <div className="corner-ticks mt-8 p-4 dark:[--tick:var(--color-snow-3)] lg:-mx-9 lg:mt-5 lg:flex lg:items-center lg:justify-between lg:gap-6 lg:border-t lg:border-line lg:bg-paper-2 lg:bg-none lg:px-9 lg:pb-6 lg:pt-4 dark:lg:border-night-line dark:lg:bg-night-3">
            <p className="text-sm text-ink-2 dark:text-snow-2">
              <strong className="block font-semibold text-ink dark:text-snow">
                Première sortie avec nous ?
              </strong>
              Trois sorties d&apos;essai offertes, sans engagement.
            </p>
            <Link
              href="/rejoindre"
              className="group mt-2 inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-brand-strong transition-colors hover:text-brand lg:mt-0 dark:text-brand-soft"
            >
              Rejoindre le club
              <ArrowRightIcon
                className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>

      {/* Lower sheet margin: standing information (managed in admin) + scale */}
      <div className="relative border-t border-ink bg-paper/[0.96] dark:border-night-line-strong dark:bg-night/[0.96]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:flex-1 lg:gap-x-0">
            {cards.map((card, idx) => (
              <div
                key={card.id || idx}
                className={cn(
                  'min-w-0',
                  idx > 0 && 'lg:border-l lg:border-line lg:pl-5 dark:lg:border-night-line',
                  idx < 3 && 'lg:pr-5'
                )}
              >
                <dt className={cn(marginLabel, 'truncate')}>{card.label}</dt>
                <dd className="truncate text-sm font-semibold text-ink dark:text-snow">
                  {card.value}
                  {card.detail ? (
                    <span className="font-normal text-ink-3 dark:text-snow-3"> {card.detail}</span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex items-end justify-between gap-5 lg:justify-end">
            <p className="max-w-[18rem] text-[10.5px] leading-snug text-ink-3 lg:text-right dark:text-snow-3">
              {MAP_CREDITS}
            </p>
            <div className="flex shrink-0 items-end gap-3 [--sheet:1400px] sm:[--sheet:1900px] lg:[--sheet:2700px]">
              <ScaleBar km={2} widthClassName="w-[calc(var(--sheet)*2/32)]" />
              <NorthArrow className="h-7" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
