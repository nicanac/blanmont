/**
 * Prints the territory sheet into a canvas for the 3D relief of /annee/[year]: the same SVG ink
 * layers as `TerritoryMap`, each tinted with its `--map-*` token, so the sheet reprints by night.
 * The rides are ribbons of their own (season-ribbons.ts). Browser only.
 */

/** Layer files in print order and the map ink each one takes. */
const LAYERS: Array<[file: string, ink: string]> = [
  ['woods', '--map-woods'],
  ['lakes', '--map-lake'],
  ['relief', '--map-contour'],
  ['relief-index', '--map-contour-index'],
  ['water', '--map-water'],
  ['roads-tertiary', '--map-road-tertiary'],
  ['roads-secondary', '--map-road-secondary'],
  ['rail', '--map-rail'],
];

export interface SheetInks {
  paper: string;
  route: string;
  [variable: string]: string;
}

/** Map inks as the stylesheet resolves them right now (day or night sheet). */
export function readInks(el: Element = document.documentElement): SheetInks {
  const css = getComputedStyle(el);
  const read = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  const inks: SheetInks = {
    paper: read('--map-paper', '#fbfbf8'),
    route: read('--color-brand-vif', '#e03e3e'),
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
  images: Array<{ ink: string; img: HTMLImageElement }>;
}

export async function loadSheetLayers(size: number, signal: AbortSignal): Promise<SheetLayers> {
  const images = await Promise.all(
    LAYERS.map(async ([file, ink]) => ({ ink, img: await loadLayer(file, size, signal) }))
  );
  return { size, images };
}

/** The base sheet (paper + tinted layers) in a canvas of its own, reprinted only on a theme change. */
export function printBase(layers: SheetLayers, inks: SheetInks, target?: HTMLCanvasElement): HTMLCanvasElement {
  const { size } = layers;
  const canvas = target ?? document.createElement('canvas');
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
  for (const { ink, img } of layers.images) {
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, size, size);
    s.drawImage(img, 0, 0, size, size);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = inks[ink];
    s.fillRect(0, 0, size, size);
    ctx.drawImage(scratch, 0, 0);
  }
  scratch.width = 0;
  return canvas;
}
