'use client';

/**
 * The 3D sheet of /annee/[year] as a 2.5D pixel-art diorama: the club's 32 km territory as a
 * relief model (real terrain, heights × 6), dressed with pixel trees along the woods and a church
 * and houses in every village, and on it the season as a clock: a ring around Blanmont, January
 * at the top, one red column per ride at its day of the year, as tall as its peloton. Columns
 * rise month by month as the reader scrolls, a small peloton of pixel riders inks each course,
 * and light, fog and trees turn with the seasons (bare in winter, rust in autumn, windows lit
 * when the days are short). Art direction: the Lemo Opuscar 2.5D pixel-art guide (low-resolution
 * render, palette ramps with a Bayer dither, tilt-shift depth of field, bloom, one key light and
 * one fog per set); camera: the video-shotcraft cards (see `year-review-story.ts`).
 * Decorative (`aria-hidden`): every fact is printed in the chapters beside it.
 *
 * One canvas, one loop: `frameloop="demand"`. Full rate while the camera travels or the story
 * moves, an 8 fps tick for the sprites' stepped animation otherwise, nothing while the stage is
 * off screen or the tab hidden. Loaded with `next/dynamic` only where WebGL works and motion is
 * allowed.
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
import territory from '@/app/data/territory.json';
import { loadSheetLayers, printBase, readInks, type ClockPrint, type SheetInks, type SheetLayers } from './sheet-texture';
import { buildRouteRibbon, buildSeasonRibbons, drawCount, type RibbonSurface } from './season-ribbons';
import type { StoryStore } from './story-store';
import { seasonLight, type SeasonLight } from './season-light';
import { buildPalette } from './pixel-palette';
import { PixelPipeline, type PostParams } from './pixel-post';
import { drawAtlas, tileUv, type SpriteName } from './pixel-sprites';
import { pixelTexture, spriteMaterials, spriteQuad } from './pixel-materials';
import { keepsClear, placeTrees, placeVillages, type Prop } from './set-dressing';

/** Sheet edge in scene units (= 32 km). */
const SHEET = 10;
/** Height of the highest point above the lowest, in scene units (164 m, exaggerated). */
const RELIEF = ((heightMeta.max - heightMeta.min) / 1000 / heightMeta.extentKm) * SHEET * RELIEF_EXAGGERATION;
const BASE_DEPTH = 0.32;
/** The sheet is printed small and sampled nearest: its texels are pixels too. */
const TEXTURE_SIZE = 1024;
/** Rows of pixels of the render, whatever the screen: the canvas is upscaled by a whole factor. */
const PIXEL_ROWS = 300;
/** Column footprint and height range, in scene units: the biggest peloton stands ~4 relief heights tall. */
const COLUMN_WIDTH = 0.12;
const COLUMN_MIN = 0.1;
const COLUMN_RANGE = 1.25;
/** Columns grow in steps, like a sprite changing pose, not in a smooth tween. */
const COLUMN_STEPS = 8;
const MONTH_LABELS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
/** Height of each sprite in scene units (tiles are square). */
const SPRITE_SIZE: Record<Prop['kind'], number> = { tree: 0.42, 'tree-b': 0.44, conifer: 0.46, house: 0.32, church: 0.46 };
const RIDER_SIZE = 0.4;
const FLAG_SIZE = 0.72;
/** Riders in the little peloton, and their spacing along the course (share of the course). */
const PELOTON = 3;
const PELOTON_GAP = 0.014;
/** Sun from the south-south-west, as over Brabant at midday. */
const SUN_AZIMUTH = -0.35;
/** Darkest swatch and sprite outline: a warm ink, never black. */
const WARM_INK = '#211913';
const HIGHLIGHT = '#fffaf0';
const EVERGREEN = '#46714b';
/** Fixed inks of the sprites, in the palette too so they keep their colours after the snap. */
const SPRITE_INKS = ['#b4563d', '#ece2cc', '#7f8a96', EVERGREEN, '#ffc46b', '#8a7560', '#e5b48e'];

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

/** Woods share around a sheet point (0–1), from the woods layer drawn small. */
function woodsCover(img: HTMLImageElement): (x: number, y: number) => number {
  const n = 160;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, 0, 0, n, n);
  const alpha = ctx.getImageData(0, 0, n, n).data;
  return (x, y) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor((x / 100) * n)));
    const j = Math.min(n - 1, Math.max(0, Math.floor((y / 100) * n)));
    return alpha[(j * n + i) * 4 + 3] / 255;
  };
}

interface SceneAssets {
  field: Heightfield;
  layers: SheetLayers;
  props: Prop[];
}

function useSceneAssets(onError: () => void): SceneAssets | null {
  const [assets, setAssets] = useState<SceneAssets | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([loadHeightfield(controller.signal), loadSheetLayers(TEXTURE_SIZE, controller.signal)])
      .then(([field, layers]) => {
        const woods = layers.images.find((l) => l.ink === '--map-woods');
        const trees = woods ? placeTrees(woodsCover(woods.img)) : [];
        setAssets({ field, layers, props: [...trees, ...placeVillages(territory.places)] });
      })
      .catch((error: unknown) => {
        if ((error as Error)?.name !== 'AbortError') onError();
      });
    return () => controller.abort();
  }, [onError]);
  return assets;
}

/** What the scene hands the pixel renderer every frame. */
interface FrameState {
  post: PostParams;
  palette: Array<[number, number, number]>;
  /** Palette key: the renderer re-uploads the swatches only when it changes. */
  paletteKey: string;
}

function newFrameState(): FrameState {
  return {
    post: {
      focus: 16,
      bandY: 0.5,
      bandHalf: 0.14,
      maxCoc: 1.8,
      bloom: 0.6,
      exposure: 1,
      lift: 0,
      vignette: 0.32,
      dither: 0.075,
      skyLow: new THREE.Color(),
      skyHigh: new THREE.Color(),
    },
    palette: [],
    paletteKey: '',
  };
}

/** A soft round glow for the practical lights (bloom needs something bright to grab). */
function glowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/** Summed sines, ±20 %: a lamp breathing, never a strobe. */
const flicker = (t: number, seed: number): number =>
  1 + 0.1 * Math.sin(t * 7.1 + seed) + 0.06 * Math.sin(t * 13.7 + seed * 2.3) + 0.04 * Math.sin(t * 23.3 + seed * 0.7);

interface SheetProps {
  review: YearReview;
  steps: StoryStep[];
  story: StoryStore;
  assets: SceneAssets;
  inks: SheetInks;
  theme: 'light' | 'dark';
  frame: FrameState;
  active: boolean;
  onReady: () => void;
}

/** Camera rig, relief, set dressing, the season clock and the courses; motion is damped toward the shot of the chapter. */
function Sheet({ review, steps, story, assets, inks, theme, frame, active, onReady }: SheetProps): React.ReactElement {
  const { camera, invalidate } = useThree();
  const { field, layers, props } = assets;

  const terrain = useMemo(() => buildTerrain(field), [field]);
  const skirt = useMemo(() => buildSkirt(field), [field]);
  const shadowTexture = useMemo(() => contactShadow(), []);
  const glow = useMemo(() => glowTexture(), []);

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

  // The sheet is printed once (again on a theme change), small, and sampled nearest.
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(printBase(layers, inks, { clock }));
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }, [layers, inks, clock]);

  const atlas = useMemo(() => {
    const drawn = drawAtlas({ route: inks.route, ink: WARM_INK });
    const color = pixelTexture(drawn.color);
    // Minified sprites keep their colours averaged rather than dropping pixels at random.
    color.minFilter = THREE.LinearFilter;
    const shine = pixelTexture(drawn.glow);
    return { color, shine, ...spriteMaterials(color, shine) };
  }, [inks.route]);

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

  // Set dressing: one instanced billboard per prop, standing on the relief.
  const dressing = useMemo(() => {
    const geometry = spriteQuad();
    const tiles = new THREE.InstancedBufferAttribute(new Float32Array(props.length * 2), 2);
    geometry.setAttribute('aTile', tiles);
    const mesh = new THREE.InstancedMesh(geometry, atlas.material, props.length);
    const m = new THREE.Matrix4();
    const white = new THREE.Color('#ffffff');
    props.forEach((prop, i) => {
      const w = toWorld(prop.x, prop.y);
      const size = SPRITE_SIZE[prop.kind] * prop.scale;
      m.makeScale(size, size, 1).setPosition(w.x, heightAt(field, prop.x, prop.y) - 0.01, w.z);
      mesh.setMatrixAt(i, m);
      const [u, v] = tileUv(prop.kind);
      tiles.setXY(i, u, v);
      mesh.setColorAt(i, white);
    });
    mesh.customDepthMaterial = atlas.depth;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return { mesh, geometry, tiles };
  }, [props, atlas, field]);

  // The animated sprites: the flag of the Place, then the riders. Own geometry, own tile attribute.
  const actors = useMemo(() => {
    const geometry = spriteQuad();
    const tiles = new THREE.InstancedBufferAttribute(new Float32Array((1 + PELOTON) * 2), 2);
    tiles.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aTile', tiles);
    const mesh = new THREE.InstancedMesh(geometry, atlas.material, 1 + PELOTON);
    mesh.customDepthMaterial = atlas.depth;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const white = new THREE.Color('#ffffff');
    for (let i = 0; i <= PELOTON; i++) mesh.setColorAt(i, white);
    return { mesh, geometry, tiles };
  }, [atlas]);

  // The practical lights: the lamp of the Place and the towns nearest Blanmont.
  const practicals = useMemo(() => {
    const towns = territory.places
      .filter((p) => p.kind === 'town' && keepsClear(p.x, p.y))
      .sort((a, b) => Math.hypot(a.x - 50, a.y - 50) - Math.hypot(b.x - 50, b.y - 50))
      .slice(0, 3);
    return [{ x: 50, y: 50, lift: FLAG_SIZE * 0.95, power: 1 }, ...towns.map((t) => ({ x: t.x, y: t.y, lift: 0.35, power: 1 }))].map(
      (p, i) => {
        const w = toWorld(p.x, p.y);
        return { ...p, wx: w.x, wz: w.z, ground: heightAt(field, p.x, p.y), seed: i * 1.7 };
      }
    );
  }, [field]);

  useEffect(
    () => () => {
      terrain.dispose();
      skirt.dispose();
      column.dispose();
      shadowTexture.dispose();
      glow.dispose();
    },
    [terrain, skirt, column, shadowTexture, glow]
  );
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(
    () => () => {
      atlas.color.dispose();
      atlas.shine.dispose();
      atlas.material.dispose();
      atlas.depth.dispose();
    },
    [atlas]
  );
  useEffect(
    () => () => {
      dressing.mesh.dispose();
      dressing.geometry.dispose();
    },
    [dressing]
  );
  useEffect(
    () => () => {
      actors.mesh.dispose();
      actors.geometry.dispose();
    },
    [actors]
  );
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
  const caps = useRef<THREE.InstancedMesh>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.HemisphereLight>(null);
  const lamps = useRef<Array<THREE.PointLight | null>>([]);
  const halos = useRef<Array<THREE.Sprite | null>>([]);
  const focusGroups = useRef<Map<string, THREE.Group>>(new Map());
  const rig = useRef<{ fx: number; fz: number; d: number; polar: number; az: number } | null>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const dressed = useRef('');
  const readySent = useRef(false);
  // The scene's own mutable objects (made by the memos above), reached by the loop through a ref.
  const live = useRef<{ frame: FrameState; atlas: typeof atlas; dressing: typeof dressing; actors: typeof actors } | null>(null);
  useEffect(() => {
    live.current = { frame, atlas, dressing, actors };
    // A new set of sprites (theme change) is tinted on the next frame.
    dressed.current = '';
  }, [frame, atlas, dressing, actors]);

  // Column inks: the month being told in route red, the months before a deeper red, and when a
  // record or the favourites are in focus, every other column fades back toward the paper.
  const palette = useMemo(() => {
    const route = new THREE.Color(inks.route);
    const paper = new THREE.Color(inks.paper);
    return {
      now: route,
      // Toward the warm ink, not the label: by night the label is pale and would bleach the reds.
      past: route.clone().lerp(new THREE.Color(WARM_INK), 0.3),
      faded: route.clone().lerp(paper, 0.62),
      cap: route.clone().lerp(new THREE.Color('#ffd9a0'), 0.35).multiplyScalar(3.2),
    };
  }, [inks]);
  const scratch = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      p: new THREE.Vector3(),
      s: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      zero: new THREE.Matrix4().makeScale(0, 0, 0),
    }),
    []
  );

  // Wake the loop whenever the reader scrolls the story, once more on a theme change, and at
  // 8 fps for the sprites' stepped frames while the stage is on screen.
  useEffect(() => story.subscribe(() => invalidate()), [story, invalidate]);
  useEffect(() => invalidate(), [texture, invalidate]);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => invalidate(), 125);
    return () => window.clearInterval(id);
  }, [active, invalidate]);

  /** One set per season: key and fill, fog and backdrop, the swatches, the trees, the lamps. */
  const applySet = (L: NonNullable<typeof live.current>, light: SeasonLight, distance: number, time: number): void => {
    const { frame: out, atlas: sprites, dressing: set } = L;
    if (sun.current) {
      sun.current.color.set(light.key);
      sun.current.intensity = light.keyIntensity;
      const el = light.elevation;
      sun.current.position.set(Math.sin(SUN_AZIMUTH) * Math.cos(el) * 12, Math.sin(el) * 12, Math.cos(SUN_AZIMUTH) * Math.cos(el) * 12);
    }
    if (fill.current) {
      fill.current.color.set(light.sky);
      fill.current.groundColor.set(light.ground);
      fill.current.intensity = light.fill;
    }
    const fog = fogRef.current;
    if (fog) {
      fog.color.set(light.fog);
      fog.near = distance * 0.8;
      fog.far = distance * 2.2;
    }
    out.post.skyLow.set(light.fog);
    out.post.skyHigh.set(light.sky);
    out.post.lift = theme === 'dark' ? 1.4 : 0;
    out.post.exposure = theme === 'dark' ? 1.3 : 0.92;
    sprites.material.emissiveIntensity = light.windows * (theme === 'dark' ? 1.3 : 2.4);

    // The swatches follow the set: its fog, its sky and its foliage join the map inks.
    const key = `${theme}|${light.fog}|${light.backdrop}|${light.foliage}|${light.sky}|${light.ground}`;
    if (key !== out.paletteKey) {
      out.paletteKey = key;
      out.palette = buildPalette(
        [
          inks.paper,
          inks['--map-woods'],
          inks['--map-lake'],
          inks['--map-water'],
          inks['--map-contour'],
          inks['--map-road-secondary'],
          inks.route,
          inks.label,
          light.fog,
          light.backdrop,
          light.foliage,
          light.sky,
          light.ground,
          ...SPRITE_INKS,
        ],
        theme === 'dark' ? '#120e0c' : WARM_INK,
        HIGHLIGHT
      );
    }

    // Trees: tinted with the season, bare in winter. Retinted only when the set changes.
    const bare = light.bare >= 0.5;
    const look = `${light.foliage}|${bare}`;
    if (look !== dressed.current) {
      dressed.current = look;
      const foliage = new THREE.Color(light.foliage);
      const evergreen = new THREE.Color(EVERGREEN);
      const stone = new THREE.Color('#ffffff');
      props.forEach((prop, i) => {
        const leafy = prop.kind === 'tree' || prop.kind === 'tree-b';
        const [u, v] = tileUv(leafy && bare ? 'bare' : prop.kind);
        set.tiles.setXY(i, u, v);
        set.mesh.setColorAt(i, leafy && !bare ? foliage : prop.kind === 'conifer' ? evergreen : stone);
      });
      set.tiles.needsUpdate = true;
      if (set.mesh.instanceColor) set.mesh.instanceColor.needsUpdate = true;
    }

    practicals.forEach((p, i) => {
      const level = light.windows * p.power * flicker(time, p.seed);
      const lamp = lamps.current[i];
      if (lamp) lamp.intensity = level * 0.9;
      const halo = halos.current[i];
      if (halo) {
        halo.visible = level > 0.05;
        halo.material.opacity = Math.min(1, level);
      }
    });
  };

  useFrame((state, delta) => {
    const L = live.current;
    if (!L) return;
    const { frame: out, actors: cast } = L;
    const { step, t } = story.get();
    const shot = sceneShot(review, steps, step, t);
    const current = steps[Math.min(Math.max(step, 0), steps.length - 1)];
    const telling = current?.kind === 'month' ? current.month : null;
    const time = state.clock.elapsedTime;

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

    // Columns rise one after the other, in steps, each over the length of one ride of the reveal;
    // the columns in the light carry a glowing cap.
    const mesh = columns.current;
    const capMesh = caps.current;
    if (mesh && capMesh) {
      marks.forEach((mark, i) => {
        const grow = Math.min(1, Math.max(0, shot.revealed - i));
        const eased = Math.round((1 - Math.pow(1 - grow, 3)) * COLUMN_STEPS) / COLUMN_STEPS;
        const ride = review.rides[i];
        const lit = focusing ? shot.spot === i || (ride.routeId !== null && focus.has(ride.routeId)) : telling === null || ride.month === telling;
        // A column not risen yet is collapsed to nothing, not left as a red fleck on the ring.
        if (eased <= 0) {
          mesh.setMatrixAt(i, scratch.zero);
          capMesh.setMatrixAt(i, scratch.zero);
          return;
        }
        const top = mark.height * eased;
        scratch.p.set(mark.x, mark.ground, mark.z);
        scratch.s.set(COLUMN_WIDTH, top, COLUMN_WIDTH);
        mesh.setMatrixAt(i, scratch.m.compose(scratch.p, scratch.q, scratch.s));
        mesh.setColorAt(i, lit ? palette.now : focusing ? palette.faded : palette.past);
        if (lit && (telling !== null || focusing)) {
          scratch.p.set(mark.x, mark.ground + top, mark.z);
          scratch.s.set(COLUMN_WIDTH * 1.3, 0.05, COLUMN_WIDTH * 1.3);
          capMesh.setMatrixAt(i, scratch.m.compose(scratch.p, scratch.q, scratch.s));
          capMesh.setColorAt(i, palette.cap);
        } else capMesh.setMatrixAt(i, scratch.zero);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      capMesh.instanceMatrix.needsUpdate = true;
      if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
    }

    // Distances are framed for the tall desktop stage; a square phone stage backs off as far, a portrait one further.
    const cam = camera as THREE.PerspectiveCamera;
    const fit = Math.max(1.45, 1.2 / (cam.aspect || 1));
    const goal = { ...toWorld(shot.focus.x, shot.focus.y), d: shot.distance * fit, polar: shot.polar, az: shot.azimuth };
    if (!rig.current) rig.current = { fx: goal.x, fz: goal.z, d: goal.d, polar: goal.polar, az: goal.az };
    const r = rig.current;
    // Frame-rate independent damping, quick enough that the flights keep their curve.
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * 4.5);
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
    camera.updateMatrixWorld();

    // Light, fog, palette and trees of the season on screen.
    applySet(L, seasonLight(shot.season, theme), r.d, time);

    // Tilt-shift: focus on the subject; the sharp band sits at its height on screen.
    scratch.a.set(r.fx, ty, r.fz);
    out.post.focus = camera.position.distanceTo(scratch.a);
    scratch.a.project(camera);
    out.post.bandY = Math.min(0.8, Math.max(0.2, scratch.a.y * 0.5 + 0.5));

    // The flag of the Place, two frames at 1.5 Hz.
    const [fu, fv] = tileUv(Math.floor(time * 3) % 2 === 0 ? 'flag-0' : 'flag-1');
    cast.tiles.setXY(0, fu, fv);
    scratch.m.makeScale(FLAG_SIZE, FLAG_SIZE, 1).setPosition(0, heightAt(field, 50, 50), 0);
    cast.mesh.setMatrixAt(0, scratch.m);

    // The peloton rides the tip of the course being inked, pedalling at 8 frames a second.
    const i = Math.floor(shot.revealed);
    const frac = shot.revealed - i;
    const ride = frac > 0.001 ? review.rides[i] : undefined;
    const route = ride?.routeId ? review.routes[ride.routeId] : undefined;
    for (let n = 0; n < PELOTON; n++) {
      const slot = n + 1;
      const at = frac - n * PELOTON_GAP;
      if (!route || route.path.length < 4 || at <= 0) {
        cast.mesh.setMatrixAt(slot, scratch.zero);
        continue;
      }
      const points = route.path.length / 2;
      const pi = Math.min(points - 2, Math.floor(at * (points - 1)));
      const clampPct = (v: number): number => Math.min(100, Math.max(0, v));
      const px = clampPct(route.path[pi * 2]);
      const py = clampPct(route.path[pi * 2 + 1]);
      const qx = clampPct(route.path[pi * 2 + 2]);
      const qy = clampPct(route.path[pi * 2 + 3]);
      const w = toWorld(px, py);
      const wq = toWorld(qx, qy);
      const h = heightAt(field, px, py);
      // Facing: which way the course runs on screen.
      scratch.a.set(w.x, h, w.z).project(camera);
      scratch.b.set(wq.x, heightAt(field, qx, qy), wq.z).project(camera);
      const side = scratch.b.x >= scratch.a.x ? 'r' : 'l';
      const pedal = (Math.floor(time * 8) + n) % 4;
      const [u, v] = tileUv(`rider-${side}-${pedal}` as SpriteName);
      cast.tiles.setXY(slot, u, v);
      scratch.m.makeScale(RIDER_SIZE, RIDER_SIZE, 1).setPosition(w.x, h, w.z);
      cast.mesh.setMatrixAt(slot, scratch.m);
    }
    cast.tiles.needsUpdate = true;
    cast.mesh.instanceMatrix.needsUpdate = true;

    const moving =
      Math.abs(goal.x - r.fx) + Math.abs(goal.z - r.fz) + Math.abs(goal.d - r.d) > 0.002 ||
      Math.abs(goal.polar - r.polar) + Math.abs(goal.az - r.az) > 0.0005;
    if (moving) invalidate();
    if (!readySent.current) {
      readySent.current = true;
      onReady();
    }
  });

  const haloColor = useMemo(() => new THREE.Color(1.8, 1.2, 0.65), []);
  // Translucent ribbons: no depth writes, drawn after the relief, nudged toward the camera.
  const ribbon = { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  return (
    <>
      <fog ref={fogRef} attach="fog" args={['#ffffff', 10, 40]} />
      <hemisphereLight ref={fill} args={['#ffffff', inks.paper, 1.4]} />
      <directionalLight
        ref={sun}
        position={[-4, 9, 8]}
        intensity={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-left={-7.5}
        shadow-camera-right={7.5}
        shadow-camera-top={7.5}
        shadow-camera-bottom={-7.5}
        shadow-camera-near={1}
        shadow-camera-far={30}
      />
      <mesh geometry={terrain} receiveShadow>
        <meshLambertMaterial map={texture} />
      </mesh>
      <mesh geometry={skirt}>
        <meshLambertMaterial color={inks['--map-contour']} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.35, -BASE_DEPTH - 0.01, 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SHEET * 1.55, SHEET * 1.55]} />
        <meshBasicMaterial map={shadowTexture} transparent depthWrite={false} opacity={0.5} fog={false} />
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
      <instancedMesh ref={columns} args={[column, undefined, marks.length]} castShadow receiveShadow frustumCulled={false}>
        <meshLambertMaterial color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={caps} args={[column, undefined, marks.length]} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" fog={false} />
      </instancedMesh>
      <primitive object={dressing.mesh} />
      <primitive object={actors.mesh} />
      {practicals.map((p, i) => (
        <group key={i} position={[p.wx, p.ground + p.lift, p.wz]}>
          <pointLight
            ref={(light) => {
              lamps.current[i] = light;
            }}
            color="#ffb45a"
            intensity={0}
            distance={2.4}
            decay={2}
          />
          <sprite
            ref={(sprite) => {
              halos.current[i] = sprite;
            }}
            scale={[0.32, 0.32, 1]}
          >
            <spriteMaterial map={glow} color={haloColor} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
          </sprite>
        </group>
      ))}
    </>
  );
}

/** Takes over drawing: the scene at pixel resolution through the pixel pipeline. */
function PixelRenderer({ frame }: { frame: FrameState }): null {
  const { gl, scene, camera } = useThree();
  const pipeline = useMemo(() => new PixelPipeline(), []);
  const buffer = useMemo(() => new THREE.Vector2(), []);
  const uploaded = useRef('');
  useEffect(() => () => pipeline.dispose(), [pipeline]);
  useFrame(() => {
    gl.getDrawingBufferSize(buffer);
    pipeline.setSize(buffer.x, buffer.y);
    if (uploaded.current !== frame.paletteKey) {
      uploaded.current = frame.paletteKey;
      pipeline.setPalette(frame.palette);
    }
    pipeline.render(gl, scene, camera as THREE.PerspectiveCamera, frame.post);
  }, 1);
  return null;
}

/**
 * Canvas pixel ratio for a whole number of screen pixels per art pixel, about PIXEL_ROWS rows
 * whatever the screen. Measured on the stage (the canvas fills it), kept in sync on resize.
 */
function usePixelRatio(): number {
  const [ratio, setRatio] = useState(0.5);
  useEffect(() => {
    const measure = (): void => {
      const stage = document.querySelector('[data-scene]');
      const height = stage?.getBoundingClientRect().height ?? window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      const scale = Math.max(2, Math.round((height * dpr) / PIXEL_ROWS));
      setRatio(dpr / scale);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return ratio;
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
  const frame = useMemo(() => newFrameState(), []);
  const dpr = usePixelRatio();

  if (!assets) return null;
  return (
    <Canvas
      flat
      shadows="percentage"
      frameloop={active ? 'demand' : 'never'}
      dpr={dpr}
      // Pixel art: no MSAA, and the browser upscales the small canvas without smoothing.
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      style={{ imageRendering: 'pixelated' }}
      camera={{ fov: 30, near: 0.5, far: 90, position: [0, 25, 0.01] }}
      aria-hidden="true"
      tabIndex={-1}
    >
      <Sheet review={review} steps={steps} story={story} assets={assets} inks={inks} theme={theme} frame={frame} active={active} onReady={onReady} />
      <PixelRenderer frame={frame} />
    </Canvas>
  );
}
