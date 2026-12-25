import React, { useId } from 'react';
import type { StampLevel } from '@/app/lib/brevet/progress';
import { ROUTE } from '@/app/lib/brevet/course';
import { cn } from '@/app/utils/cn';

/** What the café owner of each village would have carved on the stamp: its landmark, in a 24 × 24 frame. */
const LANDMARKS: Record<number, string> = {
  // Blanmont: the departure, a wheel
  0: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 4v16M4 12h16M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6',
  // Chastre: the railway
  1: 'M8 3 5 21M16 3l3 18M7.4 7h9.2M6.7 11h10.6M6 15h12M5.4 19h13.2',
  // Gentinnes: an ear of wheat, the plateau
  2: 'M12 21V6M12 9c-3 0-4-2-4-4 3 0 4 2 4 4 0-2 1-4 4-4 0 2-1 4-4 4M12 14c-3 0-4-2-4-4 3 0 4 2 4 4 0-2 1-4 4-4 0 2-1 4-4 4M12 19c-3 0-4-2-4-4 3 0 4 2 4 4 0-2 1-4 4-4 0 2-1 4-4 4',
  // Villers-la-Ville: the arches of the abbey
  3: 'M3 21V11a4 4 0 0 1 8 0v10M13 21V11a4 4 0 0 1 8 0v10M12 21V8M2 21h20M9 4.5h6M12 4.5V8',
  // Sombreffe: the castle
  4: 'M5 21V5h2.5v2H10V5h4v2h2.5V5H19v16M3 21h18M10 21v-5a2 2 0 0 1 4 0v5M12 10v2',
  // Gembloux: the belfry
  5: 'M8 21V9h8v12M6 21h12M8 9l1.5-3h5L16 9M10 6V4.5h4V6M12 4.5V2M12 12.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3',
  // Grand-Leez: the windmill
  6: 'M9 21l1.2-10h3.6L15 21M7 21h10M12 9 5 3M12 9l7-6M12 9 6 15M12 9l6 6M12 8a1 1 0 1 0 0 2 1 1 0 0 0 0-2',
  // Perwez: the wind turbines
  7: 'M12 10v11M9 21h6M12 9 12 2M12 9l6 4M12 9l-6 4M12 7.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4',
  // Tourinnes: the church tower
  8: 'M9 21V10h6v11M9 10l3-7 3 7M15 14h5v7M6 21h15M12 13.5v2.5M12 3V1.5',
  // Nil-Saint-Vincent: the geographic centre of Belgium
  9: 'M12 2v20M2 12h20M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  // Corbais: the square farm
  10: 'M3 21V11l4.5-4L12 11v10M12 12h9v9M12 12l2-3h5l2 3M2 21h20M6 21v-5h3v5M15.5 21v-4h2.5v4',
  // Mont-Saint-Guibert: the Orne in its valley
  11: 'M2 7c3-3 5-3 7 0s4 3 6 0 4-3 7 0M2 13c3-3 5-3 7 0s4 3 6 0 4-3 7 0M2 19c3-3 5-3 7 0s4 3 6 0 4-3 7 0',
  12: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 4v16M4 12h16M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6',
};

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
  level,
  date,
  className,
  animated = false,
  onPaper = false,
}: {
  control: number;
  level: StampLevel;
  date: string;
  className?: string;
  animated?: boolean;
  /** On a sheet that stays white at night (the diploma): the day inks. */
  onPaper?: boolean;
}): React.ReactElement {
  const id = useId();
  const { name, km } = ROUTE.controls[control];
  const top = (SHORT[name] ?? name).toUpperCase();
  const letter = Math.min(9.5, 132 / (top.length * 0.72));
  const { ink, name: levelName } = LEVELS[level];
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Tampon de ${name}, ${levelName.toLowerCase()}, le ${stampDate(date).toLowerCase()}`}
      className={cn(onPaper ? ink.replace(/ dark:\S+/, '') : ink, TILT[control], animated && 'brevet-stamp-down', className)}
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
        <svg x="36" y="24" width="28" height="28" viewBox="0 0 24 24">
          <path d={LANDMARKS[control]} strokeWidth="1.5" />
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
export function Landmark({ control, className }: { control: number; className?: string }): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('fill-none stroke-current', className)}>
      <path d={LANDMARKS[control]} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
