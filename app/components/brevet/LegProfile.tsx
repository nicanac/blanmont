import React from 'react';
import { pathOf, type Route } from '@/app/lib/brevet/course';

const W = 320;
const H = 26;

/** Progress of a mission, drawn as the real climb of its leg: the road ridden is inked, a tick per step. */
export function LegProfile({ route, control, steps, reached }: { route: Route; control: number; steps: number; reached: number }): React.ReactElement {
  const [from, to] = [route.controls[control - 1].km, route.controls[control].km];
  const line = route.profileLine(from, to, W, H, 64, 4);
  const at = Math.round((Math.min(reached, steps) / steps) * (line.length - 1));
  const [x, y] = line[at];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-6 w-full overflow-visible" aria-hidden="true">
      <path d={`${pathOf(line)}L${W} ${H}L0 ${H}Z`} className="fill-white/10" />
      <path d={pathOf(line)} className="fill-none stroke-white/40" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <path d={pathOf(line.slice(0, at + 1))} className="fill-none stroke-brand-soft" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
      {Array.from({ length: steps + 1 }, (_, i) => {
        const tick = (W * i) / steps;
        return <path key={i} d={`M${tick} ${H - 4}V${H}`} className="stroke-white/50" strokeWidth={1} vectorEffect="non-scaling-stroke" />;
      })}
      {/* A dot with a non-scaling round stroke stays round however wide the panel is. */}
      <path d={`M${x} ${y}h0.01`} className="stroke-white" strokeWidth={9} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d={`M${x} ${y}h0.01`} className="stroke-brand-vif" strokeWidth={5.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
