import React from 'react';
import { PracticeHint } from '@/app/components/brevet/PracticeHint';
import { cn } from '@/app/utils/cn';
import TerritoryMap from './TerritoryMap';
import { formatCoordinate, territory } from './territory';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

export interface SheetLegendRow {
  term: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
}

export interface SheetHeaderProps {
  title: React.ReactNode;
  /** Chip printed beside the title, outside the h1 so the heading text stays the title alone. */
  titleBadge?: React.ReactNode;
  description?: React.ReactNode;
  /** Sheet name printed in the lower margin after "Feuille ·" (e.g. "Calendrier"). */
  sheet: string;
  /** Key facts printed as the cartouche legend. */
  legend?: SheetLegendRow[];
  actions?: React.ReactNode;
  /** Point of the territory (sheet %, Blanmont = 50/50) centred in the band. */
  focus?: { x: number; y: number };
  /** Drench the cartouche in one map ink. */
  tone?: 'paper' | 'vert' | 'rouge' | 'nuit';
  size?: 'md' | 'lg';
  /** Extra content under the description (chips, selectors). */
  children?: React.ReactNode;
  /** Extra block printed in the legend column, under the legend rows. */
  legendFooter?: React.ReactNode;
  /**
   * Block printed under the main column from `lg`, and after the legend column on phones,
   * so a long list (participants) never pushes the legend to the bottom of the page.
   */
  mainFooter?: React.ReactNode;
  className?: string;
}

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON = 111.32 * Math.cos((territory.center.lat * Math.PI) / 180);

function focusCoordinates(x: number, y: number): string {
  const half = territory.extentKm / 2;
  const lat = territory.center.lat + ((50 - y) / 50) * (half / KM_PER_DEG_LAT);
  const lon = territory.center.lon + ((x - 50) / 50) * (half / KM_PER_DEG_LON);
  return `${formatCoordinate(lat, 'lat')} · ${formatCoordinate(lon, 'lon')}`;
}

/**
 * Minimum sheet width in `cqi` so a focus point at `focusX`% reaches both edges of its
 * inline-size container (`left <= 0` and `left + sheet >= 100cqi`). Clamps the edge margin
 * away from 0/100 so extreme coordinates stay finite, and adds 1 cqi of bleed against
 * subpixel rounding on fractional DPR displays.
 */
export function minSheetWidthCqi(focusX: number): number {
  const fx = Math.min(95, Math.max(5, focusX)) / 100;
  const edge = Math.min(fx, 1 - fx);
  return Math.ceil(50 / edge) + 1;
}

/** Titles whose longest word has this many letters may not fit the panel at the normal size. */
const LONG_WORD_LETTERS = 11;
/** Width of a capital in the display face, in em, rounded up from the widest long words. */
const CAPITAL_EM = 0.87;

/**
 * Largest title size, in `cqi` of the main column, at which the longest word stays on one line,
 * or null when every word is short enough for the normal size.
 */
export function longWordTitleCqi(title: React.ReactNode): number | null {
  if (typeof title !== 'string') return null;
  const longest = Math.max(0, ...title.split(/[\s-]+/).map((word) => word.length));
  return longest >= LONG_WORD_LETTERS
    ? Math.floor(1000 / (longest * CAPITAL_EM)) / 10
    : null;
}

/** Keeps a short hyphenated word (« week-end ») on one line: browsers break after any hyphen. */
function keepHyphenatedWords(title: React.ReactNode): React.ReactNode {
  if (typeof title !== 'string' || !title.includes('-')) return title;
  return title.split(/(\S+-\S+)/).map((part, i) =>
    i % 2 === 1 && part.length < LONG_WORD_LETTERS ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    )
  );
}

const toneStyles = {
  paper: {
    panel: 'bg-white text-ink dark:bg-night-2 dark:text-snow',
    description: 'text-ink-2 dark:text-snow-2',
    legendBorder: 'border-line dark:border-night-line',
    term: 'text-ink-3 dark:text-snow-3',
    value: 'text-ink dark:text-snow',
    hint: 'text-ink-3 dark:text-snow-3',
  },
  vert: {
    panel: 'bg-vert text-white [--nl:rgb(255_255_255/0.85)] dark:bg-vert-strong',
    description: 'text-white',
    legendBorder: 'border-white/25',
    term: 'text-white',
    value: 'text-white',
    hint: 'text-white',
  },
  rouge: {
    panel: 'bg-brand text-white [--nl:rgb(255_255_255/0.85)]',
    description: 'text-white',
    legendBorder: 'border-white/25',
    term: 'text-white',
    value: 'text-white',
    hint: 'text-white',
  },
  nuit: {
    panel: 'bg-ink text-snow [--nl:var(--color-snow-3)] dark:bg-night-3',
    description: 'text-snow-2',
    legendBorder: 'border-night-line-strong',
    term: 'text-snow-3',
    value: 'text-snow',
    hint: 'text-snow-3',
  },
} as const;

/**
 * Page cartouche: every page opens on a band of the club's real territory with its
 * title block printed on top, like the title panel of a topographic sheet.
 * Key facts sit in the cartouche legend rather than as oversized metrics.
 */
export function SheetHeader({
  title,
  titleBadge,
  description,
  sheet,
  legend,
  actions,
  focus = { x: 50, y: 50 },
  tone = 'paper',
  size = 'md',
  children,
  legendFooter,
  mainFooter,
  className,
}: SheetHeaderProps): React.ReactElement {
  const t = toneStyles[tone];
  const hasLegend = Boolean(legend && legend.length > 0);
  // From lg the legend spans both rows on the right: main column on row 1, its footer on row 2.
  // On phones the source order applies: main, legend, footer.
  const splitMain = hasLegend && Boolean(mainFooter);

  const titleCqi = longWordTitleCqi(title);

  const heading = (
    <h1
      lang="fr"
      style={titleCqi ? ({ '--title-fit': `${titleCqi}cqi` } as CSSVars) : undefined}
      className={cn(
        'max-w-[20ch] min-w-0 text-balance hyphens-auto [hyphenate-limit-chars:10_4_4] wrap-break-word sm:hyphens-manual font-wide font-extrabold uppercase tracking-[-0.01em]',
        size === 'lg'
          ? 'text-[min(clamp(2rem,6vw,5.25rem),var(--title-fit,100vw))]'
          : 'text-[min(clamp(1.65rem,4.8vw,4.25rem),var(--title-fit,100vw))]',
        'leading-[0.94]'
      )}
    >
      {keepHyphenatedWords(title)}
    </h1>
  );

  return (
    <header
      className={cn(
        'relative border-b border-line bg-paper dark:border-night-line dark:bg-night',
        className
      )}
    >
      {/* Inline-size container so --sheet grows via cqi on wide viewports when focus.x is
          off-center (matching Footer.tsx), while keeping the 1500px / 2300px floor. */}
      <div
        data-sheet-band
        className="@container relative h-32 overflow-hidden border-b border-line [--sheet:max(1500px,var(--sheet-min))] sm:h-40 sm:[--sheet:max(2300px,var(--sheet-min))] dark:border-night-line"
        style={
          {
            '--fx': String(focus.x / 100),
            '--fy': String(focus.y / 100),
            '--sheet-min': `${minSheetWidthCqi(focus.x)}cqi`,
          } as CSSVars
        }
      >
        <TerritoryMap
          labels={2}
          marker="point"
          sheetClassName="w-(--sheet) left-[calc(50%-var(--sheet)*var(--fx))] top-[calc(50%-var(--sheet)*var(--fy))]"
        />
        <div
          className="map-grid absolute inset-0 opacity-70 [--grid:calc(var(--sheet)/16)] [--grid-x:calc(50%-var(--sheet)*var(--fx))] [--grid-y:calc(50%-var(--sheet)*var(--fy))]"
          aria-hidden="true"
        />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className={cn(
            'neatline relative -mt-14 grid shadow-md sm:-mt-20 lg:grid-cols-12',
            splitMain && 'lg:grid-rows-[auto_1fr]',
            t.panel
          )}
        >
          <div
            className={cn(
              'min-w-0 p-6 sm:p-10',
              // A long word is sized against this column, so the title never breaks inside it.
              titleCqi && '@container',
              hasLegend ? 'lg:col-span-8' : 'lg:col-span-12',
              splitMain && 'lg:col-start-1 lg:row-start-1 lg:pb-6'
            )}
          >
            {/* Display titles never hyphenate from sm up: the words fit, and « PELO-/TON » reads
                badly. On phones only words of 10+ letters in a title that is not plain text may break, with at
                least 4 letters on each side; wrap-break-word is the safety net when a browser has
                no fr hyphenation dictionary, so the title never leaves the panel. */}
            {titleBadge ? (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                {heading}
                {titleBadge}
              </div>
            ) : (
              heading
            )}
            {description && (
              <div
                className={cn(
                  'mt-5 max-w-[62ch] text-base leading-relaxed sm:text-lg',
                  t.description
                )}
              >
                {description}
              </div>
            )}
            {children && <div className="mt-6">{children}</div>}
            {/* action-row: on phones the buttons fill each line (globals.css). */}
            {actions && (
              <div className="action-row mt-7 flex flex-wrap items-center gap-3">{actions}</div>
            )}
          </div>

          {hasLegend && (
            <div
              data-slot="sheet-legend"
              className={cn(
                '@container/legend border-t px-6 py-5 sm:px-10 lg:col-span-4 lg:border-l lg:border-t-0 lg:px-8 lg:py-9',
                splitMain && 'lg:col-start-9 lg:row-span-2 lg:row-start-1',
                t.legendBorder
              )}
            >
              {/* The legend is a stack of ruled rows in the lg side column and on phones. Once it
                  has room (full width under the title, from about 640px) the rows sit side by side
                  as columns split by a hairline, wrapping to a new line when they no longer fit.
                  The first column's rule is pushed 21px out to the left and clipped (x only, so a
                  focused link keeps its ring), whatever row a wrap puts the cell on. */}
              <div className="@md/legend:-ml-2 @md/legend:overflow-x-clip @md/legend:pl-2">
                <dl className="@md/legend:-ml-[calc(1.25rem+1px)] @md/legend:grid @md/legend:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] @md/legend:gap-x-5 @md/legend:gap-y-4">
                  {legend!.map((row) => (
                    <div
                      key={row.term}
                      className={cn(
                        'border-b py-3 last:border-b-0 first:pt-0 last:pb-0',
                        '@md/legend:border-b-0 @md/legend:border-l @md/legend:py-0 @md/legend:pl-5',
                        t.legendBorder
                      )}
                    >
                      <dt
                        className={cn(
                          'font-narrow text-legend font-bold uppercase tracking-[0.12em]',
                          t.term
                        )}
                      >
                        {row.term}
                      </dt>
                      <dd
                        className={cn(
                          'mt-1 font-semiwide text-base font-bold leading-snug tabular-nums',
                          t.value
                        )}
                      >
                        {row.value}
                      </dd>
                      {row.hint && <dd className={cn('mt-0.5 text-xs', t.hint)}>{row.hint}</dd>}
                    </div>
                  ))}
                </dl>
              </div>
              {legendFooter && (
                <div className={cn('mt-5 border-t pt-5', t.legendBorder)}>{legendFooter}</div>
              )}
            </div>
          )}

          {mainFooter && (
            <div
              data-slot="sheet-main-footer"
              className={cn(
                'min-w-0 border-t px-6 pt-5 pb-6 sm:px-10 sm:pb-10',
                splitMain
                  ? 'lg:col-span-8 lg:col-start-1 lg:row-start-2 lg:border-t-0 lg:pt-0'
                  : 'lg:col-span-12',
                t.legendBorder
              )}
            >
              {/* From lg the footer continues the main column: an inset rule instead of the
                  full-width one that separates it from the legend on phones. */}
              <div className={cn(splitMain && 'lg:border-t lg:pt-5', t.legendBorder)}>
                {mainFooter}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 py-3 font-narrow text-legend font-semibold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
          <span>Feuille · {sheet}</span>
          <PracticeHint />
          <span className="tabular-nums normal-case tracking-[0.04em]">
            {focusCoordinates(focus.x, focus.y)}
          </span>
        </div>
      </div>
    </header>
  );
}

export default SheetHeader;
