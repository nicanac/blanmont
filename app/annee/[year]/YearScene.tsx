'use client';

/**
 * The 3D sheet of /annee/[year]: the season as a transit map, in the Lemo Opuscar transit-map
 * style (reference only). The map is Belgium (country-sheet.ts), with the club's 32 km territory
 * printed in full detail round Blanmont as a schematic inset (paper, water, a faint ground) that
 * melts into the country as the camera pulls out. Every course ridden is a line out of Blanmont
 * on its real roads, in its own colour, inked while its first ride is told; villages and the
 * cities a line passes are its stops, a stop on two lines is an interchange, Blanmont is the hub.
 * No course is ever cut: the map runs past every one of them.
 *
 * Little cyclists run on the finished lines like trains: small groups at a steady pace on every
 * line already drawn, the peloton of each ride of the month being told on its own course, a
 * record's peloton out of the saddle, one peloton per favourite course, the club circling the hub
 * in the opening shot. The camera opens close on Blanmont and scales out as the network grows,
 * out to the whole country. Lines, stops, names and riders keep a readable size on screen as it
 * does; the village stops give way to the cities when it is far out.
 * Decorative (`aria-hidden`): every fact is printed in the chapters beside it.
 *
 * One canvas, one loop: `frameloop="demand"`. A frame is drawn while the camera travels or the
 * story moves, and at 30 fps while riders, stops or labels animate; nothing runs while the tab is
 * hidden or the stage is off screen. Loaded with `next/dynamic` only where WebGL works and motion
 * is allowed.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { territory } from '@/app/components/carte/territory';
import type { YearReview } from '@/app/lib/year-review';
import { HUB, sceneShot, type StoryStep } from '@/app/lib/year-review-story';
import { loadSheetLayers, printSchematic, readInks, type SheetInks, type SheetLayers } from './sheet-texture';
import { featherEdges, loadCountry, printCountry, type CountryMap } from './country-sheet';
import type { StoryStore } from './story-store';
import { disposeParts, figureParts, LEG_SIDE } from './figures';
import { BODY, castSize, formation, hash01, pedalLeg, placeLap, sampleLap, type Lap, type LapSample } from './peloton';
import {
  buildNetwork,
  drawnPoints,
  drawnShare,
  onSheet,
  placeLabels,
  stopReached,
  type StopKind,
  type TransitLine,
  type TransitNetwork,
} from './transit';

/** 32 km sheet edge in scene units; 1 unit = 10 sheet % = 3.2 km. */
const SHEET = 10;
const TEXTURE_SIZE = 2048;
/** Thickness of the card the map is printed on. */
const CARD = 0.08;
/** Line and its paper casing, sheet % wide, close in (they widen as the camera pulls out). */
const LINE_WIDTH = 0.42;
const CASING_WIDTH = 0.7;
/** The country sheet, the inset, the lines, the stops and the names, stacked just above each other. */
const INSET_LIFT = 0.002;
const LINE_LIFT = 0.004;
const STOP_LIFT = 0.008;
const LABEL_LIFT = 0.01;
/** Stop discs, sheet % radius, and the share of the radius the white core takes. */
const STOP_RADIUS = { stop: 0.5, interchange: 0.78, hub: 1.45 } as const;
const STOP_CORE = { stop: 0.58, interchange: 0.74, hub: 0.78 } as const;
/** Label box heights, sheet %. */
const LABEL_HEIGHT = { stop: 0.82, interchange: 1, hub: 1.4, city: 1.05, ref: 0.9 } as const;
/** Atlas resolution: pixels per sheet %. */
const LABEL_PX = 56;
/** Opacity of the lines not in focus when a record or the favourites are told. */
const FADED = 0.2;
/** Camera distances over which the 32 km inset melts into the country sheet. */
const INSET_FADE: [number, number] = [26, 60];
/** Camera distances over which village stops and then interchanges give way, and the cities come in. */
const STOP_FADE: [number, number] = [14, 30];
const INTERCHANGE_FADE: [number, number] = [30, 70];
const CITY_SHOW: [number, number] = [14, 26];
/** Size growth of every mark as the camera pulls out, at the whole-country frame (for label placement). */
const COUNTRY_GROW = 16;
/** Cities printed by name on the country sheet (the biggest first; crowded ones drop out). */
const MAX_CITY_NAMES = 28;

/** Rider height in scene units close in, so a rider is about 3 line widths long, like the guide's vehicles. */
const FIGURE = 0.13;
/** Riders grow as the camera pulls out (up to this factor), so they still read on the whole map. */
const FIGURE_GROW = 5;
/** Pace along a line, sheet % per second. */
const SPEED = 4;
/** Gap between two rows and between the two lanes of a group, sheet %. */
const ROW_GAP = 1.25;
const LANE = 0.24;
/** One small group per this much line, sheet %, at most `TRAFFIC_MAX` per line. */
const TRAFFIC_GAP = 90;
const TRAFFIC_MAX = 2;
const TRAFFIC_SIZE = 2;
/** Largest peloton drawn for a ride of the month (the chapter text gives the true head count). */
const MONTH_CAST = 14;
/** Pedal turns per second. */
const CADENCE = 1.25;
/** Most riders on the map at once. */
const CAPACITY = 900;
/** Frame interval while only riders, stops or labels move. */
const IDLE_FRAME_MS = 33;
const JERSEYS = ['#1f2a36', '#f3f0e8', '#2f6bd0', '#e8b923', '#3f8f5a'];
const HELMETS = ['#f4f2ec', '#1c1f24'];

const toWorld = (x: number, y: number): { x: number; z: number } => ({ x: (x / 100 - 0.5) * SHEET, z: (y / 100 - 0.5) * SHEET });
const pct = (v: number): number => v / 10;
const smoothstep = ([a, b]: [number, number], v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** How much every mark grows at camera distance `d`, so it keeps about its size on screen. */
const markScale = (d: number): number => Math.pow(Math.max(1, d / 9), 0.9);

/** Back-out easing: the stop pops from 60 % with a small overshoot (guide: about 0.28 s). */
function pop(age: number): number {
  if (age <= 0) return 0;
  const t = Math.min(1, age / 0.28);
  const c = 1.7;
  const back = 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  return 0.6 + 0.4 * back;
}

/**
 * Flat strip along a line, in path order, so a draw range inks it from its start. Each vertex
 * carries its point on the line and its sideways direction: the shader sets the width, so the
 * line can widen as the camera pulls out without rebuilding it.
 */
function lineStrip(line: TransitLine, lift: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const sides: number[] = [];
  const indices: number[] = [];
  const { path } = line;
  const n = path.length / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const pa = toWorld(path[a * 2], path[a * 2 + 1]);
    const pb = toWorld(path[b * 2], path[b * 2 + 1]);
    let dx = pb.x - pa.x;
    let dz = pb.z - pa.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const p = toWorld(path[i * 2], path[i * 2 + 1]);
    positions.push(p.x, lift, p.z, p.x, lift, p.z);
    sides.push(-dz, dx, dz, -dx);
  }
  for (let i = 0; i + 1 < n; i++) {
    const v = i * 2;
    // Wound counter-clockwise seen from above, so the strip faces the camera.
    indices.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('side', new THREE.Float32BufferAttribute(sides, 2));
  geometry.setIndex(indices);
  // The strip is widened in the shader: bound it generously so it is never culled.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return geometry;
}

/** Flat ink of one colour for a line strip; `uWidth` is half the width in scene units. */
function lineMaterial(colour: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colour) }, uOpacity: { value: 1 }, uWidth: { value: 0.02 } },
    vertexShader: [
      'attribute vec2 side;',
      'uniform float uWidth;',
      'void main() {',
      '  vec3 p = position + vec3(side.x, 0.0, side.y) * uWidth;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uColor;',
      'uniform float uOpacity;',
      'void main() {',
      '  gl_FragColor = vec4(uColor, uOpacity);',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/** Soft shadow under the card, so it sits on the page like a map on a table. */
function contactShadow(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

type LabelStyle = StopKind | 'city' | 'ref';

interface LabelEntry {
  text: string;
  style: LabelStyle;
  /** The mark the label belongs to, sheet %. */
  x: number;
  y: number;
  /** Stop index, or -1 for a city name that is not a stop. */
  stop: number;
  /** Index into the city dots, or -1. */
  dot: number;
}

interface LabelSprite extends LabelEntry {
  /** Offset of the label centre from its mark at mark scale 1, sheet %. */
  dx: number;
  dy: number;
  width: number;
  height: number;
  /** Atlas rect as UVs. */
  uv: [u0: number, v0: number, u1: number, v1: number];
}

function labelFont(style: LabelStyle, family: string): { px: number; font: string } {
  const px = LABEL_HEIGHT[style] * LABEL_PX * 0.62;
  const weight = style === 'hub' ? 800 : style === 'interchange' || style === 'city' ? 700 : style === 'ref' ? 500 : 600;
  return { px, font: `${weight} ${px.toFixed(1)}px ${family}` };
}

/**
 * Every name printed once into one atlas (paper halo, label ink), and where each label sits: the
 * villages placed against each other close in, the cities against each other at the country frame
 * (both grow with the camera, so a free spot stays free at the scale it was chosen for).
 */
function labelAtlas(entries: LabelEntry[], inks: SheetInks, family: string): { canvas: HTMLCanvasElement; sprites: LabelSprite[] } {
  const measure = document.createElement('canvas').getContext('2d')!;
  const boxes = entries.map((e) => {
    const { px, font } = labelFont(e.style, family);
    measure.font = font;
    const text = e.style === 'hub' ? e.text.toUpperCase() : e.text;
    return { text, w: Math.ceil(measure.measureText(text).width + px * 0.6), h: Math.ceil(LABEL_HEIGHT[e.style] * LABEL_PX), px };
  });
  const isCity = (e: LabelEntry): boolean => e.style === 'city' || e.style === 'ref';
  const spots: Array<{ dx: number; dy: number } | null> = entries.map(() => null);
  for (const [group, scale] of [
    [entries.map((e, i) => i).filter((i) => !isCity(entries[i])), 1],
    [entries.map((e, i) => i).filter((i) => isCity(entries[i])), COUNTRY_GROW],
  ] as const) {
    const placed = placeLabels(
      group.map((i) => ({ kind: entries[i].style === 'hub' ? ('hub' as const) : ('stop' as const), x: entries[i].x, y: entries[i].y })),
      group.map((i) => ({ width: (boxes[i].w / LABEL_PX) * scale, height: (boxes[i].h / LABEL_PX) * scale })),
      0.35 * scale,
      scale
    );
    group.forEach((i, k) => {
      const at = placed[k];
      if (at) spots[i] = { dx: (at.x - entries[i].x) / scale, dy: (at.y - entries[i].y) / scale };
    });
  }

  // Shelf packing into a 2048-wide atlas.
  const W = 2048;
  let x = 0;
  let y = 0;
  let shelf = 0;
  const at = boxes.map((b) => {
    if (x + b.w > W) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    const pos = { x, y };
    x += b.w;
    shelf = Math.max(shelf, b.h);
    return pos;
  });
  const H = Math.max(4, y + shelf);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const sprites: LabelSprite[] = [];
  boxes.forEach((b, i) => {
    const spot = spots[i];
    if (!spot) return;
    const entry = entries[i];
    const { font, px } = labelFont(entry.style, family);
    ctx.font = font;
    const cx = at[i].x + b.w / 2;
    const cy = at[i].y + b.h / 2;
    ctx.strokeStyle = inks.paper;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = px * 0.32;
    ctx.strokeText(b.text, cx, cy);
    ctx.globalAlpha = entry.style === 'ref' ? 0.62 : 1;
    ctx.fillStyle = inks.label;
    ctx.fillText(b.text, cx, cy);
    ctx.globalAlpha = 1;
    sprites.push({
      ...entry,
      dx: spot.dx,
      dy: spot.dy,
      width: b.w / LABEL_PX,
      height: b.h / LABEL_PX,
      uv: [at[i].x / W, 1 - (at[i].y + b.h) / H, (at[i].x + b.w) / W, 1 - at[i].y / H],
    });
  });
  return { canvas, sprites };
}

/** A flat quad lying on the map, north up, showing one rect of the atlas. */
function labelQuad(sprite: LabelSprite): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(pct(sprite.width), pct(sprite.height));
  const [u0, v0, u1, v1] = sprite.uv;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0));
  g.rotateX(-Math.PI / 2);
  return g;
}

interface SceneAssets {
  layers: SheetLayers;
  country: CountryMap;
  family: string;
}

function useSceneAssets(onError: () => void): SceneAssets | null {
  const [assets, setAssets] = useState<SceneAssets | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    // Labels are printed into the atlas once: wait for the page fonts first.
    Promise.all([loadSheetLayers(TEXTURE_SIZE, controller.signal), loadCountry(controller.signal), document.fonts.ready])
      .then(([layers, country]) =>
        setAssets({ layers, country, family: getComputedStyle(document.body).fontFamily || 'sans-serif' })
      )
      .catch((error: unknown) => {
        if ((error as Error)?.name !== 'AbortError') onError();
      });
    return () => controller.abort();
  }, [onError]);
  return assets;
}

interface SheetProps {
  review: YearReview;
  steps: StoryStep[];
  story: StoryStore;
  assets: SceneAssets;
  inks: SheetInks;
  onReady: () => void;
}

/** Camera rig, the map, the lines, the stops and their names; all motion is damped toward the shot of the chapter. */
function Sheet({ review, steps, story, assets, inks, onReady }: SheetProps): React.ReactElement {
  const { invalidate } = useThree();
  const { country } = assets;
  const network = useMemo(() => buildNetwork(review, territory.places, country.cities), [review, country]);
  const linesById = useMemo(() => new Map(network.lines.map((l) => [l.id, l])), [network]);

  // The country sheet, its card and shadow: placed by its bounds in sheet %.
  const land = useMemo(() => {
    const { x0, y0, x1, y1 } = country.bounds;
    const centre = toWorld((x0 + x1) / 2, (y0 + y1) / 2);
    return { centre, width: pct(x1 - x0), depth: pct(y1 - y0) };
  }, [country]);
  const countryTexture = useMemo(() => {
    const t = new THREE.CanvasTexture(printCountry(country, inks).canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [country, inks]);
  const insetTexture = useMemo(() => {
    const t = new THREE.CanvasTexture(featherEdges(printSchematic(assets.layers, inks), 0.07));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [assets.layers, inks]);
  const shadowTexture = useMemo(() => contactShadow(), []);

  const strips = useMemo(
    () =>
      network.lines.map((line) => ({
        line,
        casing: lineStrip(line, LINE_LIFT),
        ink: lineStrip(line, LINE_LIFT + 0.001),
        casingMaterial: lineMaterial(inks.paper),
        inkMaterial: lineMaterial(line.colour),
      })),
    [network, inks]
  );

  // Cities named on the country sheet (not on the 32 km sheet, and not already a stop).
  const cityNames = useMemo(
    () =>
      country.cities
        .filter((c) => !onSheet(c.x, c.y) && !network.stops.some((s) => s.name === c.name))
        .slice(0, MAX_CITY_NAMES),
    [country, network]
  );
  const atlas = useMemo(() => {
    const entries: LabelEntry[] = [
      ...network.stops.map((s, i) => ({
        text: s.name,
        style: (s.city ? 'city' : s.kind) as LabelStyle,
        x: s.x,
        y: s.y,
        stop: i,
        dot: -1,
      })),
      ...cityNames.map((c, k) => ({ text: c.name, style: 'ref' as const, x: c.x, y: c.y, stop: -1, dot: k })),
    ];
    const { canvas, sprites } = labelAtlas(entries, inks, assets.family);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return { map, sprites: sprites.map((s) => ({ ...s, geometry: labelQuad(s) })) };
  }, [network, cityNames, inks, assets.family]);

  const disc = useMemo(() => new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), []);

  useEffect(() => () => countryTexture.dispose(), [countryTexture]);
  useEffect(() => () => insetTexture.dispose(), [insetTexture]);
  useEffect(() => () => shadowTexture.dispose(), [shadowTexture]);
  useEffect(() => () => disc.dispose(), [disc]);
  useEffect(
    () => () =>
      strips.forEach((s) => {
        s.casing.dispose();
        s.ink.dispose();
        s.casingMaterial.dispose();
        s.inkMaterial.dispose();
      }),
    [strips]
  );
  useEffect(
    () => () => {
      atlas.map.dispose();
      atlas.sprites.forEach((s) => s.geometry.dispose());
    },
    [atlas]
  );

  // three.js objects are mutable by design: the loop reaches them through refs only.
  const inkMeshes = useRef<Array<{ casing: THREE.Mesh | null; ink: THREE.Mesh | null }>>([]);
  const inset = useRef<THREE.Mesh>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const tips = useRef<THREE.InstancedMesh>(null);
  const tipCores = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const cores = useRef<THREE.InstancedMesh>(null);
  const dots = useRef<THREE.InstancedMesh>(null);
  const labels = useRef<Array<THREE.Mesh | null>>([]);
  const rig = useRef<{ fx: number; fz: number; d: number; polar: number; az: number } | null>(null);
  const clock = useRef({ now: 0, reached: new Map<number, number>(), timer: null as number | null });
  const readySent = useRef(false);
  const work = useRef({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() });

  const stopInks = useMemo(() => {
    const label = new THREE.Color(inks.label);
    return network.stops.map((stop) => (stop.kind === 'stop' ? new THREE.Color(linesById.get(stop.calls[0].line)?.colour ?? inks.label) : label));
  }, [network, linesById, inks]);
  const paper = useMemo(() => new THREE.Color(inks.paper), [inks]);

  // Wake the loop whenever the reader scrolls the story, and once more on a theme change.
  useEffect(() => story.subscribe(() => invalidate()), [story, invalidate]);
  useEffect(() => invalidate(), [countryTexture, atlas, invalidate]);
  useEffect(
    () => () => {
      const timer = clock.current.timer;
      if (timer !== null) window.clearTimeout(timer);
    },
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const live = clock.current;
    live.now += dt;
    const { now } = live;
    const { step, t } = story.get();
    const shot = sceneShot(review, steps, step, t);
    const focus = new Set(shot.highlight ?? []);
    const focusing = shot.highlight !== null && shot.highlight.length > 0;
    let animating = false;

    // Camera first: every mark below is sized for where it now stands.
    // Distances are framed for a square stage; a portrait one backs off to keep the width.
    // The frame's own camera (the hook's is read-only to the React compiler).
    const lens = state.camera as THREE.PerspectiveCamera;
    const fit = Math.max(1, 1 / (lens.aspect || 1));
    const goal = { ...toWorld(shot.focus.x, shot.focus.y), d: shot.distance * fit, polar: shot.polar, az: shot.azimuth };
    if (!rig.current) rig.current = { fx: goal.x, fz: goal.z, d: goal.d, polar: goal.polar, az: goal.az };
    const r = rig.current;
    // Frame-rate independent damping: same travel at 30 and 120 fps. The distance is damped on a
    // log scale, so a pull-out from a village to the country reads as an even zoom.
    const k = 1 - Math.exp(-dt * 3.4);
    r.fx += (goal.x - r.fx) * k;
    r.fz += (goal.z - r.fz) * k;
    r.d = Math.exp(Math.log(r.d) + (Math.log(goal.d) - Math.log(r.d)) * k);
    r.polar += (goal.polar - r.polar) * k;
    r.az += (goal.az - r.az) * k;
    lens.position.set(
      r.fx + r.d * Math.sin(r.polar) * Math.sin(r.az),
      r.d * Math.cos(r.polar),
      r.fz + r.d * Math.sin(r.polar) * Math.cos(r.az)
    );
    lens.lookAt(r.fx, 0, r.fz);
    // Depth range follows the distance, so the inks stacked a few millimetres apart never fight.
    lens.near = Math.max(0.2, r.d * 0.04);
    lens.far = r.d * 6 + 40;
    lens.updateProjectionMatrix();

    const scale = markScale(r.d);
    // Discs grow slower than lines and names: far out a stop is a point, not a district.
    const discScale = 1 + (scale - 1) * 0.5;
    // The light follows the shot, its shadow box sized to the frame.
    if (sun.current) {
      const reach = Math.max(1, r.d / 8);
      sun.current.position.set(r.fx - 5 * reach, 7 * reach, r.fz - 5 * reach);
      sun.current.target.position.set(r.fx, 0, r.fz);
      sun.current.target.updateMatrixWorld();
      const box = sun.current.shadow.camera;
      const half = Math.max(6, r.d * 0.6);
      box.left = -half;
      box.right = half;
      box.top = half;
      box.bottom = -half;
      box.far = 30 * reach;
      box.updateProjectionMatrix();
    }
    if (inset.current) {
      const opacity = 1 - smoothstep(INSET_FADE, r.d);
      (inset.current.material as THREE.MeshBasicMaterial).opacity = opacity;
      inset.current.visible = opacity > 0.01;
    }

    // Lines: inked as far as their tip has travelled; the ones out of focus fade back.
    const w = work.current;
    let tipCount = 0;
    strips.forEach(({ line, casingMaterial, inkMaterial }, n) => {
      const share = drawnShare(line, shot.revealed);
      const points = drawnPoints(line, share);
      const count = Math.max(0, points - 1) * 6;
      const meshes = inkMeshes.current[n];
      const opacity = focusing && !focus.has(line.id) ? FADED : 1;
      for (const mesh of [meshes?.casing, meshes?.ink]) {
        if (!mesh) continue;
        mesh.geometry.setDrawRange(0, count);
        mesh.visible = count > 0;
      }
      casingMaterial.uniforms.uWidth.value = (pct(CASING_WIDTH) / 2) * scale;
      inkMaterial.uniforms.uWidth.value = (pct(LINE_WIDTH) / 2) * scale;
      casingMaterial.uniforms.uOpacity.value = opacity;
      inkMaterial.uniforms.uOpacity.value = opacity;
      // Pen tip on a line still drawing: white core in a ring of the line's ink.
      if (share > 0 && share < 1 && points > 0 && tips.current && tipCores.current) {
        const i = points - 1;
        const p = toWorld(line.path[i * 2], line.path[i * 2 + 1]);
        w.p.set(p.x, STOP_LIFT, p.z);
        tips.current.setMatrixAt(tipCount, w.m.compose(w.p, w.q, w.s.setScalar(pct(0.62) * discScale)));
        tips.current.setColorAt(tipCount, w.c.set(line.colour));
        w.p.y += 0.0005;
        tipCores.current.setMatrixAt(tipCount, w.m.compose(w.p, w.q, w.s.setScalar(pct(0.36) * discScale)));
        tipCount++;
      }
    });
    for (const mesh of [tips.current, tipCores.current]) {
      if (!mesh) continue;
      mesh.count = tipCount;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // How present each kind of mark is at this distance: villages close in, cities far out.
    const villages = 1 - smoothstep(STOP_FADE, r.d);
    const junctions = 1 - smoothstep(INTERCHANGE_FADE, r.d);
    const cities = smoothstep(CITY_SHOW, r.d);
    const presence = (kind: StopKind, city: boolean): number =>
      kind === 'hub' || city ? 1 : kind === 'interchange' ? junctions : villages;

    // Stops pop when a line first reaches them; their names fade in after.
    network.stops.forEach((stop, i) => {
      const reached = stopReached(stop, linesById, shot.revealed);
      if (reached && !live.reached.has(i)) live.reached.set(i, now);
      if (!reached) live.reached.delete(i);
      const since = live.reached.has(i) ? now - live.reached.get(i)! : -1;
      const size = stop.kind === 'hub' ? 1 : pop(since);
      if (since >= 0 && since < 0.9) animating = true;
      const radius = pct(stop.city ? STOP_RADIUS.interchange : STOP_RADIUS[stop.kind]) * size * discScale * presence(stop.kind, stop.city);
      const at = toWorld(stop.x, stop.y);
      w.p.set(at.x, STOP_LIFT, at.z);
      rings.current?.setMatrixAt(i, w.m.compose(w.p, w.q, w.s.set(radius, 1, radius)));
      rings.current?.setColorAt(i, stopInks[i]);
      w.p.y += 0.0005;
      const core = radius * STOP_CORE[stop.kind];
      cores.current?.setMatrixAt(i, w.m.compose(w.p, w.q, w.s.set(core, 1, core)));
      cores.current?.setColorAt(i, paper);
    });
    // City dots on the country sheet, coming in as the camera pulls out.
    cityNames.forEach((city, i) => {
      const at = toWorld(city.x, city.y);
      w.p.set(at.x, STOP_LIFT, at.z);
      const radius = pct(0.22) * discScale * cities;
      dots.current?.setMatrixAt(i, w.m.compose(w.p, w.q, w.s.set(radius, 1, radius)));
    });
    for (const mesh of [rings.current, cores.current, dots.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // Names grow with the marks, about their own mark, so each keeps its side of it.
    atlas.sprites.forEach((sprite, n) => {
      const mesh = labels.current[n];
      if (!mesh) return;
      let opacity: number;
      if (sprite.stop < 0) opacity = cities;
      else {
        const stop = network.stops[sprite.stop];
        const since = stop.kind === 'hub' ? 9 : live.reached.has(sprite.stop) ? now - live.reached.get(sprite.stop)! - 0.25 : -1;
        if (since > -0.3 && since < 0.7) animating = true;
        opacity = Math.min(1, Math.max(0, since / 0.6)) * presence(stop.kind, stop.city);
      }
      mesh.visible = opacity > 0.01;
      (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
      const at = toWorld(sprite.x + sprite.dx * scale, sprite.y + sprite.dy * scale);
      mesh.position.set(at.x, LABEL_LIFT, at.z);
      mesh.scale.setScalar(scale);
    });

    const moving =
      Math.abs(goal.x - r.fx) + Math.abs(goal.z - r.fz) > 0.002 * Math.max(1, r.d / 10) ||
      Math.abs(Math.log(goal.d / r.d)) > 0.0005 ||
      Math.abs(goal.polar - r.polar) + Math.abs(goal.az - r.az) > 0.0005;
    if (moving) invalidate();
    else if (animating && live.timer === null) {
      live.timer = window.setTimeout(() => {
        live.timer = null;
        invalidate();
      }, IDLE_FRAME_MS);
    }
    if (!readySent.current) {
      readySent.current = true;
      onReady();
    }
  });

  // Flat inks drawn over the paper in order: each line's casing over the lines before it, so
  // crossings read as in a printed transit map. Depth-tested, so the riders stay in front.
  const flat = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;
  return (
    <>
      <hemisphereLight args={['#ffffff', inks.paper, 1.8]} />
      {/* One light from the north-west, about 45° above the map, following the shot. */}
      <directionalLight
        ref={sun}
        intensity={1.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.01}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[land.centre.x, 0, land.centre.z]}>
        <planeGeometry args={[land.width, land.depth]} />
        <meshBasicMaterial map={countryTexture} />
      </mesh>
      <mesh ref={inset} rotation={[-Math.PI / 2, 0, 0]} position={[0, INSET_LIFT, 0]} renderOrder={1}>
        <planeGeometry args={[SHEET, SHEET]} />
        <meshBasicMaterial map={insetTexture} transparent depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[land.centre.x, INSET_LIFT + 0.0005, land.centre.z]} receiveShadow renderOrder={2}>
        <planeGeometry args={[land.width, land.depth]} />
        <shadowMaterial transparent opacity={0.13} depthWrite={false} />
      </mesh>
      <mesh position={[land.centre.x, -CARD / 2 - 0.02, land.centre.z]}>
        <boxGeometry args={[land.width, CARD, land.depth]} />
        <meshLambertMaterial color={inks['--map-contour']} />
      </mesh>
      <mesh position={[land.centre.x + 1, -CARD - 0.05, land.centre.z + 1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[land.width * 1.4, land.depth * 1.4]} />
        <meshBasicMaterial map={shadowTexture} transparent depthWrite={false} opacity={0.45} />
      </mesh>
      {strips.map(({ line, casing, ink, casingMaterial, inkMaterial }, n) => (
        <group key={line.id}>
          <mesh
            geometry={casing}
            material={casingMaterial}
            renderOrder={10 + n * 2}
            visible={false}
            frustumCulled={false}
            ref={(mesh) => {
              inkMeshes.current[n] = { ...(inkMeshes.current[n] ?? { ink: null }), casing: mesh };
            }}
          />
          <mesh
            geometry={ink}
            material={inkMaterial}
            renderOrder={11 + n * 2}
            visible={false}
            frustumCulled={false}
            ref={(mesh) => {
              inkMeshes.current[n] = { ...(inkMeshes.current[n] ?? { casing: null }), ink: mesh };
            }}
          />
        </group>
      ))}
      <instancedMesh ref={tips} args={[disc, undefined, Math.max(1, network.lines.length)]} renderOrder={500} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" {...flat} />
      </instancedMesh>
      <instancedMesh ref={tipCores} args={[disc, undefined, Math.max(1, network.lines.length)]} renderOrder={501} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" {...flat} />
      </instancedMesh>
      <instancedMesh ref={dots} args={[disc, undefined, Math.max(1, cityNames.length)]} renderOrder={590} frustumCulled={false}>
        <meshBasicMaterial color={inks.label} {...flat} opacity={0.6} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[disc, undefined, network.stops.length]} renderOrder={600} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" {...flat} />
      </instancedMesh>
      <instancedMesh ref={cores} args={[disc, undefined, network.stops.length]} renderOrder={601} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" {...flat} />
      </instancedMesh>
      {atlas.sprites.map((sprite, n) => (
        <mesh
          key={`${sprite.stop}-${sprite.dot}-${n}`}
          geometry={sprite.geometry}
          renderOrder={700}
          visible={false}
          frustumCulled={false}
          ref={(mesh) => {
            labels.current[n] = mesh;
          }}
        >
          <meshBasicMaterial map={atlas.map} transparent depthWrite={false} opacity={0} />
        </mesh>
      ))}
      <Riders review={review} steps={steps} story={story} network={network} inks={inks} />
    </>
  );
}

interface CastState {
  lap: Lap;
  size: number;
  sprint: boolean;
  seed: number;
  /** Where along its lap the group starts, sheet %. */
  offset: number;
  /** 0–1, eased toward 1 while shown and back to 0 after. */
  weight: number;
  /** Clock time it rolled out. */
  start: number;
}

interface RidersProps {
  review: YearReview;
  steps: StoryStep[];
  story: StoryStore;
  network: TransitNetwork;
  inks: SheetInks;
}

/**
 * The little riders. Every frame: decide which groups the chapter shows (traffic on every finished
 * line, the pelotons in focus), ease each in or out, then pose every rider (place on its lap,
 * heading, pedal stroke, legs by IK) into four instanced meshes.
 */
function Riders({ review, steps, story, network, inks }: RidersProps): React.ReactElement {
  const { camera, invalidate } = useThree();
  const parts = useMemo(() => figureParts(), []);
  useEffect(() => () => disposeParts(parts), [parts]);

  const setup = useMemo(() => {
    const mean = review.rides.length ? review.rides.reduce((sum, r) => sum + r.riders, 0) / review.rides.length : 12;
    return { hub: placeLap(3.4, HUB), clubSize: castSize(mean), lines: new Map(network.lines.map((l) => [l.id, l])) };
  }, [review, network]);

  const colours = useMemo(
    () => ({
      club: new THREE.Color(inks.route),
      jerseys: JERSEYS.map((c) => new THREE.Color(c)),
      helmets: HELMETS.map((c) => new THREE.Color(c)),
    }),
    [inks]
  );

  const bikes = useRef<THREE.InstancedMesh>(null);
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const legs = useRef<THREE.InstancedMesh>(null);
  const state = useRef({ clock: 0, casts: new Map<string, CastState>() });
  const tick = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (tick.current !== null) window.clearTimeout(tick.current);
    },
    []
  );
  const work = useRef({
    sample: { x: 0, y: 0, dx: 1, dy: 0 } as LapSample,
    figure: new THREE.Matrix4(),
    local: new THREE.Matrix4(),
    part: new THREE.Matrix4(),
    scale: new THREE.Matrix4(),
    position: new THREE.Vector3(),
    size: new THREE.Vector3(),
    yaw: new THREE.Quaternion(),
    roll: new THREE.Quaternion(),
    up: new THREE.Vector3(0, 1, 0),
    forward: new THREE.Vector3(1, 0, 0),
  });

  useFrame((_, delta) => {
    const meshes = [bikes.current, bodies.current, heads.current, legs.current];
    if (meshes.some((m) => !m)) return;
    const [bikeMesh, bodyMesh, headMesh, legMesh] = meshes as THREE.InstancedMesh[];
    const dt = Math.min(delta, 0.1);
    const live = state.current;
    live.clock += dt;
    const now = live.clock;

    const { step, t } = story.get();
    const current = steps[Math.min(Math.max(step, 0), steps.length - 1)];
    const shot = sceneShot(review, steps, step, t);
    const wanted = new Map<string, Omit<CastState, 'weight' | 'start'>>();

    // Traffic: small groups at a steady pace on every finished line, like trains.
    if (current?.kind !== 'intro') {
      for (const line of network.lines) {
        if (drawnShare(line, shot.revealed) < 1) continue;
        const groups = Math.max(1, Math.min(TRAFFIC_MAX, Math.floor(line.lap.length / TRAFFIC_GAP)));
        for (let g = 0; g < groups; g++) {
          wanted.set(`t:${line.id}:${g}`, { lap: line.lap, size: TRAFFIC_SIZE, sprint: false, seed: line.order * 31 + g, offset: (g * line.lap.length) / groups });
        }
      }
    }
    if (current?.kind === 'intro') {
      wanted.set('club', { lap: setup.hub, size: setup.clubSize, sprint: false, seed: 7, offset: 0 });
    } else if (current?.kind === 'month') {
      // The peloton of each ride of the month, on its course once the line is inked.
      review.rides.forEach((ride, i) => {
        const line = ride.routeId ? setup.lines.get(ride.routeId) : undefined;
        if (ride.month !== current.month || !line || drawnShare(line, shot.revealed) < 1 || shot.revealed - i <= 0) return;
        wanted.set(`r${i}`, { lap: line.lap, size: Math.min(MONTH_CAST, castSize(ride.riders)), sprint: false, seed: i + 11, offset: 0 });
      });
    } else if (current?.kind === 'record' && shot.spot !== null) {
      const ride = review.rides[shot.spot];
      const line = ride?.routeId ? setup.lines.get(ride.routeId) : undefined;
      if (ride) {
        wanted.set(`r${shot.spot}`, {
          lap: line?.lap ?? setup.hub,
          size: castSize(ride.riders),
          sprint: true,
          seed: shot.spot + 11,
          offset: 0,
        });
      }
    } else if (current?.kind === 'routes') {
      (shot.highlight ?? []).forEach((id, k) => {
        const line = setup.lines.get(id);
        if (line) wanted.set(`f${id}`, { lap: line.lap, size: 10, sprint: false, seed: 300 + k, offset: line.lap.length / 2 });
      });
    }
    wanted.forEach((cast, key) => {
      const had = live.casts.get(key);
      if (had) had.sprint = cast.sprint;
      else live.casts.set(key, { ...cast, weight: 0, start: now });
    });

    const ease = 1 - Math.exp(-dt * 4);
    const w = work.current;
    // Close in (camera about 6 units up) riders keep their size; further out they grow, and their
    // spacing with them, so a group keeps its shape (up to the country frame, where they are dots).
    const zoom = Math.min(FIGURE_GROW, Math.max(1, camera.position.y / 6));
    let n = 0;
    live.casts.forEach((cast, key) => {
      const target = wanted.has(key) ? 1 : 0;
      cast.weight += (target - cast.weight) * ease;
      if (target === 0 && cast.weight < 0.01) {
        live.casts.delete(key);
        return;
      }
      const grow = 1 - Math.pow(1 - cast.weight, 2);
      const rows = Math.ceil(cast.size / 2);
      const pace = cast.sprint ? 1.45 : 1;
      for (let j = 0; j < cast.size && n < CAPACITY; j++) {
        const { row, lane } = formation(j, cast.size);
        const r = hash01(cast.seed, j);
        // The group breathes: each rider drifts a little along and across its slot.
        const along = cast.offset + SPEED * pace * (now - cast.start) + ((rows - row) * ROW_GAP + 0.3 * Math.sin(now * 0.7 + r * 40)) * zoom;
        const s = sampleLap(cast.lap, along, w.sample);
        const across = (lane * LANE + 0.05 * Math.sin(now * 0.5 + r * 25)) * zoom;
        const x = s.x - s.dy * across;
        const y = s.y + s.dx * across;
        const at = toWorld(x, y);
        w.position.set(at.x, LINE_LIFT + 0.002, at.z);
        w.yaw.setFromAxisAngle(w.up, Math.atan2(-s.dy, s.dx));
        const phase = now * CADENCE * 2 * Math.PI * pace + r * 2 * Math.PI;
        // Out of the saddle on a record: the bike rocks under the rider.
        if (cast.sprint) w.yaw.multiply(w.roll.setFromAxisAngle(w.forward, 0.16 * Math.sin(phase)));
        const scale = FIGURE * grow * zoom;
        w.figure.compose(w.position, w.yaw, w.size.set(scale, scale, scale));
        bikeMesh.setMatrixAt(n, w.figure);

        const bob = 0.012 * Math.sin(2 * phase);
        const hip = cast.sprint ? { x: BODY.hip.x + 0.1, y: BODY.hip.y + 0.08 + bob } : { x: BODY.hip.x, y: BODY.hip.y + bob };
        w.local.makeTranslation(hip.x - BODY.hip.x, hip.y - BODY.hip.y, 0);
        w.part.multiplyMatrices(w.figure, w.local);
        bodyMesh.setMatrixAt(n, w.part);
        headMesh.setMatrixAt(n, w.part);

        for (let side = 0; side < 2; side++) {
          const leg = pedalLeg(phase + side * Math.PI, hip);
          const z = side === 0 ? LEG_SIDE : -LEG_SIDE;
          const bones = [
            [leg.hip, leg.knee],
            [leg.knee, leg.foot],
          ] as const;
          bones.forEach(([a, b], k) => {
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            w.local.makeRotationZ(Math.atan2(b.y - a.y, b.x - a.x));
            w.local.multiply(w.scale.makeScale(length, 1, 1));
            w.local.setPosition(a.x, a.y, z);
            w.part.multiplyMatrices(w.figure, w.local);
            legMesh.setMatrixAt(n * 4 + side * 2 + k, w.part);
          });
        }

        // Mostly the club kit; a few riders in their own jerseys.
        bodyMesh.setColorAt(n, r < 0.62 ? colours.club : colours.jerseys[Math.floor(hash01(cast.seed + 1, j) * JERSEYS.length)]);
        headMesh.setColorAt(n, colours.helmets[r < 0.31 || r > 0.81 ? 1 : 0]);
        n++;
      }
    });

    bikeMesh.count = n;
    bodyMesh.count = n;
    headMesh.count = n;
    legMesh.count = n * 4;
    for (const mesh of meshes as THREE.InstancedMesh[]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    // Riders on the sheet: keep drawing, at 30 fps when nothing else moves (the camera wakes the
    // loop at full rate on its own), so a phone is not kept busy by the riders alone.
    if (live.casts.size > 0 && tick.current === null) {
      tick.current = window.setTimeout(() => {
        tick.current = null;
        invalidate();
      }, IDLE_FRAME_MS);
    }
  });

  const body = { castShadow: true, frustumCulled: false } as const;
  return (
    <>
      <instancedMesh ref={bikes} args={[parts.bike, undefined, CAPACITY]} {...body}>
        <meshLambertMaterial color={inks.label} />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[parts.body, undefined, CAPACITY]} {...body}>
        <meshLambertMaterial color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={heads} args={[parts.head, undefined, CAPACITY]} {...body}>
        <meshLambertMaterial color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={legs} args={[parts.leg, undefined, CAPACITY * 4]} {...body}>
        <meshLambertMaterial color={inks.label} />
      </instancedMesh>
    </>
  );
}

export interface YearSceneProps {
  review: YearReview;
  steps: StoryStep[];
  story: StoryStore;
  /** Theme the stylesheet resolved, so the sheet reprints its inks by night. */
  theme: 'light' | 'dark';
  /** Drawing stops while false (stage off screen or tab hidden). */
  active: boolean;
  onReady: () => void;
  onError: () => void;
}

export default function YearScene({ review, steps, story, theme, active, onReady, onError }: YearSceneProps): React.ReactElement | null {
  const assets = useSceneAssets(onError);
  // ThemeContext flips the class on <html> in the same tick it sets the theme, so the inks the
  // stylesheet resolves during this render are already the new sheet's.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme` is the cache key of a DOM read
  const inks = useMemo<SheetInks>(() => readInks(), [theme]);

  if (!assets) return null;
  return (
    <Canvas
      flat
      shadows
      frameloop={active ? 'demand' : 'never'}
      // DPR capped below 2 and no MSAA on dense screens: their pixels already smooth the edges.
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: window.devicePixelRatio < 1.5, powerPreference: 'high-performance' }}
      camera={{ fov: 32, near: 0.4, far: 400, position: [0, 25, 0.01] }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      aria-hidden="true"
      tabIndex={-1}
    >
      <Sheet review={review} steps={steps} story={story} assets={assets} inks={inks} onReady={onReady} />
    </Canvas>
  );
}
