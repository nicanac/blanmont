'use client';

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { formatNumber } from '@/app/utils/format';
import { GRADE_BANDS, gradeBand, gradeStrokeClass, gradeRuns, smoothedGrades, type GradeBand } from '../lib/route-charts';
import SwatchLegend from './SwatchLegend';

export interface ElevationProfileProps {
  /** Sampled [distanceKm, elevationM] points from GPX. */
  points: [number, number][];
  /** Total route distance fallback in km. */
  totalDistanceKm?: number;
  /** Currently highlighted point index (for external sync). */
  activeIndex?: number | null;
  /** Callback fired as the user hovers or scrubs with keyboard. */
  onHoverIndex?: (index: number | null) => void;
}

const SVG_WIDTH = 720;
const SVG_HEIGHT = 180;
const PAD_LEFT = 44;
const PAD_RIGHT = 14;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;

/**
 * Pure SVG elevation profile: bistre relief, line coloured by grade (smoothed over 400 m),
 * interactive pointer/keyboard scrub and an accessible sr-only checkpoint summary table.
 */
export default function ElevationProfile({
  points,
  totalDistanceKm,
  activeIndex: externalIndex,
  onHoverIndex,
}: ElevationProfileProps): React.ReactElement | null {
  const [localIndex, setLocalIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const chartId = useId();

  const clean = useMemo(
    () =>
      points.filter(
        ([d, e]) => Number.isFinite(d) && Number.isFinite(e)
      ),
    [points]
  );

  const metrics = useMemo(() => {
    if (clean.length < 2) return null;

    const minDist = clean[0][0];
    const maxDist = Math.max(
      clean[clean.length - 1][0],
      typeof totalDistanceKm === 'number' && Number.isFinite(totalDistanceKm) ? totalDistanceKm : 0,
      minDist + 0.1
    );

    let minEle = Infinity;
    let maxEle = -Infinity;
    for (const [, ele] of clean) {
      if (ele < minEle) minEle = ele;
      if (ele > maxEle) maxEle = ele;
    }
    const span = Math.max(20, maxEle - minEle);
    const padEle = span * 0.12;
    const yMin = Math.floor((minEle - padEle) / 5) * 5;
    const yMax = Math.ceil((maxEle + padEle) / 5) * 5;
    const yRange = Math.max(10, yMax - yMin);

    const innerW = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
    const innerH = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

    const grades = smoothedGrades(clean);
    const coords = clean.map(([dist, ele], idx) => {
      const x = PAD_LEFT + ((dist - minDist) / (maxDist - minDist)) * innerW;
      const y = PAD_TOP + innerH - ((ele - yMin) / yRange) * innerH;
      const gradePct = grades[idx];
      return { x, y, dist, ele, gradePct, band: gradeBand(gradePct) };
    });

    const toPath = (list: typeof coords): string =>
      list.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const linePath = toPath(coords);
    // One stroke per run of the same grade band; runs share their boundary point.
    const gradePaths = gradeRuns(coords.map((c) => c.band)).map((run) => ({
      band: run.band,
      d: toPath(coords.slice(run.from, run.to + 1)),
    }));
    const bandsPresent = new Set<GradeBand>(coords.slice(1).map((c) => c.band));
    const baseY = (PAD_TOP + innerH).toFixed(1);
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${baseY} L${coords[0].x.toFixed(1)},${baseY} Z`;

    const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];
    const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      ratio: t,
      km: minDist + (maxDist - minDist) * t,
      x: PAD_LEFT + innerW * t,
    }));

    return {
      coords,
      linePath,
      gradePaths,
      bandsPresent,
      areaPath,
      yTicks,
      xTicks,
      yMin,
      yMax,
      yRange,
      innerH,
      minEle: Math.round(minEle),
      maxEle: Math.round(maxEle),
    };
  }, [clean, totalDistanceKm]);

  const setActive = useCallback(
    (idx: number | null) => {
      setLocalIndex(idx);
      onHoverIndex?.(idx);
    },
    [onHoverIndex]
  );

  const activeIdx = externalIndex !== undefined ? externalIndex : localIndex;
  const activeCoord =
    metrics && activeIdx !== null && activeIdx >= 0 && activeIdx < metrics.coords.length
      ? metrics.coords[activeIdx]
      : null;

  const handlePointer = (clientX: number): void => {
    if (!metrics || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const innerW = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
    const clamped = Math.max(PAD_LEFT, Math.min(PAD_LEFT + innerW, svgX));
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < metrics.coords.length; i++) {
      const d = Math.abs(metrics.coords[i].x - clamped);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    setActive(bestIdx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (!metrics) return;
    const max = metrics.coords.length - 1;
    const current = activeIdx ?? 0;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActive(Math.min(max, current + Math.max(1, Math.round(max / 40))));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActive(Math.max(0, current - Math.max(1, Math.round(max / 40))));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(max);
    } else if (e.key === 'Escape') {
      setActive(null);
    }
  };

  if (!metrics) return null;

  return (
    <figure className="border-t border-line bg-white px-4 py-3.5 dark:border-night-line dark:bg-night-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-narrow font-bold uppercase tracking-[0.1em] text-ink-2 dark:text-snow-2">
          Profil altimétrique · {metrics.minEle}–{metrics.maxEle} m
        </span>
        <span className="font-narrow tabular-nums text-ink-3 dark:text-snow-3" aria-live="polite">
          {activeCoord ? (
            <>
              <strong className="text-ink dark:text-snow">{formatNumber(activeCoord.dist, 1)}&nbsp;km</strong>
              {' · '}
              <span>{formatNumber(Math.round(activeCoord.ele), 0)} m</span>
              {' · '}
              <span className={activeCoord.gradePct >= 6 ? 'text-brand font-bold' : ''}>
                {activeCoord.gradePct >= 0 ? '+' : ''}
                {formatNumber(activeCoord.gradePct, 1)} %
              </span>
            </>
          ) : (
            'Survolez ou utilisez ← / → pour lire les pentes'
          )}
        </span>
      </div>

      <div
        role="region"
        aria-label="Profil altimétrique"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onBlur={() => setActive(null)}
        className="rounded-sm focus:outline-none focus:ring-2 focus:ring-bistre"
      >
        <svg
          ref={svgRef}
          id={chartId}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="h-36 w-full select-none overflow-visible text-ink-3 dark:text-snow-3"
          role="img"
          aria-label={`Profil altimétrique entre ${metrics.minEle} et ${metrics.maxEle} mètres`}
          onMouseMove={(e) => handlePointer(e.clientX)}
          onMouseLeave={() => setActive(null)}
          onTouchStart={(e) => e.touches[0] && handlePointer(e.touches[0].clientX)}
          onTouchMove={(e) => e.touches[0] && handlePointer(e.touches[0].clientX)}
        >
          {metrics.yTicks.map((ele) => {
            const y =
              PAD_TOP +
              metrics.innerH -
              ((ele - metrics.yMin) / metrics.yRange) * metrics.innerH;
            return (
              <g key={ele}>
                <line
                  x1={PAD_LEFT}
                  x2={SVG_WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.18}
                  strokeDasharray="3 3"
                />
                <text
                  x={PAD_LEFT - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="currentColor"
                  fontSize="10"
                  className="tabular-nums"
                >
                  {ele}m
                </text>
              </g>
            );
          })}

          {metrics.xTicks.map((t) => (
            <text
              key={t.ratio}
              x={t.x}
              y={SVG_HEIGHT - 8}
              textAnchor={t.ratio === 0 ? 'start' : t.ratio === 1 ? 'end' : 'middle'}
              fill="currentColor"
              fontSize="10"
              className="tabular-nums"
            >
              {Math.round(t.km)} km
            </text>
          ))}

          <path d={metrics.areaPath} className="fill-bistre" fillOpacity={0.14} />
          {metrics.gradePaths.map((run, i) => (
            <path
              key={i}
              d={run.d}
              fill="none"
              className={gradeStrokeClass(run.band)}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              data-grade={run.band}
            />
          ))}

          {activeCoord && (
            <g>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={PAD_TOP}
                y2={PAD_TOP + metrics.innerH}
                className="stroke-brand-vif"
                strokeWidth={1.25}
                strokeDasharray="2 2"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={4.5}
                className="fill-brand-vif stroke-paper dark:stroke-night-2"
                strokeWidth={1.75}
              />
            </g>
          )}
        </svg>
      </div>

      <figcaption className="mt-2">
        <SwatchLegend
          title="Pente sur 400 m"
          items={GRADE_BANDS.filter((b) => metrics.bandsPresent.has(b.id)).map((b) => ({
            id: b.id,
            label: b.label,
            hint: b.range,
            swatch: b.swatch,
          }))}
        />
      </figcaption>

      <table className="sr-only">
        <caption>Points clés du profil altimétrique</caption>
        <thead>
          <tr>
            <th>Étape</th>
            <th>Distance (km)</th>
            <th>Altitude (m)</th>
          </tr>
        </thead>
        <tbody>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
            const c = metrics.coords[Math.round(ratio * (metrics.coords.length - 1))];
            const label = ['Départ', '25 %', 'Mi-parcours', '75 %', 'Arrivée'][idx];
            return (
              <tr key={label}>
                <td>{label}</td>
                <td>{formatNumber(c.dist, 1)}</td>
                <td>{Math.round(c.ele)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}
