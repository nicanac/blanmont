import React, { useId } from 'react';
import type { StampLevel } from '@/app/lib/brevet/progress';
import { ROUTE, type Control } from '@/app/lib/brevet/course';
import { cn } from '@/app/utils/cn';
import { landmarkOf } from './landmarks';

/** Names too long for a round stamp are cut as the road signs cut them. */
const SHORT: Record<string, string> = {
  'Nil-Saint-Vincent': 'Nil-St-Vincent',
  'Mont-Saint-Guibert': 'Mont-St-Guibert',
};

export const LEVELS: Record<StampLevel, { name: string; ink: string; text: string }> = {
  3: { name: 'En solo', ink: 'text-brand dark:text-brand-soft', text: 'sans aide' },
  2: { name: 'En relais', ink: 'text-hydro dark:text-hydro-soft', text: 'avec un peu d’aide' },
  1: { name: 'Dans la roue', ink: 'text-bistre-ink dark:text-bistre-soft', text: 'en suivant le capitaine' },
};

/** A hand never stamps straight: a fixed tilt per control. */
const TILT = ['-rotate-6', 'rotate-3', '-rotate-12', 'rotate-6', '-rotate-3', 'rotate-12', '-rotate-6', 'rotate-3', '-rotate-6', 'rotate-6', '-rotate-3', 'rotate-3', '-rotate-6'];

const stampDate = (iso: string): string =>
  new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Brussels' })
    .format(new Date(iso))
    .replace('.', '')
    .toUpperCase();

/**
 * The rubber stamp of a control: village around the edge, its landmark, the kilometre and the day. The ink says how
 * the control was ridden. The rough edge is an SVG displacement, as rubber on paper.
 */
export function Stamp({
  control,
  post = ROUTE.controls[control],
  mark = landmarkOf(control),
  level,
  date,
  className,
  animated = false,
  onPaper = false,
}: {
  control: number;
  /** The village, when it is not on the members' loop. */
  post?: Control;
  /** What is carved in the middle, in a 24 × 24 frame. */
  mark?: React.ReactNode;
  level: StampLevel;
  date: string;
  className?: string;
  animated?: boolean;
  /** On a sheet that stays white at night (the diploma): the day inks. */
  onPaper?: boolean;
}): React.ReactElement {
  const id = useId();
  const { name, km } = post;
  const top = (SHORT[name] ?? name).toUpperCase();
  const letter = Math.min(9.5, 132 / (top.length * 0.72));
  const { ink, name: levelName } = LEVELS[level];
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Tampon de ${name}, ${levelName.toLowerCase()}, le ${stampDate(date).toLowerCase()}`}
      className={cn(onPaper ? ink.replace(/ dark:\S+/, '') : ink, TILT[control % TILT.length], animated && 'brevet-stamp-down', className)}
    >
      <defs>
        <path id={`${id}t`} d="M12.5 50a37.5 37.5 0 0 1 75 0" />
        <path id={`${id}b`} d="M8.5 50a41.5 41.5 0 0 0 83 0" />
        <filter id={`${id}r`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed={control + 3} result="grain" />
          <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.6" result="rough" />
          {/* Where the rubber did not take the ink: small specks, never a whole letter. */}
          <feTurbulence type="fractalNoise" baseFrequency="0.24" numOctaves="2" seed={control + 11} result="specks" />
          <feColorMatrix in="specks" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -8 6" result="worn" />
          <feComposite in="rough" in2="worn" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#${id}r)`} className="fill-none stroke-current" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="50" cy="50" r="48" strokeWidth="2.4" />
        <circle cx="50" cy="50" r="32.5" strokeWidth="1.2" />
        <text className="fill-current stroke-none font-extrabold" fontSize={letter} letterSpacing="0.4">
          <textPath href={`#${id}t`} startOffset="50%" textAnchor="middle">
            {top}
          </textPath>
        </text>
        <text className="fill-current stroke-none font-bold" fontSize="6.4" letterSpacing="0.7">
          <textPath href={`#${id}b`} startOffset="50%" textAnchor="middle">
            {`BREVET · KM ${km.toLocaleString('fr-BE')}`}
          </textPath>
        </text>
        <svg x="36" y="24" width="28" height="28" viewBox="0 0 24 24" strokeWidth="1.5">
          {mark}
        </svg>
        <text x="50" y="62" textAnchor="middle" className="fill-current stroke-none font-bold" fontSize="7.4">
          {stampDate(date)}
        </text>
        <text x="50" y="70.5" textAnchor="middle" className="fill-current stroke-none font-bold" fontSize="5.6" letterSpacing="0.4">
          {levelName.toUpperCase()}
        </text>
      </g>
    </svg>
  );
}

/** The landmark alone, for a page of the logbook that has no stamp yet. */
export function Landmark({ control, mark = landmarkOf(control), className }: { control: number; mark?: React.ReactNode; className?: string }): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('fill-none stroke-current', className)} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      {mark}
    </svg>
  );
}
