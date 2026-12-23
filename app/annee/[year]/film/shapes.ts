/**
 * Shapes the points take, read from ink: the season's total set in Archivo and the club's Heart
 * Line mark are drawn once on a small canvas, then every point gets a place in the ink.
 */
import { prng } from '@/app/lib/year-film';

export interface InkShape {
  /** Flat [x, y, …], y up. The ink's own height (figures) or width (heart) is 1, centred on 0. */
  points: Float32Array;
  /** Width / height of the ink. */
  aspect: number;
  /** Share of the ink's box that is inked. */
  fill: number;
}

/** The Heart Line mark (`HeartLineMark`, variant pulse-heart), 24 × 24. */
const HEART_PATHS = [
  'M2 9.5a5.5 5.5 0 0 1 9.591-3.676a.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
  'M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27',
];

/**
 * `count` places spread evenly over the inked pixels. `inOrder`: from left to right, so points
 * taken in order empty the figures like a gauge; otherwise shuffled.
 */
function readInk(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, inOrder: boolean, unitOf: 'width' | 'height'): InkShape | null {
  const { data } = ctx.getImageData(0, 0, w, h);
  const inked: number[] = [];
  let x0 = w;
  let x1 = 0;
  let y0 = h;
  let y1 = 0;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (data[4 * (y * w + x) + 3] < 128) continue;
      inked.push(y * w + x);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x + 1);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y + 1);
    }
  }
  if (inked.length === 0) return null;
  const random = prng(23);
  const bw = x1 - x0;
  const bh = y1 - y0;
  const unit = unitOf === 'width' ? bw : bh;
  const points = new Float32Array(count * 2);
  const order = Array.from({ length: count }, (_, i) => i);
  if (!inOrder) {
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  for (let i = 0; i < count; i++) {
    const at = inked[Math.min(inked.length - 1, Math.floor(((i + random()) / count) * inked.length))];
    const k = order[i];
    points[2 * k] = ((at % w) + random() - x0 - bw / 2) / unit;
    points[2 * k + 1] = -(Math.floor(at / w) + random() - y0 - bh / 2) / unit;
  }
  return { points, aspect: bw / bh, fill: inked.length / (bw * bh) };
}

function canvas2d(w: number, h: number): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true });
}

/** The season's total in the display cut of the page's own face (wide, extra bold). */
export function figuresShape(text: string, family: string, count: number): InkShape | null {
  const ctx = canvas2d(2048, 420);
  if (!ctx) return null;
  // The size that fits the canvas, whatever the number of figures.
  let size = 340;
  const font = (px: number): string => `800 expanded ${px}px ${family}`;
  ctx.font = font(size);
  size = Math.min(size, (size * 1960) / Math.max(1, ctx.measureText(text).width));
  ctx.font = font(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 1024, 210);
  return readInk(ctx, 2048, 420, count, true, 'height');
}

export function heartShape(count: number): InkShape | null {
  const size = 720;
  const ctx = canvas2d(size, size);
  if (!ctx || typeof Path2D === 'undefined') return null;
  ctx.scale(size / 24, size / 24);
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const d of HEART_PATHS) ctx.stroke(new Path2D(d));
  return readInk(ctx, size, size, count, false, 'width');
}
