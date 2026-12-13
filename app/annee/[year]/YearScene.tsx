'use client';

/**
 * The 3D sheet of /annee/[year]: the club's 32 km territory as a relief model (real terrain,
 * heights exaggerated, hillshade printed on the paper), and on it the season as a clock: a ring
 * around Blanmont, January at the top, one red column per ride standing at its day of the year,
 * as tall as its peloton. Columns rise month by month as the reader scrolls while the camera
 * flies from chapter to chapter; the rides that have a course draw it on the relief.
 *
 * The season is carried by living figures: little low-poly cyclists, one per rider. Each ride of
 * the month being told rolls out as a peloton and loops its real course, or circles its column
 * along the clock when it has none (the three latest stay out); a record's peloton sprints out of the
 * saddle, the favourites get one peloton each, and the club circles the Place in the opening shot.
 * Decorative (`aria-hidden`): every fact is printed in the chapters beside it.
 *
 * One canvas, one loop: `frameloop="demand"`. A frame is drawn while the camera travels or the
 * story moves, and at 30 fps while riders are on screen; nothing runs while the tab is hidden or the stage is off screen.
 * Loaded with `next/dynamic` only where WebGL works and motion is allowed.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { YearReview } from '@/app/lib/year-review';
import {
  CLOCK_RADIUS,
  RELIEF_EXAGGERATION,
  monthSpan,
  rideClock,
  sceneShot,
  type StoryStep,
} from '@/app/lib/year-review-story';
import heightMeta from '@/app/data/territory-height.json';
import {
  hillshade,
  loadSheetLayers,
  printBase,
  readInks,
  type ClockPrint,
  type SheetInks,
  type SheetLayers,
} from './sheet-texture';
import { buildRouteRibbon, buildSeasonRibbons, drawCount, type RibbonSurface } from './season-ribbons';
import type { StoryStore } from './story-store';
import { disposeParts, figureParts, LEG_SIDE } from './figures';
import { BODY, buildLap, castSize, clockLap, formation, hash01, pedalLeg, placeLap, sampleLap, type Lap, type LapSample } from './peloton';

/** Sheet edge in scene units (= 32 km). */
const SHEET = 10;
/** Height of the highest point above the lowest, in scene units (164 m, exaggerated). */
const RELIEF = ((heightMeta.max - heightMeta.min) / 1000 / heightMeta.extentKm) * SHEET * RELIEF_EXAGGERATION;
const BASE_DEPTH = 0.32;
const TEXTURE_SIZE = 2048;
/** Column footprint and height range, in scene units: the biggest peloton stands ~4 relief heights tall. */
const COLUMN_WIDTH = 0.12;
const COLUMN_MIN = 0.1;
const COLUMN_RANGE = 1.25;
/** Rider height in scene units: about 50 times life size, so a peloton reads at the scale of the sheet. */
const FIGURE = 0.21;
/** Peloton speed along its lap, in sheet % per second (a lap of a 90 km course takes about 45 s). */
const SPEED = 6;
/** Gap between two rows and between the two lanes of a peloton, in sheet %. */
const ROW_GAP = 1.95;
const LANE = 0.46;
/** Pedal turns per second. */
const CADENCE = 1.25;
/** Most riders on the sheet at once (two months crossing over, plus margin). */
const CAPACITY = 640;
/** Frame interval while only the riders move. */
const RIDER_FRAME_MS = 33;
const JERSEYS = ['#1f2a36', '#f3f0e8', '#2f6bd0', '#e8b923', '#3f8f5a'];
const HELMETS = ['#f4f2ec', '#1c1f24'];
const MONTH_LABELS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];

interface Heightfield {
  size: number;
  data: Float32Array;
}

function boxBlur(src: Float32Array, size: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let sum = 0;
      let n = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const y = j + dj;
        if (y < 0 || y >= size) continue;
        for (let di = -1; di <= 1; di++) {
          const x = i + di;
          if (x < 0 || x >= size) continue;
          sum += src[y * size + x];
          n++;
        }
      }
      out[j * size + i] = sum / n;
    }
  }
  return out;
}

async function loadHeightfield(signal: AbortSignal): Promise<Heightfield> {
  const res = await fetch('/carte/relief-height.png', { signal });
  if (!res.ok) throw new Error(`heightmap: ${res.status}`);
  const bitmap = await createImageBitmap(await res.blob());
  const size = bitmap.width;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, size, size).data;
  let data: Float32Array = new Float32Array(size * size);
  for (let k = 0; k < data.length; k++) data[k] = (pixels[k * 4] / 255) * RELIEF;
  // Two 3×3 box passes: the 8-bit steps and the DEM's speckle read as noise once lit.
  for (let pass = 0; pass < 2; pass++) data = boxBlur(data, size);
  return { size, data };
}

/** Height of the relief under a sheet point (in %), bilinear. */
function heightAt(field: Heightfield, x: number, y: number): number {
  const { size, data } = field;
  const gx = Math.min(size - 1, Math.max(0, (x / 100) * (size - 1)));
  const gy = Math.min(size - 1, Math.max(0, (y / 100) * (size - 1)));
  const i = Math.min(size - 2, Math.floor(gx));
  const j = Math.min(size - 2, Math.floor(gy));
  const fx = gx - i;
  const fy = gy - j;
  const at = (a: number, b: number): number => data[b * size + a];
  return (
    at(i, j) * (1 - fx) * (1 - fy) + at(i + 1, j) * fx * (1 - fy) + at(i, j + 1) * (1 - fx) * fy + at(i + 1, j + 1) * fx * fy
  );
}

const toWorld = (x: number, y: number): { x: number; z: number } => ({ x: (x / 100 - 0.5) * SHEET, z: (y / 100 - 0.5) * SHEET });

/** Terrain surface: one vertex per heightmap sample, rows north → south like the texture. */
function buildTerrain(field: Heightfield): THREE.BufferGeometry {
  const segments = field.size - 1;
  const geometry = new THREE.PlaneGeometry(SHEET, SHEET, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < position.count; k++) position.setY(k, field.data[k]);
  geometry.computeVertexNormals();
  return geometry;
}

/** The four cut faces of the relief block, from the terrain edge down to the base. */
function buildSkirt(field: Heightfield): THREE.BufferGeometry {
  const n = field.size;
  const positions: number[] = [];
  const indices: number[] = [];
  const edges: Array<(s: number) => [number, number]> = [
    (s) => [s, 0], // north
    (s) => [n - 1, s], // east
    (s) => [n - 1 - s, n - 1], // south
    (s) => [0, n - 1 - s], // west
  ];
  for (const edge of edges) {
    const start = positions.length / 3;
    for (let s = 0; s < n; s++) {
      const [i, j] = edge(s);
      const { x, z } = toWorld((i / (n - 1)) * 100, (j / (n - 1)) * 100);
      positions.push(x, field.data[j * n + i], z, x, -BASE_DEPTH, z);
    }
    for (let s = 0; s < n - 1; s++) {
      const a = start + s * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Soft shadow under the block, so it sits on the page like a model on a table. */
function contactShadow(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

interface SceneAssets {
  field: Heightfield;
  layers: SheetLayers;
  shade: HTMLCanvasElement;
}

function useSceneAssets(onError: () => void): SceneAssets | null {
  const [assets, setAssets] = useState<SceneAssets | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([loadHeightfield(controller.signal), loadSheetLayers(TEXTURE_SIZE, controller.signal)])
      // The shading reads the relief smoothed once more: the ×6 DEM speckle would print as crumpled paper.
      .then(([field, layers]) =>
        setAssets({ field, layers, shade: hillshade(boxBlur(boxBlur(field.data, field.size), field.size), field.size, SHEET / (field.size - 1)) })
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

/** Camera rig, relief, the season clock and the courses; all motion is damped toward the shot of the current chapter. */
function Sheet({ review, steps, story, assets, inks, onReady }: SheetProps): React.ReactElement {
  const { camera, invalidate } = useThree();
  const { field, layers, shade } = assets;

  const terrain = useMemo(() => buildTerrain(field), [field]);
  const skirt = useMemo(() => buildSkirt(field), [field]);
  const shadowTexture = useMemo(() => contactShadow(), []);

  const clock = useMemo<ClockPrint>(
    () => ({
      radius: CLOCK_RADIUS,
      months: MONTH_LABELS.map((label, i) => {
        const [start, end] = monthSpan(i + 1, review.year);
        return { angle: start, mid: (start + end) / 2, label, peak: review.peakMonth === i + 1 };
      }),
    }),
    [review.year, review.peakMonth]
  );

  // The printed sheet is uploaded once (again only on a theme change); rides are geometry.
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(printBase(layers, inks, { hillshade: shade, clock }));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [layers, inks, shade, clock]);

  const surface = useMemo<RibbonSurface>(
    () => ({ heightAt: (x, y) => heightAt(field, x, y), toWorld, sheet: SHEET }),
    [field]
  );
  const season = useMemo(() => buildSeasonRibbons(review, surface, 0.035), [review, surface]);
  const seasonHalo = useMemo(() => buildSeasonRibbons(review, surface, 0.075), [review, surface]);
  const focusRoutes = useMemo(
    () =>
      Object.values(review.routes).map((route) => ({
        id: route.id,
        line: buildRouteRibbon(route.path, surface, 0.06),
        halo: buildRouteRibbon(route.path, surface, 0.11),
      })),
    [review, surface]
  );

  // The clock: one column per ride, standing on the relief at its day of the year.
  const marks = useMemo(
    () =>
      rideClock(review).map((m) => {
        const w = toWorld(m.x, m.y);
        return { ...w, ground: heightAt(field, m.x, m.y), height: COLUMN_MIN + m.height * COLUMN_RANGE };
      }),
    [review, field]
  );
  const column = useMemo(() => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    return box;
  }, []);

  useEffect(
    () => () => {
      terrain.dispose();
      skirt.dispose();
      column.dispose();
      shadowTexture.dispose();
    },
    [terrain, skirt, column, shadowTexture]
  );
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(
    () => () => {
      season.geometry.dispose();
      seasonHalo.geometry.dispose();
      focusRoutes.forEach((r) => {
        r.line.dispose();
        r.halo.dispose();
      });
    },
    [season, seasonHalo, focusRoutes]
  );

  // three.js objects are mutable by design: the loop reaches them through refs only.
  const seasonMesh = useRef<THREE.Mesh>(null);
  const haloMesh = useRef<THREE.Mesh>(null);
  const seasonInk = useRef<THREE.MeshBasicMaterial>(null);
  const haloInk = useRef<THREE.MeshBasicMaterial>(null);
  const columns = useRef<THREE.InstancedMesh>(null);
  const focusGroups = useRef<Map<string, THREE.Group>>(new Map());
  const rig = useRef<{ fx: number; fz: number; d: number; polar: number; az: number } | null>(null);
  const readySent = useRef(false);

  // Column inks: the month being told in route red, the months before a deeper red, and when a
  // record or the favourites are in focus, every other column fades back toward the paper.
  const palette = useMemo(() => {
    const route = new THREE.Color(inks.route);
    const label = new THREE.Color(inks.label);
    const paper = new THREE.Color(inks.paper);
    return {
      now: route,
      past: route.clone().lerp(label, 0.28),
      faded: route.clone().lerp(paper, 0.62),
    };
  }, [inks]);
  const scratch = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3() }), []);

  // Wake the loop whenever the reader scrolls the story, and once more on a theme change.
  useEffect(() => story.subscribe(() => invalidate()), [story, invalidate]);
  useEffect(() => invalidate(), [texture, invalidate]);

  useFrame((_, delta) => {
    const { step, t } = story.get();
    const shot = sceneShot(review, steps, step, t);
    const current = steps[Math.min(Math.max(step, 0), steps.length - 1)];
    const telling = current?.kind === 'month' ? current.month : null;

    // Courses inked so far: a draw range on the ride ribbons, the courses in focus reprinted on top.
    const count = drawCount(season, shot.revealed);
    seasonMesh.current?.geometry.setDrawRange(0, count);
    haloMesh.current?.geometry.setDrawRange(0, count);
    const focusing = shot.highlight !== null || shot.spot !== null;
    if (seasonInk.current) seasonInk.current.opacity = focusing ? 0.2 : 0.62;
    if (haloInk.current) haloInk.current.opacity = focusing ? 0.35 : 0.8;
    const focus = new Set(shot.highlight ?? []);
    focusGroups.current.forEach((group, id) => {
      group.visible = focus.has(id);
    });

    // Columns rise one after the other, each over the length of one ride of the reveal.
    const mesh = columns.current;
    if (mesh) {
      marks.forEach((mark, i) => {
        const grow = Math.min(1, Math.max(0, shot.revealed - i));
        const eased = 1 - Math.pow(1 - grow, 3);
        scratch.p.set(mark.x, mark.ground, mark.z);
        // A column not risen yet is collapsed to nothing, not left as a red fleck on the ring.
        if (eased <= 0) scratch.s.set(0, 0, 0);
        else scratch.s.set(COLUMN_WIDTH, mark.height * eased, COLUMN_WIDTH);
        mesh.setMatrixAt(i, scratch.m.compose(scratch.p, scratch.q, scratch.s));
        const ride = review.rides[i];
        const lit = focusing ? shot.spot === i || (ride.routeId !== null && focus.has(ride.routeId)) : telling === null || ride.month === telling;
        mesh.setColorAt(i, lit ? palette.now : focusing ? palette.faded : palette.past);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // Distances are framed for a landscape stage; a portrait phone backs off to keep the width.
    const aspect = (camera as THREE.PerspectiveCamera).aspect || 1;
    const fit = Math.max(1, 1.2 / aspect);
    const goal = { ...toWorld(shot.focus.x, shot.focus.y), d: shot.distance * fit, polar: shot.polar, az: shot.azimuth };
    if (!rig.current) rig.current = { fx: goal.x, fz: goal.z, d: goal.d, polar: goal.polar, az: goal.az };
    const r = rig.current;
    // Frame-rate independent damping: same travel at 30 and 120 fps.
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * 3.4);
    r.fx += (goal.x - r.fx) * k;
    r.fz += (goal.z - r.fz) * k;
    r.d += (goal.d - r.d) * k;
    r.polar += (goal.polar - r.polar) * k;
    r.az += (goal.az - r.az) * k;

    const ty = heightAt(field, (r.fx / SHEET + 0.5) * 100, (r.fz / SHEET + 0.5) * 100);
    camera.position.set(
      r.fx + r.d * Math.sin(r.polar) * Math.sin(r.az),
      ty + r.d * Math.cos(r.polar),
      r.fz + r.d * Math.sin(r.polar) * Math.cos(r.az)
    );
    camera.lookAt(r.fx, ty, r.fz);

    const moving =
      Math.abs(goal.x - r.fx) + Math.abs(goal.z - r.fz) + Math.abs(goal.d - r.d) > 0.002 ||
      Math.abs(goal.polar - r.polar) + Math.abs(goal.az - r.az) > 0.0005;
    if (moving) invalidate();
    if (!readySent.current) {
      readySent.current = true;
      onReady();
    }
  });

  const pole = heightAt(field, 50, 50);
  // Translucent ribbons: no depth writes, drawn after the relief, nudged toward the camera.
  const ribbon = { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  return (
    <>
      <hemisphereLight args={['#ffffff', inks.paper, 1.7]} />
      <directionalLight
        position={[-6, 9, -5]}
        intensity={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-7.5}
        shadow-camera-right={7.5}
        shadow-camera-top={7.5}
        shadow-camera-bottom={-7.5}
        shadow-camera-near={1}
        shadow-camera-far={30}
      />
      {/* The print keeps its exact inks (the hillshade is in it); a shadow-only twin takes the columns' shadows. */}
      <mesh geometry={terrain}>
        <meshBasicMaterial map={texture} />
      </mesh>
      <mesh geometry={terrain} receiveShadow renderOrder={0}>
        <shadowMaterial transparent opacity={0.26} depthWrite={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh geometry={skirt}>
        <meshLambertMaterial color={inks['--map-contour']} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.35, -BASE_DEPTH - 0.01, 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SHEET * 1.55, SHEET * 1.55]} />
        <meshBasicMaterial map={shadowTexture} transparent depthWrite={false} opacity={0.5} />
      </mesh>
      <mesh ref={haloMesh} geometry={seasonHalo.geometry} renderOrder={1}>
        <meshBasicMaterial ref={haloInk} color={inks.paper} {...ribbon} />
      </mesh>
      <mesh ref={seasonMesh} geometry={season.geometry} renderOrder={2}>
        <meshBasicMaterial ref={seasonInk} color={inks.route} {...ribbon} />
      </mesh>
      {focusRoutes.map((route) => (
        <group
          key={route.id}
          visible={false}
          ref={(group) => {
            if (group) focusGroups.current.set(route.id, group);
            else focusGroups.current.delete(route.id);
          }}
        >
          <mesh geometry={route.halo} renderOrder={3}>
            <meshBasicMaterial color={inks.paper} {...ribbon} />
          </mesh>
          <mesh geometry={route.line} renderOrder={4}>
            <meshBasicMaterial color={inks.route} {...ribbon} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={columns} args={[column, undefined, marks.length]} castShadow frustumCulled={false}>
        <meshLambertMaterial color="#ffffff" />
      </instancedMesh>
      {/* Geodetic point of the Place de la Féchère: a three-sided mark on a pole */}
      <group position={[0, pole, 0]}>
        <mesh position={[0, 0.3, 0]} castShadow>
          <cylinderGeometry args={[0.014, 0.014, 0.6, 6]} />
          <meshBasicMaterial color={inks.label} />
        </mesh>
        <mesh position={[0, 0.66, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <coneGeometry args={[0.11, 0.18, 3]} />
          <meshBasicMaterial color={inks.label} />
        </mesh>
      </group>
      <Peloton review={review} steps={steps} story={story} field={field} inks={inks} />
    </>
  );
}

interface CastState {
  lap: Lap;
  size: number;
  sprint: boolean;
  seed: number;
  /** 0–1, eased toward 1 while its chapter is on screen and back to 0 after. */
  weight: number;
  /** Peloton clock time it rolled out. */
  start: number;
}

interface PelotonProps {
  review: YearReview;
  steps: StoryStep[];
  story: StoryStore;
  field: Heightfield;
  inks: SheetInks;
}

/**
 * The living figures. Every frame: decide which pelotons the chapter shows, ease each in or out,
 * then pose every rider (place on its lap, heading, pedal stroke, legs by IK) into five instanced
 * meshes. The loop keeps drawing while any rider is on the sheet.
 */
function Peloton({ review, steps, story, field, inks }: PelotonProps): React.ReactElement {
  const { invalidate } = useThree();
  const parts = useMemo(() => figureParts(), []);
  useEffect(() => () => disposeParts(parts), [parts]);

  // One lap per ride (its course, or out to its column and back), one per course, one round the Place.
  const laps = useMemo(() => {
    const clock = rideClock(review);
    const courses = new Map<string, Lap>();
    Object.values(review.routes).forEach((route) => courses.set(route.id, buildLap(route.path)));
    const rides = review.rides.map((ride, i) => {
      const course = ride.routeId ? courses.get(ride.routeId) : undefined;
      return course ?? clockLap(clock[i].angle, Math.hypot(clock[i].x - 50, clock[i].y - 50));
    });
    const mean = review.rides.length ? review.rides.reduce((sum, r) => sum + r.riders, 0) / review.rides.length : 12;
    return { rides, courses, place: placeLap(), clubSize: castSize(mean) };
  }, [review]);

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

    // Which pelotons this chapter shows.
    const { step, t } = story.get();
    const current = steps[Math.min(Math.max(step, 0), steps.length - 1)];
    const shot = sceneShot(review, steps, step, t);
    const wanted = new Map<string, Omit<CastState, 'weight' | 'start'>>();
    if (current?.kind === 'intro') {
      wanted.set('place', { lap: laps.place, size: laps.clubSize, sprint: false, seed: 7 });
    } else if (current?.kind === 'month') {
      review.rides.forEach((ride, i) => {
        // The three latest rides of the month keep their peloton; older ones have ridden home.
        if (ride.month === current.month && shot.revealed - i > 0 && shot.revealed - i < 3.5) {
          wanted.set(`r${i}`, { lap: laps.rides[i], size: castSize(ride.riders), sprint: false, seed: i + 11 });
        }
      });
    } else if (current?.kind === 'record' && shot.spot !== null) {
      const ride = review.rides[shot.spot];
      if (ride) wanted.set(`r${shot.spot}`, { lap: laps.rides[shot.spot], size: castSize(ride.riders), sprint: true, seed: shot.spot + 11 });
    } else if (current?.kind === 'routes') {
      (shot.highlight ?? []).forEach((id, k) => {
        const lap = laps.courses.get(id);
        if (lap) wanted.set(`c${id}`, { lap, size: 12, sprint: false, seed: 300 + k });
      });
    }
    wanted.forEach((cast, key) => {
      const had = live.casts.get(key);
      if (had) had.sprint = cast.sprint;
      else live.casts.set(key, { ...cast, weight: 0, start: now });
    });

    const ease = 1 - Math.exp(-dt * 4);
    const w = work.current;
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
      for (let j = 0; j < cast.size && n < CAPACITY; j++, n++) {
        const { row, lane } = formation(j, cast.size);
        const r = hash01(cast.seed, j);
        // The peloton breathes: each rider drifts a little along and across its slot.
        const along = SPEED * pace * (now - cast.start) + (rows - row) * ROW_GAP + 0.4 * Math.sin(now * 0.7 + r * 40);
        const s = sampleLap(cast.lap, along, w.sample);
        const across = lane * LANE + 0.1 * Math.sin(now * 0.5 + r * 25);
        const x = s.x - s.dy * across;
        const y = s.y + s.dx * across;
        const at = toWorld(x, y);
        w.position.set(at.x, heightAt(field, x, y), at.z);
        w.yaw.setFromAxisAngle(w.up, Math.atan2(-s.dy, s.dx));
        const phase = now * CADENCE * 2 * Math.PI * pace + r * 2 * Math.PI;
        // Out of the saddle on a record: the bike rocks under the rider.
        if (cast.sprint) w.yaw.multiply(w.roll.setFromAxisAngle(w.forward, 0.16 * Math.sin(phase)));
        const scale = FIGURE * grow;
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
      }, RIDER_FRAME_MS);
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
      camera={{ fov: 30, near: 0.5, far: 90, position: [0, 25, 0.01] }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      aria-hidden="true"
      tabIndex={-1}
    >
      <Sheet review={review} steps={steps} story={story} assets={assets} inks={inks} onReady={onReady} />
    </Canvas>
  );
}
