/**
 * The film's picture, drawn by the graphics card (WebGL 2, no library): the ground of the two
 * sheets, the relief of the territory, the country's lines beyond it, and the points.
 * `draw(state)` paints one instant and keeps nothing from the previous one.
 */
import territoryHeight from '@/app/data/territory-height.json';
import { COURSE_SAMPLES, buildGrains, type Grains, type YearFilmData } from '@/app/lib/year-film';
import { FOV_TAN, layoutFor, lensOf, wipeRadiusKm, type Direction, type FilmState, type Lens, type Stage, type StageLayout } from './direction';
import { FILM_INKS, rgb } from './inks';
import * as glsl from './shaders';
import { figuresShape, heartShape, type InkShape } from './shapes';

/** Height of a storey of 100 m of climb on the map, km. */
const STOREY_KM = 0.68;
/** Points each rider of the biggest peloton trails. */
const TRAIL = 220;
/** Opacity of the pale print the figures leave behind. */
const GHOST = 0.24;
const HEIGHT_SIZE = 257;

export interface GlScene {
  grains: Grains;
  layout: StageLayout;
  /** Km above the ground plane, before exaggeration; 0 until the relief is loaded. */
  lift(x: number, z: number): number;
  resize(stage: Stage): void;
  draw(state: FilmState, pointer: { x: number; y: number; strength: number }): Lens;
  /** Resolves once the relief and the map layers are in, or have failed (the film plays without them). */
  ready: Promise<void>;
  destroy(): void;
}

export interface GlSceneOptions {
  data: YearFilmData;
  direction: Direction;
  maxGrains: number;
  /** Folder of the map files (`public/carte`). */
  assets: string;
  /** Size of the map-layer texture. */
  layerSize: number;
  /** Computed font family of the page (Archivo). */
  family: string;
  figures: string;
}

type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };

function compile(gl: WebGL2RenderingContext, vert: string, frag: string): Program {
  const program = gl.createProgram() as WebGLProgram;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ] as const) {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'program');
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at: (name) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
      return cache.get(name) ?? null;
    },
  };
}

function floatTexture(gl: WebGL2RenderingContext, w: number, h: number, channels: 1 | 4, values: Float32Array): WebGLTexture {
  const texture = gl.createTexture() as WebGLTexture;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  if (channels === 1) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, values);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, values);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  return texture;
}

/** The courses as a texture: one row per ride, x/z in km and the direction across the road. */
function coursePixels(direction: Direction): Float32Array {
  const { courses } = direction;
  const out = new Float32Array(COURSE_SAMPLES * Math.max(1, courses.length) * 4);
  courses.forEach(({ points }, r) => {
    for (let i = 0; i < COURSE_SAMPLES; i++) {
      const a = Math.max(0, i - 2);
      const b = Math.min(COURSE_SAMPLES - 1, i + 2);
      const dx = points[2 * b] - points[2 * a];
      const dz = points[2 * b + 1] - points[2 * a + 1];
      const l = Math.hypot(dx, dz) || 1;
      out.set([points[2 * i], points[2 * i + 1], -dz / l, dx / l], 4 * (r * COURSE_SAMPLES + i));
    }
  });
  return out;
}

/** What the shaders know of each ride: 4 texels of 4 values. */
function ridePixels(data: YearFilmData, direction: Direction): Float32Array {
  const n = data.rides.length;
  const out = new Float32Array(16 * Math.max(1, n));
  const rank = new Array<number>(n).fill(0);
  data.rides
    .map((r, i) => [r.distance, i] as const)
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .forEach(([, i], k) => (rank[i] = k));
  const favourite = new Map(data.favourites.slice(0, 5).map((f, i) => [f.course, i]));
  const times = new Map<number, number>();
  data.rides.forEach((ride, i) => {
    let nth = 0;
    if (ride.course !== null) {
      nth = times.get(ride.course) ?? 0;
      times.set(ride.course, nth + 1);
    }
    const { points } = direction.courses[i];
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let k = 0; k < points.length; k += 2) {
      x0 = Math.min(x0, points[k]);
      x1 = Math.max(x1, points[k]);
      z0 = Math.min(z0, points[k + 1]);
      z1 = Math.max(z1, points[k + 1]);
    }
    const slot = ride.course === null ? -1 : (favourite.get(ride.course) ?? -1);
    const half = Math.max(0.5, Math.hypot(x1 - x0, z1 - z0) / 2);
    out.set([direction.timeline.rideStarts[i], ride.riders, ride.distance, ride.elevation, i, rank[i], slot, nth, (x0 + x1) / 2, (z0 + z1) / 2, 1 / half, 0], 16 * i);
  });
  return out;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}

/** Metres above the lowest point, softened (the file has half-metre steps) and level at the edge. */
async function loadRelief(assets: string): Promise<Float32Array<ArrayBuffer>> {
  const img = await loadImage(`${assets}/relief-height.png`);
  const n = HEIGHT_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d');
  ctx.drawImage(img, 0, 0, n, n);
  const px = ctx.getImageData(0, 0, n, n).data;
  let from = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) from[i] = (px[4 * i] / 255) * (territoryHeight.max - territoryHeight.min);
  const kernel = [1, 4, 6, 4, 1];
  for (let pass = 0; pass < 2; pass++) {
    for (const [sx, sy] of [
      [1, 0],
      [0, 1],
    ]) {
      const to = new Float32Array(n * n);
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          let v = 0;
          for (let k = -2; k <= 2; k++) {
            const xx = Math.min(n - 1, Math.max(0, x + k * sx));
            const yy = Math.min(n - 1, Math.max(0, y + k * sy));
            v += kernel[k + 2] * from[yy * n + xx];
          }
          to[y * n + x] = v / 16;
        }
      }
      from = to;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x / (n - 1) - 0.5, y / (n - 1) - 0.5) * 32;
      const k = Math.min(1, Math.max(0, (15.8 - d) / 5));
      from[y * n + x] *= k * k * (3 - 2 * k);
    }
  }
  return from;
}

/** Woods, water and roads of the sheet, one per colour channel. */
async function loadLayers(assets: string, size: number): Promise<HTMLCanvasElement> {
  const files: Array<[string, string]> = [
    ['woods', '#ff0000'],
    ['lakes', '#00ff00'],
    ['water', '#00ff00'],
    ['roads-major', '#0000ff'],
    ['roads-primary', '#0000ff'],
    ['roads-secondary', '#0000ff'],
  ];
  const images = await Promise.all(files.map(([name]) => loadImage(`${assets}/${name}.svg`)));
  const make = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return [canvas, canvas.getContext('2d') as CanvasRenderingContext2D];
  };
  const [out, main] = make();
  main.fillStyle = '#000000';
  main.fillRect(0, 0, size, size);
  main.globalCompositeOperation = 'lighter';
  const [layer, ink] = make();
  images.forEach((img, i) => {
    ink.globalCompositeOperation = 'source-over';
    ink.clearRect(0, 0, size, size);
    ink.drawImage(img, 0, 0, size, size);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = files[i][1];
    ink.fillRect(0, 0, size, size);
    main.drawImage(layer, 0, 0);
  });
  return out;
}

/** Rivers, motorways and the border within 90 km of Blanmont, as line segments [x, z, kind]. */
async function loadCountry(assets: string): Promise<Float32Array> {
  const res = await fetch(`${assets}/belgium.json`);
  if (!res.ok) throw new Error('belgium.json');
  const country = (await res.json()) as { rivers: number[][]; motorways: number[][]; border: number[][]; coast: number[][] };
  const out: number[] = [];
  const add = (lines: number[][], kind: number): void => {
    for (const line of lines) {
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [x0, z0, x1, z1] = [line[i], line[i + 1], line[i + 2], line[i + 3]].map((v) => (v - 50) * 0.32);
        if (Math.min(Math.hypot(x0, z0), Math.hypot(x1, z1)) > 120) continue;
        out.push(x0, z0, kind, x1, z1, kind);
      }
    }
  };
  add(country.rivers, 0);
  add(country.motorways, 1);
  add([...country.border, ...country.coast], 2);
  return new Float32Array(out);
}

export function createGlScene(canvas: HTMLCanvasElement, options: GlSceneOptions): GlScene | null {
  const { data, direction, assets } = options;
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    gl = null;
  }
  if (!gl || typeof gl.texImage2D !== 'function') return null;
  const g = gl;
  // Points are placed from textures in the vertex shader; every WebGL 2 device in use has room.
  if (g.getParameter(g.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 3 || g.getParameter(g.MAX_TEXTURE_SIZE) < 2048) return null;

  const programs = {
    ground: compile(g, glsl.GROUND_VERT, glsl.GROUND_FRAG),
    relief: compile(g, glsl.RELIEF_VERT, glsl.RELIEF_FRAG),
    lines: compile(g, glsl.LINES_VERT, glsl.LINES_FRAG),
    grain: compile(g, glsl.GRAIN_VERT, glsl.GRAIN_FRAG),
    pack: compile(g, glsl.PACK_VERT, glsl.GRAIN_FRAG),
  };

  const grains = buildGrains(data, options.maxGrains);
  const figures: InkShape = figuresShape(options.figures, options.family, grains.count) ?? { points: new Float32Array(grains.count * 2), aspect: 5, fill: 0.5 };
  const heart: InkShape = heartShape(grains.count) ?? { points: new Float32Array(grains.count * 2), aspect: 1, fill: 0.3 };

  const buffer = (values: Float32Array): WebGLBuffer => {
    const b = g.createBuffer() as WebGLBuffer;
    g.bindBuffer(g.ARRAY_BUFFER, b);
    g.bufferData(g.ARRAY_BUFFER, values, g.STATIC_DRAW);
    return b;
  };

  // Points.
  const shapes = new Float32Array(grains.count * 4);
  for (let i = 0; i < grains.count; i++) {
    shapes[4 * i] = figures.points[2 * i];
    shapes[4 * i + 1] = figures.points[2 * i + 1];
    shapes[4 * i + 2] = heart.points[2 * i];
    shapes[4 * i + 3] = heart.points[2 * i + 1];
  }
  const grainVao = g.createVertexArray();
  g.bindVertexArray(grainVao);
  [grains.ride, shapes].forEach((values, i) => {
    buffer(values);
    g.enableVertexAttribArray(i);
    g.vertexAttribPointer(i, 4, g.FLOAT, false, 0, 0);
  });

  // Relief mesh, denser than the eye needs on desktop, half on phones.
  const cells = options.layerSize > 1024 ? 224 : 144;
  const grid = new Float32Array((cells + 1) * (cells + 1) * 2);
  const index = new Uint32Array(cells * cells * 6);
  for (let y = 0, k = 0; y <= cells; y++) {
    for (let x = 0; x <= cells; x++, k += 2) {
      grid[k] = (x / cells - 0.5) * 32;
      grid[k + 1] = (y / cells - 0.5) * 32;
    }
  }
  for (let y = 0, k = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++, k += 6) {
      const a = y * (cells + 1) + x;
      index.set([a, a + cells + 1, a + 1, a + 1, a + cells + 1, a + cells + 2], k);
    }
  }
  const reliefVao = g.createVertexArray();
  g.bindVertexArray(reliefVao);
  buffer(grid);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, index, g.STATIC_DRAW);

  const linesVao = g.createVertexArray();
  let lineCount = 0;
  const emptyVao = g.createVertexArray();
  g.bindVertexArray(null);

  const rows = Math.max(1, data.rides.length);
  const courseTexture = floatTexture(g, COURSE_SAMPLES, rows, 4, coursePixels(direction));
  const rideTexture = floatTexture(g, 4, rows, 4, ridePixels(data, direction));
  let heights = new Float32Array(HEIGHT_SIZE * HEIGHT_SIZE);
  let heightTexture = floatTexture(g, HEIGHT_SIZE, HEIGHT_SIZE, 1, heights);
  const layerTexture = g.createTexture() as WebGLTexture;
  g.bindTexture(g.TEXTURE_2D, layerTexture);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

  let gone = false;
  const ready = Promise.all([
    loadRelief(assets).then((h) => {
      if (gone) return;
      heights = h;
      g.deleteTexture(heightTexture);
      heightTexture = floatTexture(g, HEIGHT_SIZE, HEIGHT_SIZE, 1, h);
    }),
    loadLayers(assets, options.layerSize).then((sheet) => {
      if (gone) return;
      g.bindTexture(g.TEXTURE_2D, layerTexture);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, sheet);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      const aniso = g.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }),
    loadCountry(assets).then((values) => {
      if (gone) return;
      g.bindVertexArray(linesVao);
      buffer(values);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
      g.bindVertexArray(null);
      lineCount = values.length / 3;
    }),
  ].map((p) => p.catch(() => undefined))).then(() => undefined);

  const lift = (x: number, z: number): number => {
    const gx = Math.min(255.999, Math.max(0, (x / 32 + 0.5) * 256));
    const gz = Math.min(255.999, Math.max(0, (z / 32 + 0.5) * 256));
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const fx = gx - i;
    const fz = gz - j;
    const at = (a: number, b: number): number => heights[b * HEIGHT_SIZE + a];
    return ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz) / 1000;
  };

  const pair = (key: keyof typeof FILM_INKS.night): Float32Array => new Float32Array([...rgb(FILM_INKS.night[key][1]), ...rgb(FILM_INKS.day[key][1])]);
  const inks = {
    uGround: pair('ground'),
    uContour: pair('contour'),
    uContourIndex: pair('contourIndex'),
    uWoods: pair('woods'),
    uWater: pair('water'),
    uRoad: pair('road'),
    uGridInk: pair('water'),
  };
  const letter = pair('letter');

  let stage: Stage = { aspect: 16 / 9, px: 1080, dpr: 1 };
  let layout = layoutFor(stage.aspect, data, figures.aspect);
  let sizes = { figures: 2, dock: 1.5, bars: 1.5, squares: 1.5, heart: 2 };
  /** Opacity of one point of the pale print, so its overlapping points add up to `GHOST`. */
  let ghostPoint = 0.16;

  function resize(next: Stage): void {
    stage = next;
    layout = layoutFor(stage.aspect, data, figures.aspect);
    const half = stage.px / 2;
    const n = Math.max(1, grains.count);
    // A point as wide as its share of the ink, so a shape reads as ink and still as points.
    const spread = (area: number, k: number): number => Math.min(7 * stage.dpr, Math.max(1, Math.sqrt((area * half * half) / n) * k));
    const meanBar = data.rides.reduce((s, r) => s + r.distance, 0) * layout.bars.perKm * layout.bars.row * 0.72;
    sizes = {
      figures: spread(layout.figures.scale ** 2 * figures.aspect * figures.fill, 1.2),
      dock: spread(layout.dock.scale ** 2 * figures.aspect * figures.fill, 1.05),
      bars: spread(meanBar, 1.15),
      squares: spread(layout.squares.side ** 2 * data.totals.attendances, 1.25),
      heart: spread((layout.heart.scale ** 2 / heart.aspect) * heart.fill, 1.4),
    };
    const overlap = (n * sizes.dock ** 2) / Math.max(1, layout.dock.scale ** 2 * figures.aspect * figures.fill * half * half);
    ghostPoint = 1 - Math.pow(1 - GHOST, 1 / Math.max(0.5, overlap));
  }

  function draw(s: FilmState, pointer: { x: number; y: number; strength: number }): Lens {
    const lens = lensOf(s.eye, s.target, stage.aspect);
    g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.disable(g.BLEND);
    g.enable(g.DEPTH_TEST);
    g.depthMask(true);

    const eyeDistance = Math.hypot(s.eye[0] - s.target[0], s.eye[1] - s.target[1], s.eye[2] - s.target[2]);
    const horizon = Math.max(60, eyeDistance * 2.2);
    const wipeRadius = s.wipeOnStage ? Math.pow(s.wipe, 1.5) * (Math.hypot(stage.aspect, 1 + Math.abs(layout.heart.y)) + 0.1) : wipeRadiusKm(s.wipe);
    const bind = (unit: number, texture: WebGLTexture, p: Program, name: string): void => {
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(g.TEXTURE_2D, texture);
      g.uniform1i(p.at(name), unit);
    };
    const start = (p: Program): void => {
      g.useProgram(p.program);
      g.uniformMatrix4fv(p.at('uView'), false, lens.view);
      g.uniformMatrix4fv(p.at('uProj'), false, lens.proj);
      g.uniform4f(p.at('uMap'), s.map, s.developed, horizon, 0);
      g.uniform4f(p.at('uWipe'), wipeRadius, s.wipeOnStage ? 0.02 : Math.max(0.15, wipeRadius * 0.03), s.wipeOnStage ? 1 : 0, layout.heart.y);
      g.uniform2f(p.at('uSheets'), s.sheets[0], s.sheets[1]);
      g.uniform2f(p.at('uStage'), stage.aspect, stage.px);
      g.uniform1f(p.at('uRelief'), s.relief);
      g.uniform1f(p.at('uT'), s.t);
      for (const [name, values] of Object.entries(inks)) {
        const at = p.at(name);
        if (at) g.uniform3fv(at, values);
      }
    };

    // Ground, then the territory while the map is on the table.
    start(programs.ground);
    g.uniformMatrix4fv(programs.ground.at('uInvViewProj'), false, lens.inverse);
    g.uniform3f(programs.ground.at('uEye'), ...s.eye);
    g.depthMask(false);
    g.bindVertexArray(emptyVao);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.depthMask(true);
    if (s.map > 0.001 && s.developed > 0) {
      start(programs.relief);
      bind(0, heightTexture, programs.relief, 'uHeight');
      bind(1, layerTexture, programs.relief, 'uLayers');
      g.bindVertexArray(reliefVao);
      g.drawElements(g.TRIANGLES, index.length, g.UNSIGNED_INT, 0);
      if (lineCount > 0) {
        g.enable(g.BLEND);
        g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
        g.depthMask(false);
        start(programs.lines);
        bind(0, heightTexture, programs.lines, 'uHeight');
        g.bindVertexArray(linesVao);
        g.drawArrays(g.LINES, 0, lineCount);
      }
    }

    // Points.
    g.enable(g.BLEND);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    const p = programs.grain;
    start(p);
    bind(0, heightTexture, p, 'uHeight');
    bind(1, courseTexture, p, 'uCourses');
    bind(2, rideTexture, p, 'uRides');
    const L = layout;
    const day = s.day ? 3 : 0;
    const mixBox = (a: number, b: number): number => a + (b - a) * s.dock;
    const { dpr } = stage;
    const close = s.pack > 0 || s.focus >= 0 ? Math.min(1, Math.max(0, (14 - eyeDistance) / 10)) : 0;
    g.uniform1f(p.at('uTan'), FOV_TAN);
    g.uniform4f(p.at('uBox'), mixBox(L.figures.x, L.dock.x), mixBox(L.figures.y, L.dock.y), mixBox(L.figures.scale, L.dock.scale), mixBox(sizes.figures, sizes.dock));
    g.uniform1f(p.at('uBurst'), s.burst);
    g.uniform1f(p.at('uDotPx'), Math.min(stage.px * 0.05, stage.px * stage.aspect * 0.08) * (1 + 0.7 * s.pulse));
    g.uniform4f(p.at('uMapDot'), 0.05 - 0.022 * close, 1.35 * dpr, 5 * dpr, 0.013 + 0.012 * close);
    g.uniform4f(p.at('uMorph'), s.bars, s.squares, s.favourites, s.heart);
    g.uniform4f(p.at('uFocus'), s.focus, s.fade, s.climbs, STOREY_KM);
    g.uniform4f(p.at('uBars'), L.bars.left, L.bars.top, L.bars.perKm, L.bars.row);
    g.uniform4f(p.at('uSquares'), L.squares.left, L.squares.base, L.squares.step, L.squares.rows);
    g.uniform4f(p.at('uSquares2'), L.squares.side, L.squares.step, L.squares.perRow, L.squares.rowHeight);
    const favs = new Float32Array(20);
    L.favourites.slice(0, 5).forEach((f, i) => favs.set([f.x, f.y, f.r, s.turn + i * 0.5], 4 * i));
    g.uniform4fv(p.at('uFavs'), favs);
    g.uniform4f(p.at('uHeart'), L.heart.x, L.heart.y, L.heart.scale * (1 + 0.075 * s.beat), s.heartTurn);
    g.uniform1f(p.at('uShock'), s.shock < 0 ? 99 : s.shock);
    g.uniform4f(p.at('uSizes'), sizes.bars, sizes.squares, 1.5 * dpr, sizes.heart);
    g.uniform4f(p.at('uPointer'), pointer.x, pointer.y, L.narrow ? 0.2 : 0.17, pointer.strength);
    g.uniform3f(p.at('uRed'), ...rgb(FILM_INKS.red[1]));
    g.uniform3f(p.at('uGreen'), ...rgb(FILM_INKS.green[1]));
    g.uniform3f(p.at('uSpark'), letter[day], letter[day + 1], letter[day + 2]);
    g.bindVertexArray(grainVao);
    // The figures leave a pale print behind once their points have gone to the map.
    if (s.ghost > 0) {
      g.uniform1f(p.at('uGhost'), s.ghost * ghostPoint);
      g.drawArrays(g.POINTS, 0, grains.count);
    }
    g.uniform1f(p.at('uGhost'), 0);
    g.drawArrays(g.POINTS, 0, grains.count);

    if (s.pack > 0 && s.focus >= 0) {
      const ride = data.rides[s.focus];
      start(programs.pack);
      bind(0, heightTexture, programs.pack, 'uHeight');
      bind(1, courseTexture, programs.pack, 'uCourses');
      g.uniform4f(programs.pack.at('uPack'), s.focus, s.packAt, Math.max(1, ride.distance), ride.riders);
      g.uniform4f(programs.pack.at('uPack2'), stage.px, FOV_TAN, s.pack, TRAIL);
      g.uniform3f(programs.pack.at('uRed'), ...rgb(FILM_INKS.red[1]));
      g.uniform3f(programs.pack.at('uSpark'), letter[day], letter[day + 1], letter[day + 2]);
      g.bindVertexArray(emptyVao);
      g.drawArrays(g.POINTS, 0, ride.riders * (TRAIL + 1));
    }
    g.bindVertexArray(null);
    g.depthMask(true);
    return lens;
  }

  return {
    grains,
    get layout() {
      return layout;
    },
    lift,
    resize,
    draw,
    ready,
    destroy() {
      gone = true;
      g.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
