'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import { getRideConditions } from '@/app/lib/weather';
import {
  adviseOutfit,
  deg,
  GROUP_LABELS,
  type ComfortProfile,
  type GarmentGroup,
  type OutfitAdvice,
  type OutfitAlert,
  type OutfitItem,
  type RideConditions,
} from '@/app/lib/ride-outfit';
import CountUp from '@/app/components/reactbits/CountUp';
import RotatingText from '@/app/components/reactbits/RotatingText';
import { GarmentGlyph, HangerGlyph } from './GarmentGlyph';
import { OutfitFigure, OutfitFigureKey } from './OutfitFigure';

/* ── Comfort setting: one per device, shared by every guide on the page ───────────────── */

const COMFORT_KEY = 'blanmont:tenue-confort';
const comfortListeners = new Set<() => void>();

function readComfort(): ComfortProfile {
  try {
    const v = window.localStorage.getItem(COMFORT_KEY);
    return v === 'frileux' || v === 'chaud' ? v : 'normal';
  } catch {
    return 'normal';
  }
}

function writeComfort(value: ComfortProfile): void {
  try {
    window.localStorage.setItem(COMFORT_KEY, value);
  } catch {
    /* private mode: the choice lasts for the page */
  }
  comfortListeners.forEach((fn) => fn());
}

function subscribeComfort(fn: () => void): () => void {
  comfortListeners.add(fn);
  const onStorage = (e: StorageEvent): void => {
    if (e.key === COMFORT_KEY) fn();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    comfortListeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

export function useComfortProfile(): [ComfortProfile, (v: ComfortProfile) => void] {
  const value = useSyncExternalStore(subscribeComfort, readComfort, () => 'normal' as const);
  return [value, writeComfort];
}

const COMFORT_OPTIONS: { id: ComfortProfile; label: string; hint: string }[] = [
  { id: 'frileux', label: 'Frileux', hint: 'Habillé pour 3 °C de moins' },
  { id: 'normal', label: 'Normal', hint: 'Le conseil du club' },
  { id: 'chaud', label: "J'ai chaud", hint: 'Habillé pour 3 °C de plus' },
];

/* ── Pieces ───────────────────────────────────────────────────────────────────────────── */

const alertTone: Record<OutfitAlert['tone'], string> = {
  ambre: 'border-ambre/60 bg-ambre/10 text-ambre-ink dark:text-ambre',
  brand: 'border-brand/50 bg-brand/5 text-brand-strong dark:text-brand-soft',
  hydro: 'border-hydro/50 bg-hydro-tint text-hydro dark:bg-hydro/15 dark:text-hydro-soft',
};

function ItemRow({
  item,
  checked,
  onToggle,
}: {
  item: OutfitItem;
  checked: boolean;
  onToggle: () => void;
}): React.ReactElement {
  return (
    <li>
      <label
        className={cn(
          'group/item flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-sm px-1.5 py-1.5 transition-colors',
          'hover:bg-paper-2 dark:hover:bg-night-3',
          'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-brand'
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="size-4 shrink-0 cursor-pointer accent-vert focus-visible:outline-none"
        />
        <GarmentGlyph
          id={item.id}
          className={cn(
            'size-6 transition-colors',
            checked ? 'text-vert dark:text-vert-vif' : 'text-ink-2 dark:text-snow-2'
          )}
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block text-sm font-semibold leading-tight text-ink transition-colors dark:text-snow',
              checked && 'text-ink-3 line-through decoration-vert/60 dark:text-snow-3'
            )}
          >
            {item.label}
          </span>
          {(item.reason || item.removable) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3 dark:text-snow-3">
              {item.removable && (
                <span className="font-narrow font-bold uppercase tracking-[0.08em] text-bistre-ink dark:text-bistre-soft">
                  Se retire en route
                </span>
              )}
              {item.reason && <span className="tabular-nums">{item.reason}</span>}
            </span>
          )}
        </span>
      </label>
    </li>
  );
}

function ItemGroup({
  title,
  items,
  packed,
  toggle,
}: {
  title: string;
  items: OutfitItem[];
  packed: Set<string>;
  toggle: (id: string) => void;
}): React.ReactElement | null {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-1 border-b border-line pb-1 font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:border-night-line dark:text-snow-3">
        {title}
      </h4>
      <ul className="grid gap-x-3 sm:grid-cols-2">
        {items.map((item) => (
          <ItemRow key={item.id} item={item} checked={packed.has(item.id)} onToggle={() => toggle(item.id)} />
        ))}
      </ul>
    </div>
  );
}

/** Rotates the key items once in the summary, then settles on the full line (WCAG 2.2.2: < 5 s). */
function Highlights({ items, play }: { items: string[]; play: boolean }): React.ReactElement {
  const [settled, setSettled] = useState(false);
  const line = items.join(' · ');
  if (!play || settled || items.length < 2) {
    return <span className="block truncate">{line}</span>;
  }
  return (
    <RotatingText
      texts={items}
      effect="slide"
      loop={false}
      rotationInterval={1500}
      staggerDuration={0.012}
      splitBy="words"
      mainClassName="overflow-hidden whitespace-nowrap"
      onNext={(i) => {
        if (i === items.length - 1) window.setTimeout(() => setSettled(true), 1500);
      }}
    />
  );
}

/* ── Guide ────────────────────────────────────────────────────────────────────────────── */

interface RideOutfitGuideProps {
  isoDate?: string;
  departure?: string;
  /** Expected ride length in hours (see `rideHoursFromDistances`). */
  hours?: number;
  /** Summary label; "Tenue conseillée" by default, "Samedi matin" in the poll. */
  heading?: string;
  /** Printed after the heading in the summary, e.g. the departure time. */
  subheading?: string;
  /** Test hook: conditions to use instead of the forecast. */
  conditions?: RideConditions | null;
  className?: string;
}

/**
 * What to wear for a ride, folded into one line under the forecast: band, felt temperature and
 * the items people forget. Opened, it dresses the rider figure, lists what to wear, what goes
 * in the pockets and what to think of, as a checklist to tick while getting ready. Renders
 * nothing while the forecast loads or when the ride is outside it.
 */
export default function RideOutfitGuide({
  isoDate,
  departure,
  hours = 3,
  heading = 'Tenue conseillée',
  subheading,
  conditions: given,
  className,
}: RideOutfitGuideProps): React.ReactElement | null {
  const requestKey = `${isoDate ?? ''}|${departure ?? ''}|${hours}`;
  const [fetched, setFetched] = useState<{ key: string; value: RideConditions | null } | null>(null);
  const [comfort, setComfort] = useComfortProfile();
  const [open, setOpen] = useState(false);
  const [packed, setPacked] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (given !== undefined || !isoDate) return;
    let alive = true;
    getRideConditions(isoDate, departure, hours)
      .then((value) => alive && setFetched({ key: requestKey, value }))
      .catch(() => alive && setFetched({ key: requestKey, value: null }));
    return () => {
      alive = false;
    };
  }, [given, isoDate, departure, hours, requestKey]);

  const conditions = given !== undefined ? given : fetched?.key === requestKey ? fetched.value : null;
  if (!conditions) return null;

  const advice: OutfitAdvice = adviseOutfit(conditions, comfort);
  const wear = advice.items.filter((i) => i.mode === 'porter' && i.group !== 'accessoires');
  const carry = advice.items.filter((i) => i.mode === 'emporter' && i.group !== 'accessoires');
  const extras = advice.items.filter((i) => i.group === 'accessoires');
  const byGroup = (g: GarmentGroup): OutfitItem[] => wear.filter((i) => i.group === g);
  const total = advice.items.length;
  const done = advice.items.filter((i) => packed.has(i.id)).length;
  const ready = total > 0 && done === total;

  const toggle = (id: string): void =>
    setPacked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const figureLabel = `Tenue ${advice.bandLabel.toLowerCase()} : ${wear.map((i) => i.label).join(', ')}.`;
  const facts = [
    departure ? `Départ ${departure.replace(/^Départ à\s*/i, '')}` : null,
    `${String(Math.round(conditions.hours * 10) / 10).replace('.', ',')} h de selle`,
    `${deg(conditions.tempMin)} à ${deg(conditions.tempMax)}`,
    `vent ${Math.round(conditions.windSpeed)} km/h`,
    conditions.precipitationProb >= 10 ? `pluie ${Math.round(conditions.precipitationProb)} %` : null,
  ].filter(Boolean);

  return (
    <details
      className={cn(
        'outfit-details group/outfit rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2',
        className
      )}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary
        className={cn(
          'flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs [&::-webkit-details-marker]:hidden',
          'rounded-md hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:bg-night-3'
        )}
      >
        <ChevronRightIcon
          className="size-4 shrink-0 text-ink-3 transition-transform duration-200 group-open/outfit:rotate-90 dark:text-snow-3"
          aria-hidden="true"
        />
        <HangerGlyph className="size-5 text-bistre-ink dark:text-bistre-soft" />
        <span className="shrink-0 font-narrow font-bold uppercase tracking-[0.08em] text-ink dark:text-snow">
          {heading}
          {subheading && <span className="ml-1.5 font-normal normal-case tracking-normal text-ink-3 dark:text-snow-3">{subheading}</span>}
        </span>
        <span className="shrink-0 rounded-full border border-bistre/40 px-2 py-0.5 font-semibold tabular-nums text-bistre-ink dark:border-bistre-soft/40 dark:text-bistre-soft">
          {advice.bandLabel} · {deg(advice.effective)}
        </span>
        <span className="hidden min-w-0 flex-1 text-ink-2 sm:block dark:text-snow-2">
          {!open && <Highlights key={requestKey} items={advice.highlights} play />}
        </span>
        {advice.alerts.length > 0 && (
          <span
            className="ml-auto size-2 shrink-0 rounded-full bg-ambre sm:ml-0"
            title={advice.alerts.map((a) => a.text).join(' ')}
            aria-label={`${advice.alerts.length} alerte${advice.alerts.length > 1 ? 's' : ''}`}
            role="img"
          />
        )}
      </summary>

      <div className="space-y-4 border-t border-line px-3 pb-4 pt-3 sm:px-4 dark:border-night-line">
        {/* Phone: the key items the summary had no room for. */}
        <p className="text-xs text-ink-2 sm:hidden dark:text-snow-2">{advice.highlights.join(' · ')}</p>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Ressenti en roulant
            </div>
            <div className="font-semiwide text-3xl font-extrabold leading-none text-ink dark:text-snow">
              {open ? (
                <CountUp
                  key={`${requestKey}|${comfort}`}
                  to={advice.effective}
                  from={Math.round(conditions.tempStart)}
                  duration={0.9}
                  mode="roll"
                  trigger="load"
                  suffix={' °C'}
                />
              ) : (
                <span className="tabular-nums">{deg(advice.effective)}</span>
              )}
            </div>
            <p className="mt-1 text-xs tabular-nums text-ink-3 dark:text-snow-3">{facts.join(' · ')}</p>
          </div>

          <fieldset className="min-w-0">
            <legend className="mb-1 font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Vous êtes plutôt
            </legend>
            <div className="inline-flex rounded-sm border border-line p-0.5 dark:border-night-line">
              {COMFORT_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  title={opt.hint}
                  className={cn(
                    'relative inline-flex min-h-[36px] cursor-pointer items-center rounded-sm px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] transition-colors',
                    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-brand',
                    comfort === opt.id
                      ? 'bg-ink text-white dark:bg-snow dark:text-ink'
                      : 'text-ink-2 hover:bg-paper-2 dark:text-snow-2 dark:hover:bg-night-3'
                  )}
                >
                  <input
                    type="radio"
                    name={`confort-${requestKey}`}
                    value={opt.id}
                    checked={comfort === opt.id}
                    onChange={() => setComfort(opt.id)}
                    className="sr-only"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        {advice.alerts.length > 0 && (
          <ul className="space-y-1.5">
            {advice.alerts.map((a) => (
              <li key={a.id} className={cn('rounded-sm border px-3 py-2 text-xs font-semibold', alertTone[a.tone])}>
                {a.text}
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-4 sm:grid-cols-[minmax(0,9rem)_1fr]">
          <figure className="mx-auto w-32 sm:w-full">
            {/* Mounted on open so the rider plots in each time the guide unfolds. */}
            {open && <OutfitFigure coverage={advice.coverage} shell={advice.shell} label={figureLabel} />}
            <figcaption className="mt-2">
              <OutfitFigureKey className="justify-center sm:justify-start" />
            </figcaption>
          </figure>

          <div className="space-y-3">
            <ItemGroup title={GROUP_LABELS.haut} items={byGroup('haut')} packed={packed} toggle={toggle} />
            <ItemGroup title={GROUP_LABELS.bas} items={byGroup('bas')} packed={packed} toggle={toggle} />
            <ItemGroup title={GROUP_LABELS.extremites} items={byGroup('extremites')} packed={packed} toggle={toggle} />
            <ItemGroup title="Dans les poches" items={carry} packed={packed} toggle={toggle} />
            <ItemGroup title={GROUP_LABELS.accessoires} items={extras} packed={packed} toggle={toggle} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 dark:border-night-line">
          <p className="text-xs text-ink-3 dark:text-snow-3" aria-live="polite">
            {ready ? (
              <span className="stamp-in inline-flex items-center gap-1.5 rounded-sm border-2 border-vert px-2 py-0.5 font-narrow font-extrabold uppercase tracking-[0.12em] text-vert-strong dark:text-vert-vif">
                Prêt à rouler
              </span>
            ) : (
              <span className="tabular-nums">
                {done} / {total} prêt{done > 1 ? 's' : ''}, cochez en vous habillant
              </span>
            )}
          </p>
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Prévisions Open-Meteo. Conseil indicatif, chacun connaît son corps.
          </p>
        </div>
      </div>
    </details>
  );
}
