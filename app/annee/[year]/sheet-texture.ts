/**
 * Prints the territory sheet into a canvas for the 3D relief of /annee/[year]: the same SVG ink
 * layers as `TerritoryMap`, each tinted with its `--map-*` token, so the sheet reprints by night.
 * The rides are ribbons of their own (season-ribbons.ts). Browser only.
 */

/**
 * Layer files in print order, the map ink each one takes and how strongly it is printed. The
 * hillshade carries the relief, so the plain contours are printed light and the small roads are
 * left out: at the distances the camera flies, they only read as noise.
 */
const LAYERS: Array<[file: string, ink: string, alpha: number]> = [
  ['woods', '--map-woods', 1],
  ['lakes', '--map-lake', 1],
  ['relief', '--map-contour', 0.5],
  ['relief-index', '--map-contour-index', 0.8],
  ['water', '--map-water', 1],
  ['roads-secondary', '--map-road-secondary', 1],
  ['rail', '--map-rail', 0.7],
];

export interface SheetInks {
  paper: string;
  route: string;
  label: string;
  [variable: string]: string;
}

/** Map inks as the stylesheet resolves them right now (day or night sheet). */
export function readInks(el: Element = document.documentElement): SheetInks {
  const css = getComputedStyle(el);
  const read = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  const inks: SheetInks = {
    paper: read('--map-paper', '#fbfbf8'),
    route: read('--color-brand-vif', '#e03e3e'),
    label: read('--map-label', '#16181b'),
  };
  for (const [, ink] of LAYERS) inks[ink] = read(ink, '#999999');
  return inks;
}

/** SVG layer → image rasterised at `size` (the files carry a viewBox only, so give them a size). */
async function loadLayer(file: string, size: number, signal: AbortSignal): Promise<HTMLImageElement> {
  const res = await fetch(`/carte/${file}.svg`, { signal });
  if (!res.ok) throw new Error(`layer ${file}: ${res.status}`);
  const text = (await res.text()).replace('<svg ', `<svg width="${size}" height="${size}" `);
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // The decoded bitmap stays usable once the URL is revoked.
    URL.revokeObjectURL(url);
  }
}

export interface SheetLayers {
  size: number;
  images: Array<{ ink: string; alpha: number; img: HTMLImageElement }>;
}

export async function loadSheetLayers(size: number, signal: AbortSignal): Promise<SheetLayers> {
  const images = await Promise.all(
    LAYERS.map(async ([file, ink, alpha]) => ({ ink, alpha, img: await loadLayer(file, size, signal) }))
  );
  return { size, images };
}

/** The season clock printed on the sheet: a ring, a tick at each month start and the month names. */
export interface ClockPrint {
  /** Radius in % of the sheet edge. */
  radius: number;
  /** Month starts (radians clockwise from the top) and their short names. */
  months: Array<{ angle: number; mid: number; label: string; peak: boolean }>;
}

/** The narrow display face the page already loaded, for the month names. */
function narrowFont(): string {
  const probe = document.createElement('span');
  probe.className = 'font-narrow';
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily || 'sans-serif';
  probe.remove();
  return family;
}

function printClock(ctx: CanvasRenderingContext2D, size: number, clock: ClockPrint, inks: SheetInks): void {
  const c = size / 2;
  const r = (clock.radius / 100) * size;
  const at = (angle: number, radius: number): [number, number] => [c + radius * Math.sin(angle), c - radius * Math.cos(angle)];
  ctx.save();
  // A paper band under the ring so the columns stand on a clean track.
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = inks.paper;
  ctx.lineWidth = size * 0.03;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = inks.label;
  ctx.lineWidth = Math.max(1.5, size / 900);
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.stroke();
  for (const m of clock.months) {
    const [x0, y0] = at(m.angle, r - size * 0.018);
    const [x1, y1] = at(m.angle, r + size * 0.018);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(size * 0.026)}px ${narrowFont()}`;
  ctx.lineJoin = 'round';
  for (const m of clock.months) {
    const [x, y] = at(m.mid, r + size * 0.045);
    ctx.lineWidth = size * 0.006;
    ctx.strokeStyle = inks.paper;
    ctx.strokeText(m.label, x, y);
    ctx.fillStyle = m.peak ? inks.route : inks.label;
    ctx.fillText(m.label, x, y);
  }
  ctx.restore();
}

/**
 * Hillshade of the relief (light from the north-west, like the printed IGN sheets): shadows in
 * ink and lit slopes in white, as a transparent layer drawn over the paper. `heights` are in
 * world units on a `size` × `size` grid, `cell` = grid spacing in the same units.
 */
export function hillshade(heights: Float32Array, size: number, cell: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  // Light: azimuth 315° (north-west), 40° above the horizon. x = east, z = south, y = up.
  const alt = (40 * Math.PI) / 180;
  const lx = -Math.cos(alt) * Math.SQRT1_2;
  const lz = -Math.cos(alt) * Math.SQRT1_2;
  const ly = Math.sin(alt);
  const flat = ly;
  const h = (i: number, j: number): number =>
    heights[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const dx = (h(i + 1, j) - h(i - 1, j)) / (2 * cell);
      const dz = (h(i, j + 1) - h(i, j - 1)) / (2 * cell);
      const len = Math.hypot(dx, 1, dz);
      const shade = (-dx * lx + ly - dz * lz) / len;
      const k = (j * size + i) * 4;
      if (shade < flat) {
        image.data[k] = 40;
        image.data[k + 1] = 30;
        image.data[k + 2] = 20;
        image.data[k + 3] = Math.min(48, ((flat - shade) / flat) * 95);
      } else {
        image.data[k] = 255;
        image.data[k + 1] = 255;
        image.data[k + 2] = 255;
        image.data[k + 3] = Math.min(22, ((shade - flat) / (1 - flat)) * 80);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export interface PrintOptions {
  hillshade?: CanvasImageSource;
  clock?: ClockPrint;
}

/** The base sheet (paper + tinted layers) in a canvas of its own, reprinted only on a theme change. */
export function printBase(layers: SheetLayers, inks: SheetInks, options: PrintOptions = {}): HTMLCanvasElement {
  const { size } = layers;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = inks.paper;
  ctx.fillRect(0, 0, size, size);

  const scratch = document.createElement('canvas');
  scratch.width = size;
  scratch.height = size;
  const s = scratch.getContext('2d')!;
  layers.images.forEach(({ ink, alpha, img }, index) => {
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, size, size);
    s.drawImage(img, 0, 0, size, size);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = inks[ink];
    s.fillRect(0, 0, size, size);
    ctx.globalAlpha = alpha;
    ctx.drawImage(scratch, 0, 0);
    ctx.globalAlpha = 1;
    // The relief shading goes over the woods and lakes, under every line.
    if (index === 1 && options.hillshade) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(options.hillshade, 0, 0, size, size);
    }
  });
  scratch.width = 0;
  if (options.clock) printClock(ctx, size, options.clock, inks);
  return canvas;
}
