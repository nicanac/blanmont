'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import palettes from '@/motion/outfit-dress/palette.json';
import type { OutfitMotionState } from './OutfitMotion';
import {
  BB,
  FRONT_AXLE,
  GROUND_Y,
  HEAD_BOTTOM,
  HEAD_R,
  HEAD_TOP,
  REAR_AXLE,
  RIDE_END_MS,
  RIM_R,
  SADDLE,
  SEAT_TOP,
  TORSO,
  WHEEL_R,
  WIPE_OUT_MS,
  easeInOut,
  ridePose,
  type Limb,
  type Pt,
  type RidePose,
} from './ride-pose';

/**
 * The ride-off of the outfit guide: once the rider is dressed (the baked video settles on the
 * band's state), a plotter wipe turns the figure to a side view and the rider pushes off on the
 * bike, pedals four turns down the road and puts a foot down again. Drawn live in the same IGN
 * map-legend inks as the video (`motion/outfit-dress/palette.json`), in the outfit of the state
 * the video settled on, so it follows every band and comfort choice without a video per outfit.
 * Kinematics: `ride-pose.ts`. Finite (≈4.7 s), never loops; reduced motion never mounts it.
 */

type Palette = (typeof palettes)['day'];
type Ink = string;

const LOGO = palettes.logo;
/** Order of the dressing chain: the ring drift and colour continue the video's hold frame. */
const STATE_INDEX: Record<OutfitMotionState, number> = { base: 0, ete: 1, tempere: 2, frais: 3, froid: 4, hiver: 5 };

/* ── Outfit of each state, seen from the side (the garments of render-frames.mjs) ─────────── */

interface SideKit {
  /** Top garment: torso and sleeves. */
  top: 'jersey' | 'shell' | 'club';
  sleeve: 'short' | 'wrist';
  armWarmers: boolean;
  gilet: boolean;
  hands: 'mitts' | 'thin' | 'winter';
  bib: boolean;
  legs: 'bare' | 'warmers' | 'tights' | 'thermal';
  feet: 'shoe' | 'toe' | 'over';
  neck: boolean;
  head: 'none' | 'band' | 'cap';
}

const KITS: Record<OutfitMotionState, SideKit> = {
  base: { top: 'jersey', sleeve: 'short', armWarmers: false, gilet: false, hands: 'mitts', bib: true, legs: 'bare', feet: 'shoe', neck: false, head: 'none' },
  ete: { top: 'jersey', sleeve: 'short', armWarmers: false, gilet: false, hands: 'mitts', bib: true, legs: 'bare', feet: 'shoe', neck: false, head: 'none' },
  tempere: { top: 'jersey', sleeve: 'short', armWarmers: true, gilet: false, hands: 'mitts', bib: true, legs: 'bare', feet: 'shoe', neck: false, head: 'none' },
  frais: { top: 'jersey', sleeve: 'wrist', armWarmers: false, gilet: true, hands: 'thin', bib: true, legs: 'warmers', feet: 'toe', neck: false, head: 'none' },
  froid: { top: 'shell', sleeve: 'wrist', armWarmers: false, gilet: false, hands: 'thin', bib: false, legs: 'tights', feet: 'over', neck: true, head: 'band' },
  hiver: { top: 'club', sleeve: 'wrist', armWarmers: false, gilet: false, hands: 'winter', bib: false, legs: 'thermal', feet: 'over', neck: false, head: 'cap' },
};

/* ── Small helpers ──────────────────────────────────────────────────────────────────────────── */

const f2 = (v: number): string => v.toFixed(2);
const at = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const add = (a: Pt, x: number, y: number): Pt => ({ x: a.x + x, y: a.y + y });

function Line({ a, b, ink, w, cap = 'round', opacity }: { a: Pt; b: Pt; ink: Ink; w: number; cap?: 'round' | 'butt'; opacity?: number }): React.ReactElement {
  return <line x1={f2(a.x)} y1={f2(a.y)} x2={f2(b.x)} y2={f2(b.y)} stroke={ink} strokeWidth={w} strokeLinecap={cap} strokeOpacity={opacity} />;
}

/** The club heart-line mark, `size` units wide, centred on (0, 0), `rotate` degrees. */
function Logo({ c, size, rotate = 0, ink }: { c: Pt; size: number; rotate?: number; ink: Ink }): React.ReactElement {
  return (
    <g transform={`translate(${f2(c.x)} ${f2(c.y)}) rotate(${rotate}) scale(${(size / 24).toFixed(4)}) translate(-12 -12)`} fill="none" stroke={ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={LOGO.heart} />
      <path d={LOGO.pulse} />
    </g>
  );
}

/** Ring colour of the video at the state's hold frame (render-frames.mjs `ringColour`). */
function ringColour(p: Palette, s: number): string {
  const mix = (a: number[], b: number[], t: number): number[] => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const t = Math.min(1, Math.max(0, (s - 3) / 2));
  const c = s <= 1 ? mix(p.mid, p.warm, s) : s <= 3 ? mix(p.warm, p.mid, (s - 1) / 2) : mix(p.mid, p.cold, t);
  return `rgb(${c.join(',')})`;
}

/* ── Rider ──────────────────────────────────────────────────────────────────────────────────── */

const THIGH_W = 9;
const SHIN_W = 6.6;
const UPPER_W = 6;
const FORE_W = 5;
/** Outline added around every limb: the 0.8 hairline of the video on each side. */
const RIM = 1.6;

/** Torso in body coordinates: x along the back from the hip (0) to the shoulder (TORSO), +y chest side. */
const TORSO_PATH = `M-3 -6.6 C12 -9.2 32 -8.6 ${TORSO + 1} -5.6 Q${TORSO + 5} 0 ${TORSO + 0.6} 6.2 C${TORSO - 8} 10 18 10.8 6 8.6 L-3 6.8 Z`;

function heel(ankle: Pt): Pt {
  return add(ankle, -2.6, 2.8);
}
function toe(ankle: Pt): Pt {
  return add(ankle, 10.8, 3.6);
}

function Leg({ limb, p, kit, hatch, cross, dim }: { limb: Limb; p: Palette; kit: SideKit; hatch: string; cross: string; dim: boolean }): React.ReactElement {
  const { root: hip, joint: knee, end: ankle } = limb;
  const legFill =
    kit.legs === 'tights' ? p.tights : kit.legs === 'thermal' ? `url(#${cross})` : kit.legs === 'warmers' ? `url(#${hatch})` : null;
  const shorts = at(hip, knee, 0.62);
  const sock = at(knee, ankle, 0.86);
  const h = heel(ankle);
  const tp = toe(ankle);
  const shoeFill = kit.feet === 'over' ? p.overshoe : p.paper;
  return (
    <g opacity={dim ? 0.82 : 1}>
      {/* Outline pass: one silhouette for thigh, shin and shoe. */}
      <Line a={hip} b={knee} ink={p.ink} w={THIGH_W + RIM} />
      <Line a={knee} b={ankle} ink={p.ink} w={SHIN_W + RIM} />
      <Line a={h} b={tp} ink={p.ink} w={4.6 + RIM} />
      {/* Skin, then the garments over it. */}
      <Line a={hip} b={knee} ink={p.skin} w={THIGH_W} />
      <Line a={knee} b={ankle} ink={p.skin} w={SHIN_W} />
      {legFill && kit.legs !== 'warmers' && (
        <>
          <Line a={hip} b={knee} ink={legFill} w={THIGH_W} />
          <Line a={knee} b={ankle} ink={legFill} w={SHIN_W} />
        </>
      )}
      {legFill && kit.legs === 'warmers' && (
        <>
          <Line a={at(hip, knee, 0.5)} b={knee} ink={legFill} w={THIGH_W} />
          <Line a={knee} b={sock} ink={legFill} w={SHIN_W} />
        </>
      )}
      {kit.bib && (
        <>
          <Line a={hip} b={shorts} ink={p.bib} w={THIGH_W} cap="butt" />
          <Line a={hip} b={at(hip, knee, 0.2)} ink={p.bib} w={THIGH_W} />
        </>
      )}
      {kit.feet !== 'over' && <Line a={sock} b={ankle} ink={p.paper} w={SHIN_W - 0.4} />}
      {/* Shoe (overshoe in the cold), toe cover on the front half. */}
      <Line a={h} b={tp} ink={shoeFill} w={4.6} />
      {kit.feet === 'over' && (
        <>
          <Line a={at(knee, ankle, 0.8)} b={ankle} ink={p.overshoe} w={SHIN_W + 0.4} />
          <Line a={add(h, 0, 2)} b={add(tp, 0, 1.6)} ink={p.bistre} w={0.6} />
        </>
      )}
      {kit.feet === 'toe' && <Line a={at(h, tp, 0.55)} b={tp} ink={p.ink2} w={4.6} />}
    </g>
  );
}

function Arm({ limb, p, kit, hatch, dim }: { limb: Limb; p: Palette; kit: SideKit; hatch: string; dim: boolean }): React.ReactElement {
  const { root: shoulder, joint: elbow, end: hand } = limb;
  const top = kit.top === 'jersey' ? p.jersey : kit.top === 'shell' ? p.shell : p.kitRed;
  const wrist = at(elbow, hand, 0.84);
  return (
    <g opacity={dim ? 0.82 : 1}>
      <Line a={shoulder} b={elbow} ink={p.ink} w={UPPER_W + RIM} />
      <Line a={elbow} b={hand} ink={p.ink} w={FORE_W + RIM} />
      <Line a={shoulder} b={elbow} ink={p.skin} w={UPPER_W} />
      <Line a={elbow} b={hand} ink={p.skin} w={FORE_W} />
      {kit.armWarmers && (
        <>
          <Line a={at(shoulder, elbow, 0.4)} b={elbow} ink={`url(#${hatch})`} w={UPPER_W} />
          <Line a={elbow} b={wrist} ink={`url(#${hatch})`} w={FORE_W} />
        </>
      )}
      {kit.sleeve === 'short' ? (
        <Line a={shoulder} b={at(shoulder, elbow, 0.6)} ink={top} w={UPPER_W + 0.4} cap="butt" />
      ) : (
        <>
          <Line a={shoulder} b={elbow} ink={top} w={UPPER_W + 0.4} />
          <Line a={elbow} b={wrist} ink={top} w={FORE_W + 0.4} cap="butt" />
          {/* Club jacket: ink cuff. */}
          {kit.top === 'club' && <Line a={at(elbow, hand, 0.7)} b={wrist} ink={p.kitBlack} w={FORE_W + 0.4} cap="butt" />}
        </>
      )}
      <Hand c={hand} p={p} kit={kit} />
    </g>
  );
}

function Hand({ c, p, kit }: { c: Pt; p: Palette; kit: SideKit }): React.ReactElement {
  const r = kit.hands === 'winter' ? 4.1 : 3.5;
  const fill = kit.hands === 'winter' ? p.winter : p.ink2;
  return (
    <>
      <circle cx={f2(c.x)} cy={f2(c.y)} r={r} fill={kit.hands === 'mitts' ? p.skin : fill} stroke={p.ink} strokeWidth={0.8} />
      {kit.hands === 'mitts' && <path d={`M${f2(c.x - r)} ${f2(c.y)} A${r} ${r} 0 0 1 ${f2(c.x + r)} ${f2(c.y)} Z`} fill={p.ink2} stroke={p.ink} strokeWidth={0.6} />}
      {kit.hands === 'winter' && <circle cx={f2(c.x - 2.4)} cy={f2(c.y - 1.4)} r={1.6} fill="none" stroke={p.bistre} strokeWidth={1.2} />}
    </>
  );
}

function Torso({ pose, p, kit, shell, ids }: { pose: RidePose; p: Palette; kit: SideKit; shell: boolean; ids: Ids }): React.ReactElement {
  const { hip, back } = pose;
  const n = { x: -back.y, y: back.x }; // chest side
  const matrix = `matrix(${f2(back.x)} ${f2(back.y)} ${f2(n.x)} ${f2(n.y)} ${f2(hip.x)} ${f2(hip.y)})`;
  const top = kit.top === 'jersey' ? p.jersey : kit.top === 'shell' ? p.shell : p.kitRed;
  // Logo upright on the chest: the body's "up" is +x in these coordinates.
  return (
    <g transform={matrix}>
      <path d={TORSO_PATH} fill={top} stroke={p.ink} strokeWidth={0.8} strokeLinejoin="round" />
      <g clipPath={`url(#${ids.torso})`}>
        {kit.top === 'jersey' && <rect x={-4} y={2.6} width={TORSO + 8} height={10} fill={p.jerseyShade} />}
        {kit.top === 'jersey' && <Line a={{ x: TORSO - 1, y: 6 }} b={{ x: 14, y: 9.4 }} ink={p.paper} w={0.8} cap="butt" />}
        {kit.top === 'shell' && <Line a={{ x: 4, y: -1 }} b={{ x: TORSO - 2, y: -1.4 }} ink={p.ink} w={0.45} opacity={0.6} />}
        {kit.top === 'club' && (
          <>
            {/* Club winter jacket: ink yoke, side panel and hem, white chest band, logo. */}
            <rect x={TORSO - 7} y={-12} width={14} height={24} fill={p.kitBlack} />
            <rect x={-4} y={-12} width={8} height={24} fill={p.kitBlack} />
            <rect x={6} y={-12} width={TORSO - 14} height={4.6} fill={p.kitBlack} />
            <rect x={TORSO - 25} y={-12} width={3.4} height={24} fill={p.kitWhite} />
          </>
        )}
        {kit.gilet && (
          <>
            <path d={TORSO_PATH} fill={p.gilet} fillOpacity={0.9} />
            <rect x={17} y={-12} width={1.8} height={24} fill={p.paper} fillOpacity={0.85} />
          </>
        )}
      </g>
      {kit.top === 'club' && <Logo c={{ x: TORSO - 10.6, y: 3.6 }} size={6.6} rotate={90} ink={p.kitWhite} />}
      <path d={TORSO_PATH} fill="none" stroke={p.ink} strokeWidth={0.8} strokeLinejoin="round" />
      {shell && (
        <path d={TORSO_PATH} fill="none" stroke={p.hydro} strokeWidth={1.3} strokeDasharray="3 2.4" strokeLinejoin="round" transform={`translate(${TORSO / 2} 0) scale(1.1) translate(${-TORSO / 2} 0)`} />
      )}
    </g>
  );
}

function Head({ pose, p, kit, ids }: { pose: RidePose; p: Palette; kit: SideKit; ids: Ids }): React.ReactElement {
  const c = pose.head;
  const neckFrom = at(pose.shoulder, c, 0.15);
  const neckTo = at(pose.shoulder, c, 0.7);
  const helmet = `M${f2(c.x - 9.2)} ${f2(c.y + 1.2)} C${f2(c.x - 9.8)} ${f2(c.y - 7)} ${f2(c.x - 3)} ${f2(c.y - 10.6)} ${f2(c.x + 2)} ${f2(c.y - 10.2)} C${f2(c.x + 7.4)} ${f2(c.y - 9.6)} ${f2(c.x + 9.8)} ${f2(c.y - 5.6)} ${f2(c.x + 9.4)} ${f2(c.y - 1)} L${f2(c.x + 6)} ${f2(c.y - 1.8)} Z`;
  return (
    <>
      <Line a={neckFrom} b={neckTo} ink={p.ink} w={5.4 + RIM} />
      <Line a={neckFrom} b={neckTo} ink={kit.neck ? p.bistre : p.skin} w={5.4} />
      <circle cx={f2(c.x)} cy={f2(c.y)} r={HEAD_R} fill={p.skin} stroke={p.ink} strokeWidth={0.8} />
      {kit.head !== 'none' && (
        <g clipPath={`url(#${ids.head})`}>
          {kit.head === 'band' ? (
            <rect x={f2(c.x - 9)} y={f2(c.y - 2.4)} width={12} height={4.6} fill={p.bistre} stroke={p.ink} strokeWidth={0.6} />
          ) : (
            <path d={`M${f2(c.x - 9)} ${f2(c.y - 3)} L${f2(c.x + 3.4)} ${f2(c.y - 3)} L${f2(c.x + 2.4)} ${f2(c.y + 5)} L${f2(c.x - 9)} ${f2(c.y + 7.4)} Z`} fill={p.ink2} stroke={p.ink} strokeWidth={0.6} />
          )}
        </g>
      )}
      {/* Strap, glasses, helmet with three vents. */}
      <Line a={add(c, 1.6, -1.6)} b={add(c, 3.4, 7)} ink={p.ink} w={0.6} />
      <path d={`M${f2(c.x + 4.6)} ${f2(c.y + 0.4)} L${f2(c.x + 9.2)} ${f2(c.y + 0.2)} L${f2(c.x + 8.6)} ${f2(c.y + 2.6)} L${f2(c.x + 5.2)} ${f2(c.y + 2.6)} Z`} fill={p.ink} />
      <path d={helmet} fill={p.helmet} stroke={p.ink} strokeWidth={0.8} strokeLinejoin="round" />
      {[-4.6, -0.6, 3.4].map((dx) => (
        <Line key={dx} a={add(c, dx - 0.6, -8.6)} b={add(c, dx + 1.6, -4.6)} ink={p.ground} w={1} />
      ))}
    </>
  );
}

/* ── Bike ───────────────────────────────────────────────────────────────────────────────────── */

function Wheel({ c, angle, speed, p }: { c: Pt; angle: number; speed: number; p: Palette }): React.ReactElement {
  const spokes = [];
  for (let i = 0; i < 16; i += 1) {
    const a = angle + (i * Math.PI) / 8;
    spokes.push(
      <Line key={i} a={add(c, 2.2 * Math.cos(a), 2.2 * Math.sin(a))} b={add(c, RIM_R * Math.cos(a), RIM_R * Math.sin(a))} ink={p.ink} w={0.3} opacity={0.6 - 0.4 * speed} />
    );
  }
  return (
    <g>
      <circle cx={c.x} cy={c.y} r={RIM_R} fill={p.ink} fillOpacity={0.05 * speed} stroke={p.ink3} strokeWidth={0.7} />
      {spokes}
      {/* Valve: the one mark that shows the wheel turning when the spokes blur. */}
      <circle cx={f2(c.x + (RIM_R - 1.4) * Math.cos(angle))} cy={f2(c.y + (RIM_R - 1.4) * Math.sin(angle))} r={0.9} fill={p.ink} />
      <circle cx={c.x} cy={c.y} r={WHEEL_R - 1.4} fill="none" stroke={p.ink} strokeWidth={2.8} />
      <circle cx={c.x} cy={c.y} r={2} fill={p.paper} stroke={p.ink} strokeWidth={0.7} />
    </g>
  );
}

const SEAT_STAY_TOP: Pt = { x: 56.6, y: 127.5 };
const FORK = `M${HEAD_BOTTOM.x} ${HEAD_BOTTOM.y} Q${HEAD_BOTTOM.x + 2.6} 160 ${FRONT_AXLE.x} ${FRONT_AXLE.y}`;
const TUBES: [Pt, Pt, number][] = [
  [BB, SEAT_TOP, 2.6],
  [SEAT_TOP, HEAD_TOP, 2.4],
  [BB, HEAD_BOTTOM, 2.8],
  [HEAD_TOP, HEAD_BOTTOM, 3.2],
  [BB, REAR_AXLE, 2],
  [SEAT_STAY_TOP, REAR_AXLE, 1.8],
];

function Frame({ p }: { p: Palette }): React.ReactElement {
  return (
    <g>
      {TUBES.map(([a, b, w], i) => (
        <Line key={`o${i}`} a={a} b={b} ink={p.ink} w={w + RIM} />
      ))}
      <path d={FORK} fill="none" stroke={p.ink} strokeWidth={2.2 + RIM} strokeLinecap="round" />
      {TUBES.map(([a, b, w], i) => (
        <Line key={`f${i}`} a={a} b={b} ink={p.bike} w={w} />
      ))}
      <path d={FORK} fill="none" stroke={p.bike} strokeWidth={2.2} strokeLinecap="round" />
      {/* Club heart on the down tube. */}
      <Logo c={at(BB, HEAD_BOTTOM, 0.56)} size={5.6} ink={p.kitRed} />
      {/* Seat post, saddle, stem and drop bar. */}
      <Line a={SEAT_TOP} b={SADDLE} ink={p.ink2} w={1.6} />
      <path d="M46.4 114.9 Q53 113 61.2 115.2 L60.2 116.9 Q53 116.1 46.9 116.7 Z" fill={p.ink} />
      <path d={`M${HEAD_TOP.x} ${HEAD_TOP.y} L105.6 117.4 L112.6 116.8`} fill="none" stroke={p.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M112.6 116.8 Q118.6 116.4 118.1 121.6 Q117.6 127 113 128.6" fill="none" stroke={p.ink} strokeWidth={1.7} strokeLinecap="round" />
    </g>
  );
}

function Drivetrain({ pose, p }: { pose: RidePose; p: Palette }): React.ReactElement {
  return (
    <g>
      <Line a={add(BB, 0, -8)} b={add(REAR_AXLE, 0, -3.2)} ink={p.ink3} w={0.7} />
      <Line a={add(BB, 0, 8)} b={add(REAR_AXLE, 0, 3.2)} ink={p.ink3} w={0.7} />
      <circle cx={REAR_AXLE.x} cy={REAR_AXLE.y} r={3.2} fill="none" stroke={p.ink} strokeWidth={0.7} />
      <circle cx={BB.x} cy={BB.y} r={8} fill={p.ground} fillOpacity={0.4} stroke={p.ink} strokeWidth={0.9} />
      <circle cx={BB.x} cy={BB.y} r={6} fill="none" stroke={p.ink} strokeWidth={0.4} strokeDasharray="1.2 1" transform={`rotate(${f2((pose.crank * 180) / Math.PI)} ${BB.x} ${BB.y})`} />
    </g>
  );
}

function Crank({ pedal, p }: { pedal: Pt; p: Palette }): React.ReactElement {
  return (
    <>
      <Line a={BB} b={pedal} ink={p.ink} w={2.2} />
      <Line a={add(pedal, -2.8, 0)} b={add(pedal, 2.8, 0)} ink={p.ink} w={1.6} />
    </>
  );
}

/* ── Scene ──────────────────────────────────────────────────────────────────────────────────── */

interface Ids {
  torso: string;
  head: string;
  hatch: string;
  cross: string;
  shadow: string;
  fade: string;
  fadeGrad: string;
  road: string;
  roadGrad: string;
  wipe: string;
}

export function RideScene({ pose, reveal, state, theme, shell, idPrefix = 'ride', rings: withRings = true }: { pose: RidePose; reveal: number; state: OutfitMotionState; theme: 'day' | 'night'; shell: boolean; idPrefix?: string; /** Isotherm rings behind the rider (the outfit guide's ground); off for other scenes. */ rings?: boolean }): React.ReactElement {
  const p = palettes[theme];
  const kit = KITS[state];
  const ids: Ids = {
    torso: `${idPrefix}-torso`,
    head: `${idPrefix}-head`,
    hatch: `${idPrefix}-hatch`,
    cross: `${idPrefix}-cross`,
    shadow: `${idPrefix}-shadow`,
    fade: `${idPrefix}-fade`,
    fadeGrad: `${idPrefix}-fadegrad`,
    road: `${idPrefix}-road`,
    roadGrad: `${idPrefix}-roadgrad`,
    wipe: `${idPrefix}-wipe`,
  };
  const s = STATE_INDEX[state];
  // Rings continue the video's hold frame (drift s·6) and drift on while the bike rolls.
  const drift = s * 6 + pose.travel * 0.05;
  const rings = [];
  for (let i = 0; i < 12; i += 1) {
    const r = 14 + ((i * 6 + drift) % 72);
    const index = (i + Math.floor((i * 6 + drift) / 72)) % 4 === 0;
    rings.push(<ellipse key={i} cx={75} cy={112} rx={f2(r * 1.05)} ry={f2(r * 1.32)} fill="none" stroke={ringColour(p, s)} strokeWidth={index ? 0.8 : 0.45} />);
  }
  const edge = 150 * (1 - reveal);
  const surge = 3 * pose.speed;

  return (
    <svg viewBox="0 0 150 225" className="absolute inset-0 size-full" aria-hidden="true" focusable="false" shapeRendering="geometricPrecision">
      <defs>
        <clipPath id={ids.wipe}>
          <rect x={f2(edge)} y={0} width={f2(150 - edge)} height={225} />
        </clipPath>
        <radialGradient id={ids.fadeGrad} cx="50%" cy="50%" r="50%">
          <stop offset="35%" stopColor="#fff" stopOpacity={1} />
          <stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </radialGradient>
        <mask id={ids.fade}>
          <rect width={150} height={225} fill={`url(#${ids.fadeGrad})`} />
        </mask>
        <linearGradient id={ids.roadGrad} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0} />
          <stop offset="0.2" stopColor="#fff" stopOpacity={1} />
          <stop offset="0.8" stopColor="#fff" stopOpacity={1} />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <mask id={ids.road}>
          <rect width={150} height={225} fill={`url(#${ids.roadGrad})`} />
        </mask>
        <pattern id={ids.hatch} width={2.6} height={2.6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={2.6} height={2.6} fill={p.paper} />
          <rect width={2.6} height={2.6} fill={p.bistreTint} />
          <line x1={0} y1={0} x2={0} y2={2.6} stroke={p.bistre} strokeWidth={0.9} />
        </pattern>
        <pattern id={ids.cross} width={2.4} height={2.4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={2.4} height={2.4} fill={p.tights} />
          <line x1={0} y1={0} x2={0} y2={2.4} stroke={p.hatchOnDark} strokeWidth={0.5} />
          <line x1={0} y1={0} x2={2.4} y2={0} stroke={p.hatchOnDark} strokeWidth={0.5} />
        </pattern>
        <pattern id={ids.shadow} width={1.8} height={1.8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={1.8} stroke={p.bistre} strokeWidth={0.45} />
        </pattern>
        <clipPath id={ids.torso}>
          <path d={TORSO_PATH} />
        </clipPath>
        <clipPath id={ids.head}>
          <circle cx={f2(pose.head.x)} cy={f2(pose.head.y)} r={HEAD_R} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${ids.wipe})`}>
        <rect width={150} height={225} fill={p.ground} />
        {withRings && (
          <g mask={`url(#${ids.fade})`} opacity={p.ringAlpha}>
            {rings}
          </g>
        )}

        {/* Road: the ground line of the video, a dashed centre line running under the wheels. */}
        <g mask={`url(#${ids.road})`}>
          <line x1={0} y1={GROUND_Y} x2={150} y2={GROUND_Y} stroke={p.ink} strokeWidth={0.5} strokeOpacity={0.5} />
          <line x1={-20} y1={GROUND_Y + 5} x2={170} y2={GROUND_Y + 5} stroke={p.ink3} strokeWidth={0.6} strokeDasharray="7 7" strokeDashoffset={f2(pose.travel % 14)} />
        </g>
        <ellipse cx={75 + surge} cy={GROUND_Y} rx={54} ry={2.8} fill={`url(#${ids.shadow})`} />

        {/* Speed hairlines trailing the rider at cadence. */}
        {pose.speed > 0.05 &&
          [96, 110, 136].map((y, i) => {
            const x = 30 - ((pose.travel * 0.9 + i * 17) % 34);
            return <Line key={y} a={{ x, y }} b={{ x: x + 16 * pose.speed, y }} ink={p.ink3} w={0.5} opacity={0.7 * pose.speed} />;
          })}

        <g transform={`translate(${f2(surge)} 0)`}>
          <Wheel c={REAR_AXLE} angle={pose.wheel} speed={pose.speed} p={p} />
          <Wheel c={FRONT_AXLE} angle={pose.wheel} speed={pose.speed} p={p} />
          <Arm limb={pose.farArm} p={p} kit={kit} hatch={ids.hatch} dim />
          <Crank pedal={pose.farPedal} p={p} />
          <Leg limb={pose.far} p={p} kit={kit} hatch={ids.hatch} cross={ids.cross} dim />
          <Drivetrain pose={pose} p={p} />
          <Frame p={p} />
          <Crank pedal={pose.nearPedal} p={p} />
          <Leg limb={pose.near} p={p} kit={kit} hatch={ids.hatch} cross={ids.cross} dim={false} />
          <Torso pose={pose} p={p} kit={kit} shell={shell} ids={ids} />
          <Arm limb={pose.nearArm} p={p} kit={kit} hatch={ids.hatch} dim={false} />
          <Head pose={pose} p={p} kit={kit} ids={ids} />
          {/* Rear light at the seat post: Route Red, on while riding. */}
          <circle cx={f2(SEAT_TOP.x - 2.6)} cy={f2(SEAT_TOP.y + 4)} r={1.1} fill={p.kitRed} fillOpacity={0.4 + 0.6 * pose.speed} />
        </g>
      </g>
      {reveal > 0 && reveal < 1 && <line x1={f2(edge)} y1={0} x2={f2(edge)} y2={225} stroke={p.ink} strokeWidth={0.9} />}
    </svg>
  );
}

/* ── Player ─────────────────────────────────────────────────────────────────────────────────── */

interface OutfitRideProps {
  state: OutfitMotionState;
  theme: 'day' | 'night';
  shell: boolean;
  /** The outfit changed: wipe back to the front view, then call `onLeft`. */
  leaving: boolean;
  onLeft: () => void;
}

export function OutfitRide({ state, theme, shell, leaving, onLeft }: OutfitRideProps): React.ReactElement {
  const prefix = `ride${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [ms, setMs] = useState(0);
  const [out, setOut] = useState(0);
  const onLeftRef = useRef(onLeft);
  useEffect(() => {
    onLeftRef.current = onLeft;
  }, [onLeft]);

  // The ride: plays once, holds its last frame (stopped, near foot down).
  useEffect(() => {
    if (leaving) return;
    let raf = 0;
    let start = 0;
    const tick = (now: number): void => {
      if (!start) start = now - 1;
      const t = Math.min(now - start, RIDE_END_MS);
      setMs(t);
      if (t < RIDE_END_MS) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [leaving]);

  // Leaving: the pose freezes, the wipe runs back to the right.
  useEffect(() => {
    if (!leaving) return;
    let raf = 0;
    let start = 0;
    const tick = (now: number): void => {
      if (!start) start = now - 1;
      const k = Math.min((now - start) / WIPE_OUT_MS, 1);
      setOut(k);
      if (k < 1) raf = requestAnimationFrame(tick);
      else onLeftRef.current();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [leaving]);

  const pose = ridePose(ms);
  const reveal = leaving ? pose.reveal * (1 - easeInOut(out)) : pose.reveal;
  return <RideScene pose={pose} reveal={reveal} state={state} theme={theme} shell={shell} idPrefix={prefix} />;
}
