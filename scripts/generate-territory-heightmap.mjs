#!/usr/bin/env node
/**
 * Generates the relief heightmap of the "Feuille de Blanmont" territory, used by the 3D sheet
 * of the year-in-review page (/annee/[year]): the same 32 km square as the SVG map layers
 * (scripts/generate-territory-map.mjs), sampled on a regular grid.
 *
 * Source: AWS Terrain Tiles (Terrarium encoding, zoom 12; SRTM / EU-DEM via Mapzen), fetched once.
 *
 * Outputs (committed):
 *  - public/carte/relief-height.png   SIZE x SIZE 8-bit greyscale, black = lowest, white = highest
 *                                     point of the sheet; row 0 = north edge, column 0 = west edge.
 *  - app/data/territory-height.json   { size, extentKm, min, max } in metres, to turn grey back into height.
 *
 * Usage: NODE_USE_ENV_PROXY=1 node scripts/generate-territory-heightmap.mjs [--refresh]
 *   Raw tiles are cached in scripts/.cache/ (gitignored, shared with the map generator).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, 'scripts', '.cache');
const OUT_PNG = path.join(ROOT, 'public', 'carte', 'relief-height.png');
const OUT_JSON = path.join(ROOT, 'app', 'data', 'territory-height.json');
const REFRESH = process.argv.includes('--refresh');
const USER_AGENT = 'cc-blanmont-site/1.0 (territory heightmap generator)';

const territory = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'data', 'territory.json'), 'utf8'));
const CENTER = territory.center;
const HALF_KM = territory.extentKm / 2;
/** Samples per edge: 125 m apart over 32 km, plenty for a sheet a few hundred pixels wide. */
const SIZE = 257;
const TILE_ZOOM = 12;

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON = 111.32 * Math.cos((CENTER.lat * Math.PI) / 180);

const lonToTileX = (lon) => ((lon + 180) / 360) * 2 ** TILE_ZOOM;
const latToTileY = (lat) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** TILE_ZOOM;
};

/** Terrarium tile → elevation in metres per pixel. */
async function decodeTile(buffer) {
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const elevation = new Float32Array(info.width * info.height);
  for (let k = 0; k < elevation.length; k++) {
    const r = data[k * 3];
    const g = data[k * 3 + 1];
    const b = data[k * 3 + 2];
    elevation[k] = r * 256 + g + b / 256 - 32768;
  }
  return { width: info.width, elevation };
}

async function loadTile(tx, ty) {
  const cacheFile = path.join(CACHE_DIR, `terrarium-${TILE_ZOOM}-${tx}-${ty}.png`);
  if (!REFRESH && fs.existsSync(cacheFile)) return decodeTile(fs.readFileSync(cacheFile));
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${TILE_ZOOM}/${tx}/${ty}.png`;
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`Tile ${tx}/${ty} failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(cacheFile, buf);
  return decodeTile(buf);
}

async function main() {
  const south = CENTER.lat - HALF_KM / KM_PER_DEG_LAT;
  const north = CENTER.lat + HALF_KM / KM_PER_DEG_LAT;
  const west = CENTER.lon - HALF_KM / KM_PER_DEG_LON;
  const east = CENTER.lon + HALF_KM / KM_PER_DEG_LON;
  const x0 = Math.floor(lonToTileX(west));
  const x1 = Math.floor(lonToTileX(east));
  const y0 = Math.floor(latToTileY(north));
  const y1 = Math.floor(latToTileY(south));

  const tiles = new Map();
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) tiles.set(`${tx},${ty}`, await loadTile(tx, ty));
  }

  const at = (X, Y) => {
    const tile = tiles.get(`${Math.floor(X / 256)},${Math.floor(Y / 256)}`);
    return tile ? tile.elevation[(Y % 256) * tile.width + (X % 256)] : 0;
  };
  // Bilinear sample at a lat/lon, like the contour generator.
  const sample = (lat, lon) => {
    const gx = lonToTileX(lon) * 256 - 0.5;
    const gy = latToTileY(lat) * 256 - 0.5;
    const px = Math.floor(gx);
    const py = Math.floor(gy);
    const fx = gx - px;
    const fy = gy - py;
    return (
      at(px, py) * (1 - fx) * (1 - fy) +
      at(px + 1, py) * fx * (1 - fy) +
      at(px, py + 1) * (1 - fx) * fy +
      at(px + 1, py + 1) * fx * fy
    );
  };

  const heights = new Float32Array(SIZE * SIZE);
  const step = (HALF_KM * 2) / (SIZE - 1);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const xKm = -HALF_KM + i * step;
      const yKm = -HALF_KM + j * step;
      heights[j * SIZE + i] = sample(CENTER.lat - yKm / KM_PER_DEG_LAT, CENTER.lon + xKm / KM_PER_DEG_LON);
    }
  }

  let min = Infinity;
  let max = -Infinity;
  for (const h of heights) {
    if (h < min) min = h;
    if (h > max) max = h;
  }
  const grey = Buffer.alloc(SIZE * SIZE);
  for (let k = 0; k < heights.length; k++) grey[k] = Math.round(((heights[k] - min) / (max - min)) * 255);

  await sharp(grey, { raw: { width: SIZE, height: SIZE, channels: 1 } })
    .png({ compressionLevel: 9 })
    .toFile(OUT_PNG);
  const meta = {
    size: SIZE,
    extentKm: territory.extentKm,
    min: Math.round(min),
    max: Math.round(max),
    source: 'AWS Terrain Tiles (Terrarium, zoom 12): SRTM / EU-DEM via Mapzen',
  };
  fs.writeFileSync(OUT_JSON, `${JSON.stringify(meta, null, 2)}\n`);
  console.log(`relief-height.png ${SIZE}x${SIZE}, ${meta.min}–${meta.max} m`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
