/**
 * The country sheet under the 32 km "Feuille de Blanmont": Belgium and its borders, provinces,
 * coast, main rivers and motorways (public/carte/belgium.json, generated from OpenStreetMap by
 * scripts/generate-belgium-map.mjs), printed into a canvas in the same `--map-*` inks as the
 * sheet, so the two read as one map and reprint by night. Browser only.
 */
import type { SheetInks } from './sheet-texture';
import type { CountryCity } from './transit';

export interface CountryMap {
  credits: string;
  /** Extent of the country sheet, sheet % (the 32 km sheet is 0–100 on both axes). */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  /** Every line below is a flat [x, y, x, y, …] list in sheet %. */
  /** Belgium, territorial waters included. */
  land: number[][];
  /** Dry land along the North Sea: the mainland and the islands. */
  coast: number[][];
  border: number[][];
  provinces: number[][];
  rivers: number[][];
  motorways: number[][];
  cities: CountryCity[];
}

export async function loadCountry(signal: AbortSignal): Promise<CountryMap> {
  const res = await fetch('/carte/belgium.json', { signal });
  if (!res.ok) throw new Error(`country map: ${res.status}`);
  return (await res.json()) as CountryMap;
}

/**
 * Texture width of the country sheet, px: about 75 m a pixel across Belgium on a desktop, half
 * that on a phone (whose narrow stage never shows more, and whose GPU memory is the tighter).
 */
const textureWidth = (): number => (window.innerWidth < 900 ? 2048 : 4096);

/** Prints the country sheet; `px` is the canvas size of 1 sheet %. */
export function printCountry(map: CountryMap, inks: SheetInks): { canvas: HTMLCanvasElement; px: number } {
  const { x0, y0, x1, y1 } = map.bounds;
  const width = textureWidth();
  const px = width / (x1 - x0);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((y1 - y0) * px);
  const ctx = canvas.getContext('2d')!;
  const path = (lines: number[][], closed: boolean): Path2D => {
    const p = new Path2D();
    for (const l of lines) {
      for (let i = 0; i + 1 < l.length; i += 2) {
        const x = (l[i] - x0) * px;
        const y = (l[i + 1] - y0) * px;
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      if (closed) p.closePath();
    }
    return p;
  };
  // Stroke widths are given for the 4096 px print.
  const k = width / 4096;
  const stroke = (lines: number[][], ink: string, lineWidth: number, alpha: number, dash: number[] = []): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1, lineWidth * k);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash(dash.map((d) => d * k));
    ctx.stroke(path(lines, false));
    ctx.restore();
  };

  // The North Sea first, then dry land over it: the neighbouring countries the paper a shade
  // darker, Belgium the paper itself (its boundary runs out to sea, so it is cut by the coast).
  ctx.fillStyle = inks.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = inks['--map-lake'] ?? '#bcd6ea';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
  const dry = path(map.coast, true);
  ctx.fillStyle = inks.paper;
  ctx.fill(dry, 'nonzero');
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = inks.label;
  ctx.fill(dry, 'nonzero');
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.clip(dry, 'nonzero');
  ctx.fillStyle = inks.paper;
  ctx.fill(path(map.land, true), 'evenodd');
  ctx.restore();

  stroke(map.provinces, inks.label, 1.6, 0.2, [10, 7]);
  stroke(map.motorways, inks['--map-road-secondary'] ?? '#c8c0b4', 2.2, 0.5);
  stroke(map.rivers, inks['--map-water'] ?? '#8fb5d6', 2.6, 0.95);
  stroke(map.border, inks.label, 3.4, 0.5);
  return { canvas, px };
}

/** Fades the outer `share` of a canvas to transparent, so an inset melts into the sheet under it. */
export function featherEdges(canvas: HTMLCanvasElement, share: number): HTMLCanvasElement {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const across = ctx.createLinearGradient(0, 0, w, 0);
  across.addColorStop(0, 'rgba(0,0,0,0)');
  across.addColorStop(share, 'rgba(0,0,0,1)');
  across.addColorStop(1 - share, 'rgba(0,0,0,1)');
  across.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, w, h);
  const down = ctx.createLinearGradient(0, 0, 0, h);
  down.addColorStop(0, 'rgba(0,0,0,0)');
  down.addColorStop(share, 'rgba(0,0,0,1)');
  down.addColorStop(1 - share, 'rgba(0,0,0,1)');
  down.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = down;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  return canvas;
}
