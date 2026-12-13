import React from 'react';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import type { YearReview } from '@/app/lib/year-review';
import { CLOCK_RADIUS, clockPoint, monthSpan, rideClock } from '@/app/lib/year-review-story';

/**
 * The season printed flat on the territory sheet: every course of the year as a stroke of route
 * red, so the roads ridden most come out darkest, and the season clock of the 3D sheet seen from
 * above (one tick per ride at its day of the year, as long as its peloton). It is the poster
 * painted before the 3D sheet loads, and the whole picture where there is no WebGL or the reader
 * asked for reduced motion.
 */
export function seasonPaths(review: YearReview): Array<{ id: string; d: string; rides: number }> {
  return Object.values(review.routes).map((route) => {
    let d = '';
    for (let i = 0; i < route.path.length; i += 2) {
      d += `${i === 0 ? 'M' : 'L'}${route.path[i]} ${route.path[i + 1]}`;
    }
    return { id: route.id, d, rides: route.rides };
  });
}

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
/** Coordinates rounded so the server and the browser print the same digits (no hydration mismatch). */
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

function SeasonClock({ review }: { review: YearReview }): React.ReactElement {
  const marks = rideClock(review);
  return (
    <g>
      <circle cx={50} cy={50} r={CLOCK_RADIUS} className="fill-none stroke-(--map-label)" strokeOpacity={0.6} strokeWidth={0.18} />
      {MONTHS.map((label, i) => {
        const [start, end] = monthSpan(i + 1, review.year);
        const a = clockPoint(start, CLOCK_RADIUS - 1.6);
        const b = clockPoint(start, CLOCK_RADIUS + 1.6);
        const t = clockPoint((start + end) / 2, CLOCK_RADIUS - 3.4);
        return (
          <g key={i}>
            <line x1={r3(a.x)} y1={r3(a.y)} x2={r3(b.x)} y2={r3(b.y)} className="stroke-(--map-label)" strokeOpacity={0.6} strokeWidth={0.18} />
            <text
              x={r3(t.x)}
              y={r3(t.y)}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={2.1}
              fontWeight={700}
              className={review.peakMonth === i + 1 ? 'fill-brand-vif font-narrow' : 'fill-(--map-label) font-narrow'}
            >
              {label}
            </text>
          </g>
        );
      })}
      <g className="stroke-brand-vif" strokeWidth={0.45} strokeLinecap="round">
        {marks.map((m, i) => {
          const outer = clockPoint(m.angle, CLOCK_RADIUS + 0.6 + m.height * 5);
          return <line key={i} x1={r3(m.x)} y1={r3(m.y)} x2={r3(outer.x)} y2={r3(outer.y)} />;
        })}
      </g>
    </g>
  );
}

export default function SeasonSheet({ review }: { review: YearReview }): React.ReactElement {
  const paths = seasonPaths(review);
  return (
    <div className="absolute inset-0 grid place-items-center [container-type:size]">
      <div className="relative aspect-square w-[min(100cqw,100cqh)]">
        <TerritoryMap
          sheetClassName="inset-0 size-full"
          labels={1}
          responsiveLabels={false}
          rivers={false}
          marker="point"
          className="bg-transparent"
          underlay={
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
              <g className="fill-none stroke-(--map-paper)" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
                {paths.map((p) => (
                  <path key={p.id} d={p.d} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              <g className="fill-none stroke-brand-vif" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round">
                {paths.map((p) => (
                  <path
                    key={p.id}
                    d={p.d}
                    vectorEffect="non-scaling-stroke"
                    // One ride reads faint, a course ridden five times or more reads full red.
                    strokeOpacity={Math.min(1, 0.35 + p.rides * 0.13)}
                  />
                ))}
              </g>
              <SeasonClock review={review} />
            </svg>
          }
        />
      </div>
    </div>
  );
}
