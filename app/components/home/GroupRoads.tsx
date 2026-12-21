'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { PACE_GROUPS, type PaceGroupCode } from '@/app/constants/cycling';
import GroupName from '@/app/components/shared/GroupName';

function Road({ group }: { group: PaceGroupCode }): React.ReactElement {
  return (
    <svg
      viewBox="0 0 1000 24"
      preserveAspectRatio="none"
      className="block h-6 w-full overflow-visible"
      aria-hidden="true"
      focusable="false"
    >
      {group === 'A' && (
        <>
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="16"
            className="stroke-brand-strong"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="11"
            className="stroke-brand-vif"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
      {group === 'B' && (
        <>
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="13"
            className="stroke-ambre-ink"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="8.5"
            className="stroke-ambre"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
      {group === 'BC' && (
        <>
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="11"
            className="stroke-ambre-ink"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="7"
            className="stroke-white dark:stroke-night-2"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
      {group === 'C' && (
        <>
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="11"
            className="stroke-ink dark:stroke-snow-2"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="7"
            className="stroke-white dark:stroke-night-2"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
      {group === 'VTT' && (
        <>
          <rect x="0" y="0" width="1000" height="24" className="fill-bois dark:fill-vert/20" />
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="2.5"
            strokeDasharray="14 9"
            className="stroke-ink dark:stroke-snow"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
      {group === 'Gravel' && (
        <>
          <rect x="0" y="0" width="1000" height="24" className="fill-bistre/15 dark:fill-bistre/20" />
          <line
            x1="0"
            y1="12"
            x2="1000"
            y2="12"
            strokeWidth="2.5"
            strokeDasharray="8 6"
            className="stroke-bistre-ink dark:stroke-bistre"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  );
}

/**
 * The legend printed at page scale: each weekend group is a road class,
 * plotted across the sheet as the reader scrolls past it.
 */
export default function GroupRoads(): React.ReactElement {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const scope = root.current;
    if (!scope || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const roads = Array.from(scope.querySelectorAll<HTMLElement>('[data-road]')).filter(
      (road) => road.getBoundingClientRect().top >= window.innerHeight * 0.9
    );
    if (roads.length === 0) return;

    const indexByRoad = new Map(roads.map((road, index) => [road, index]));
    const animations: Animation[] = [];
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const road = entry.target as HTMLElement;
          observer.unobserve(road);
          if (typeof road.animate !== 'function') return;
          const index = indexByRoad.get(road) ?? 0;
          animations.push(
            road.animate(
              [
                { clipPath: 'inset(0 100% 0 0)' },
                { clipPath: 'inset(0 0% 0 0)' },
              ],
              {
                duration: 1100,
                delay: index * 40,
                easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)',
                fill: 'backwards',
              }
            )
          );
        });
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.01 }
    );

    roads.forEach((road) => observer.observe(road));
    return () => {
      observer.disconnect();
      animations.forEach((a) => a.cancel());
    };
  }, []);

  return (
    <section
      ref={root}
      aria-labelledby="groupes-title"
      className="border-b border-line bg-paper py-12 sm:pt-28 sm:pb-16 dark:border-night-line dark:bg-night"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <h2
            id="groupes-title"
            className="reveal text-balance font-wide text-[clamp(2rem,4.4vw,3.75rem)] font-extrabold uppercase leading-[0.94] text-ink lg:col-span-12 dark:text-snow"
          >
            Quatre groupes route, un gravel, un VTT, une seule place de départ
          </h2>
          <p className="reveal max-w-[46ch] text-base leading-relaxed text-ink-2 lg:col-span-12 dark:text-snow-2">
            « On part ensemble, on rentre ensemble. » Chaque groupe roule à son allure, encadré par
            des capitaines de route qui veillent à la sécurité et à la cohésion du peloton.
          </p>
        </div>

        {/* Label column sized to the widest (admin-renamable) group name, shared by every row via subgrid. */}
        <ol className="mt-8 grid sm:mt-12 grid-cols-[minmax(6rem,max-content)_minmax(0,1fr)] gap-x-4 border-t border-ink sm:gap-x-6 lg:grid-cols-[max-content_minmax(0,1fr)_17rem_minmax(0,22rem)] lg:gap-x-10 dark:border-snow-3">
          {PACE_GROUPS.map((g) => (
            <li
              key={g.id}
              className="col-span-full grid grid-cols-subgrid items-center gap-y-3 border-b border-line py-7 dark:border-night-line"
            >
              <span className="min-w-0 font-wide text-[1.875rem] font-extrabold leading-none text-ink sm:text-[3.4rem] dark:text-snow">
                <GroupName code={g.id} />
              </span>
              <div data-road className="min-w-0">
                <Road group={g.id} />
                <p className="mt-2 font-narrow text-xs font-semibold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                  {g.roadClass}
                </p>
              </div>
              <p className="col-span-2 font-narrow text-2xl font-extrabold tabular-nums text-ink sm:text-3xl lg:col-span-1 dark:text-snow">
                {g.speed}
              </p>
              <p className="col-span-2 max-w-[44ch] text-sm leading-relaxed text-ink-2 lg:col-span-1 dark:text-snow-2">
                {g.description}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-ink-3 dark:text-snow-3">
            Samedi : route et gravel. Dimanche : route, gravel et VTT. Vélos électriques bienvenus en{' '}
            <GroupName code="C" />.
          </p>
          <Link
            href="/le-club"
            className="group inline-flex min-h-[44px] items-center gap-2 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink underline decoration-ink/30 underline-offset-[0.3em] transition-colors hover:decoration-brand dark:text-snow dark:decoration-snow/30"
          >
            Présentation des groupes
            <ArrowRightIcon
              className="size-4 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
