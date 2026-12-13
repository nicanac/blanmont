import React from 'react';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import type { YearReview } from '@/app/lib/year-review';

/**
 * The season printed flat on the territory sheet: every ride of the year as a stroke of route
 * red, so the roads ridden most come out darkest. It is the poster painted before the 3D sheet
 * loads, and the whole picture where there is no WebGL or the reader asked for reduced motion.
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
            </svg>
          }
        />
      </div>
    </div>
  );
}
