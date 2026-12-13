'use client';

/**
 * The 3D sheet of /annee/[year]: the club's 32 km territory as a relief model (real terrain,
 * heights exaggerated), the printed map draped over it, and the season's rides drawn month by month as
 * the reader scrolls. Decorative (`aria-hidden`): every fact is printed in the chapters beside it.
 *
 * One canvas, one loop: `frameloop="demand"`, so a frame is drawn only while the camera is still
 * travelling or the story moved; nothing runs while the reader is idle, the tab is hidden or the
 * stage is off screen. Loaded with `next/dynamic` only where WebGL works and motion is allowed.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { YearReview } from '@/app/lib/year-review';
import { RELIEF_EXAGGERATION, sceneShot, type StoryStep } from '@/app/lib/year-review-story';
import heightMeta from '@/app/data/territory-height.json';
import { loadSheetLayers, printBase, readInks, type SheetInks, type SheetLayers } from './sheet-texture';
import { buildRouteRibbon, buildSeasonRibbons, drawCount, type RibbonSurface } from './season-ribbons';
import type { StoryStore } from './story-store';

/** Sheet edge in scene units (= 32 km). */
const SHEET = 10;
/** Height of the highest point above the lowest, in scene units (164 m, exaggerated). */
const RELIEF = ((heightMeta.max - heightMeta.min) / 1000 / heightMeta.extentKm) * SHEET * RELIEF_EXAGGERATION;
const BASE_DEPTH = 0.32;
const TEXTURE_SIZE = 2048;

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

interface SceneAssets {
  field: Heightfield;
  layers: SheetLayers;
}

function useSceneAssets(onError: () => void): SceneAssets | null {
  const [assets, setAssets] = useState<SceneAssets | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([loadHeightfield(controller.signal), loadSheetLayers(TEXTURE_SIZE, controller.signal)])
      .then(([field, layers]) => setAssets({ field, layers }))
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

/** Camera rig, relief and the season's ribbons; all motion is damped toward the shot of the current chapter. */
function Sheet({ review, steps, story, assets, inks, onReady }: SheetProps): React.ReactElement {
  const { camera, invalidate } = useThree();
  const { field, layers } = assets;

  const terrain = useMemo(() => buildTerrain(field), [field]);
  const skirt = useMemo(() => buildSkirt(field), [field]);

  // The printed sheet is uploaded once (again only on a theme change); the rides are geometry.
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(printBase(layers, inks));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [layers, inks]);

  const surface = useMemo<RibbonSurface>(
    () => ({ heightAt: (x, y) => heightAt(field, x, y), toWorld, sheet: SHEET }),
    [field]
  );
  const season = useMemo(() => buildSeasonRibbons(review, surface, 0.03), [review, surface]);
  const seasonHalo = useMemo(() => buildSeasonRibbons(review, surface, 0.06), [review, surface]);
  const focusRoutes = useMemo(
    () =>
      Object.values(review.routes).map((route) => ({
        id: route.id,
        line: buildRouteRibbon(route.path, surface, 0.055),
        halo: buildRouteRibbon(route.path, surface, 0.1),
      })),
    [review, surface]
  );

  useEffect(
    () => () => {
      terrain.dispose();
      skirt.dispose();
    },
    [terrain, skirt]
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
  const focusGroups = useRef<Map<string, THREE.Group>>(new Map());
  const rig = useRef<{ fx: number; fz: number; d: number; polar: number; az: number } | null>(null);
  const tip = useRef<THREE.Mesh>(null);
  const readySent = useRef(false);

  // Wake the loop whenever the reader scrolls the story, and once more on a theme change.
  useEffect(() => story.subscribe(() => invalidate()), [story, invalidate]);
  useEffect(() => invalidate(), [texture, invalidate]);

  useFrame((_, delta) => {
    const { step, t } = story.get();
    const shot = sceneShot(review, steps, step, t);

    // Season inked so far: a draw range on the ride ribbons, the courses in focus reprinted on top.
    const count = drawCount(season, shot.revealed);
    seasonMesh.current?.geometry.setDrawRange(0, count);
    haloMesh.current?.geometry.setDrawRange(0, count);
    if (seasonInk.current) seasonInk.current.opacity = shot.highlight ? 0.16 : 0.42;
    if (haloInk.current) haloInk.current.opacity = shot.highlight ? 0.35 : 0.75;
    const focus = new Set(shot.highlight ?? []);
    focusGroups.current.forEach((group, id) => {
      group.visible = focus.has(id);
    });

    // Distances are framed for a landscape stage; a portrait phone backs off to keep the width.
    const aspect = (camera as THREE.PerspectiveCamera).aspect || 1;
    const fit = Math.max(1, 1.15 / aspect);
    const goal = { ...toWorld(shot.focus.x, shot.focus.y), d: shot.distance * fit, polar: shot.polar, az: shot.azimuth };
    if (!rig.current) rig.current = { fx: goal.x, fz: goal.z, d: goal.d, polar: goal.polar, az: goal.az };
    const r = rig.current;
    // Frame-rate independent damping: same travel at 30 and 120 fps.
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * 2.6);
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

    // The marker rides the tip of the course being inked.
    if (tip.current) {
      const i = Math.floor(shot.revealed);
      const frac = shot.revealed - i;
      const ride = frac > 0.001 ? review.rides[i] : undefined;
      const route = ride?.routeId ? review.routes[ride.routeId] : undefined;
      tip.current.visible = !!route;
      if (route) {
        const points = route.path.length / 2;
        const p = Math.min(points - 1, Math.floor(frac * (points - 1)));
        const x = route.path[p * 2];
        const y = route.path[p * 2 + 1];
        const w = toWorld(x, y);
        tip.current.position.set(w.x, heightAt(field, x, y) + 0.06, w.z);
      }
    }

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
      <hemisphereLight args={['#ffffff', inks.paper, 1.35]} />
      <directionalLight position={[-6, 9, -5]} intensity={1.5} />
      <mesh geometry={terrain}>
        <meshStandardMaterial map={texture} roughness={1} metalness={0} />
      </mesh>
      <mesh geometry={skirt}>
        <meshStandardMaterial color={inks['--map-contour']} roughness={1} side={THREE.DoubleSide} />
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
      {/* Geodetic point of the Place de la Féchère: a three-sided mark on a pole */}
      <group position={[0, pole, 0]}>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.44, 6]} />
          <meshBasicMaterial color={inks.route} />
        </mesh>
        <mesh position={[0, 0.5, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.1, 0.16, 3]} />
          <meshBasicMaterial color={inks.route} />
        </mesh>
      </group>
      <mesh ref={tip} visible={false}>
        <sphereGeometry args={[0.07, 16, 12]} />
        <meshBasicMaterial color={inks.route} />
      </mesh>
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
      frameloop={active ? 'demand' : 'never'}
      // DPR capped below 2 and no MSAA on dense screens: their pixels already smooth the edges.
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: window.devicePixelRatio < 1.5, powerPreference: 'high-performance' }}
      camera={{ fov: 32, near: 0.1, far: 80, position: [0, 18, 0.01] }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      aria-hidden="true"
      tabIndex={-1}
    >
      <Sheet review={review} steps={steps} story={story} assets={assets} inks={inks} onReady={onReady} />
    </Canvas>
  );
}
