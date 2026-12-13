import type { ChartInk } from '@/app/lib/inks';
import type { WindQuarter } from '@/app/features/planner/lib/wind';

/**
 * One set of inks for the four sides of the wind, read alike on the map line, the arrows, the split
 * bar and the strip under the profile: face route red, left hydro blue, right amber, back woodland
 * green (the route sheet's red / amber / green, the side wind split by the hand it comes from).
 * `arrow` keeps 3:1 against its disc: ink on amber, white on the others.
 */
export const QUARTER_STYLE: Record<
  WindQuarter,
  { label: string; short: string; ink: ChartInk; swatch: string; fill: string; disc: string; arrow: string }
> = {
  face: { label: 'De face', short: 'face', ink: 'brand', swatch: 'bg-brand', fill: 'fill-brand', disc: 'fill-brand', arrow: 'fill-white' },
  gauche: { label: 'De gauche', short: 'gauche', ink: 'hydro', swatch: 'bg-hydro', fill: 'fill-hydro', disc: 'fill-hydro', arrow: 'fill-white' },
  droite: { label: 'De droite', short: 'droite', ink: 'ambre', swatch: 'bg-ambre', fill: 'fill-ambre', disc: 'fill-ambre', arrow: 'fill-ink' },
  dos: { label: 'Dans le dos', short: 'dos', ink: 'vert', swatch: 'bg-vert', fill: 'fill-vert', disc: 'fill-vert', arrow: 'fill-white' },
};
