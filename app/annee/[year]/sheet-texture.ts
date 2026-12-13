/**
 * Prints the territory sheet into a canvas for the 3D sheet of /annee/[year]: the same SVG ink
 * layers as `TerritoryMap`, each tinted with its `--map-*` token, so the sheet reprints by night.
 * The courses are lines of their own (transit.ts). Browser only.
 */

/** Layer files in print order and the map ink each one takes (the small roads are left out: at
 * the distances the camera flies, they only read as noise). */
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

/** The base sheet (paper + tinted layers) in a canvas of its own, reprinted only on a theme change. */
export function printBase(layers: SheetLayers, inks: SheetInks): HTMLCanvasElement {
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
  layers.images.forEach(({ ink, alpha, img }) => {
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, size, size);
    s.drawImage(img, 0, 0, size, size);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = inks[ink];
    s.fillRect(0, 0, size, size);
    ctx.globalAlpha = alpha;
    ctx.drawImage(scratch, 0, 0);
    ctx.globalAlpha = 1;
  });
  scratch.width = 0;
  return canvas;
}

/**
 * How strongly each layer prints under the transit lines: water in full (rivers are the one
 * landmark a transit map keeps), the rest a faint ground so the lines carry the sheet.
 */
const SCHEMATIC: Record<string, number> = {
  '--map-woods': 0.32,
  '--map-lake': 1,
  '--map-contour': 0,
  '--map-contour-index': 0.12,
  '--map-water': 1,
  '--map-road-secondary': 0.2,
  '--map-rail': 0.28,
};

/** The sheet as the ground of a transit map: paper, water, faint woods, roads and rail. */
export function printSchematic(layers: SheetLayers, inks: SheetInks): HTMLCanvasElement {
  const faint: SheetLayers = {
    size: layers.size,
    images: layers.images
      .map((layer) => ({ ...layer, alpha: SCHEMATIC[layer.ink] ?? 0 }))
      .filter((layer) => layer.alpha > 0),
  };
  return printBase(faint, inks);
}
