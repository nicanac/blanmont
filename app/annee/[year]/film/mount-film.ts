/**
 * Mounts « Le film de l'année » in an element and paints any instant of it with `seek(t)`.
 * No framework and no clock: what is on screen is a function of `t` alone, so the page plays it
 * and `scripts/year-film-video.ts` renders the same film frame by frame.
 *
 * Without WebGL 2 the lettering plays over the season's courses drawn once, flat.
 */
import { MAX_GRAINS, grainUnit, type YearFilmData } from '@/app/lib/year-film';
import { direct, lensOf, layoutFor, type Stage } from './direction';
import { createGlScene, type GlScene } from './gl-scene';
import { FILM_INKS } from './inks';
import { figure, lettering } from './lettering';

export interface FilmHandle {
  /** Film length in seconds. */
  duration: number;
  /** Paint the film at `t` seconds. */
  seek(t: number): void;
  /** Fit the drawing to the element (CSS px) and the screen's density. */
  resize(width: number, height: number, dpr: number): void;
  /** A finger or a mouse pushes the points aside; stage units, strength 0–1. */
  point(x: number, y: number, strength: number): void;
  /** Resolves when the map files are in. The film can be painted before that. */
  ready: Promise<void>;
  destroy(): void;
}

export interface FilmOptions {
  /** End on the day sheet (the page's day theme) or stay by night. */
  endOnDay?: boolean;
  phone?: boolean;
  /** Folder of the map files. */
  assets?: string;
}

function webgl(canvas: HTMLCanvasElement, options: Parameters<typeof createGlScene>[1]): GlScene | null {
  try {
    return createGlScene(canvas, options);
  } catch {
    // A driver that refuses a shader: the flat drawing takes over.
    return null;
  }
}

export function mountFilm(root: HTMLElement, data: YearFilmData, { endOnDay = true, phone = false, assets = '/carte' }: FilmOptions = {}): FilmHandle {
  const direction = direct(data, endOnDay);
  const { timeline } = direction;
  const maxGrains = phone ? MAX_GRAINS.phone : MAX_GRAINS.desktop;
  const text = lettering(data, timeline, grainUnit(data.totals.pelotonKm, maxGrains));

  root.innerHTML =
    '<div data-frame class="group/film absolute inset-0 overflow-hidden bg-night font-sans [container-type:size]">' +
    `<canvas data-canvas class="absolute inset-0 size-full"></canvas>${text.html}</div>`;
  const frame = root.firstElementChild as HTMLElement;
  text.bind(frame);

  const family = getComputedStyle(frame).fontFamily || 'sans-serif';
  const options = { data, direction, maxGrains, assets, layerSize: phone ? 1024 : 2048, family, figures: figure(data.totals.pelotonKm) };
  let canvas = frame.querySelector('canvas') as HTMLCanvasElement;
  let scene = webgl(canvas, options);
  let stage: Stage = { aspect: 16 / 9, px: 1080, dpr: 1 };
  let layout = scene?.layout ?? layoutFor(stage.aspect, data, 5);
  let lastT = 0;
  let pointer = { x: 0, y: 0, strength: 0 };
  let gone = false;

  /** The season's courses in one flat print, for a browser without WebGL 2. */
  const flat = (): void => {
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    const scale = Math.min(w, h) / 90;
    ctx.fillStyle = FILM_INKS.night.ground[1];
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = FILM_INKS.red[1];
    ctx.lineWidth = Math.max(1, stage.dpr);
    ctx.globalAlpha = 0.6;
    for (const { points } of direction.courses) {
      ctx.beginPath();
      for (let i = 0; i < points.length; i += 2) ctx.lineTo(w / 2 + points[i] * scale, h / 2 + points[i + 1] * scale);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  const seek = (tIn: number): void => {
    if (gone) return;
    const t = Math.min(Math.max(tIn, 0), timeline.duration);
    lastT = t;
    const state = direction.at(t, stage.aspect, scene?.lift);
    const lens = scene ? scene.draw(state, pointer) : lensOf(state.eye, state.target, stage.aspect);
    // The flat print stays by night, and its lettering with it.
    frame.dataset.day = String(Boolean(scene) && state.day);
    text.paint(scene ? state : { ...state, map: 0 }, lens, layout, stage.aspect);
  };

  const fit = (): void => {
    canvas.width = Math.max(1, Math.round(stage.px * stage.aspect));
    canvas.height = Math.max(1, stage.px);
    scene?.resize(stage);
    layout = scene?.layout ?? layoutFor(stage.aspect, data, 5);
    frame.dataset.narrow = String(layout.narrow);
    if (!scene) flat();
  };

  // A phone may take the graphics card back in the background: draw again when it returns.
  const watch = (): void => {
    canvas.addEventListener('webglcontextlost', (e) => {
      if (gone) return;
      e.preventDefault();
      const next = document.createElement('canvas');
      next.className = canvas.className;
      canvas.replaceWith(next);
      canvas = next;
      scene = webgl(canvas, options);
      fit();
      watch();
      void scene?.ready.then(() => seek(lastT));
      seek(lastT);
    }, { once: true });
  };
  if (scene) watch();

  fit();
  seek(0);

  return {
    duration: timeline.duration,
    seek,
    resize(width, height, dpr) {
      stage = { aspect: width / Math.max(1, height), px: Math.round(height * dpr), dpr };
      fit();
      seek(lastT);
    },
    point(x, y, strength) {
      pointer = { x, y, strength };
    },
    ready: (scene?.ready ?? Promise.resolve()).then(() => seek(lastT)),
    destroy() {
      gone = true;
      scene?.destroy();
      root.innerHTML = '';
    },
  };
}
