#!/usr/bin/env node
/**
 * Generates the country sheet of /annee/[year]: Belgium around the "Feuille de Blanmont", so the
 * camera can pull out from Blanmont to the whole country and no course leaves the map.
 *
 * Source (fetched once, output committed): OpenStreetMap via the Overpass API (ODbL) — national
 * border, provinces, coastline, main rivers, motorways, cities.
 *
 * Output: public/carte/belgium.json, every line as a flat [x, y, x, y, …] list in sheet % (the
 * same projection as `projectToSheet`: % of the 32 km sheet edge from its top-left corner, so
 * values run far outside 0–100), simplified to about 60 m and rounded to 0.1 % (32 m).
 *
 * Usage: node scripts/generate-belgium-map.mjs [--refresh]
 *   Raw downloads are cached in scripts/.cache/ (gitignored) unless --refresh is passed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, 'scripts', '.cache');
const OUT = path.join(ROOT, 'public', 'carte', 'belgium.json');
const REFRESH = process.argv.includes('--refresh');
const USER_AGENT = 'cc-blanmont-site/1.0 (country map generator)';

const territory = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'data', 'territory.json'), 'utf8'));
const CENTER = territory.center;
const EXTENT_KM = territory.extentKm;
const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON = 111.32 * Math.cos((CENTER.lat * Math.PI) / 180);

/** Belgium with a margin, so the sheet runs a little past every border. */
const BBOX = { south: 49.35, west: 2.35, north: 51.65, east: 6.6 };
/** Douglas–Peucker tolerance, sheet % (0.19 % ≈ 60 m). */
const TOLERANCE = 0.19;

/** Same projection as `projectToSheet` in app/components/carte/territory.ts. */
function project(lat, lon) {
  const xKm = (lon - CENTER.lon) * KM_PER_DEG_LON;
  const yKm = (CENTER.lat - lat) * KM_PER_DEG_LAT;
  const half = EXTENT_KM / 2;
  return [((xKm + half) / EXTENT_KM) * 100, ((yKm + half) / EXTENT_KM) * 100];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(name, body) {
  const file = path.join(CACHE_DIR, `belgium-${name}.json`);
  if (!REFRESH && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const query = `[out:json][timeout:300];${body}`;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  for (let attempt = 1; attempt <= 9; attempt++) {
    const endpoint = endpoints[(attempt - 1) % endpoints.length];
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(query),
    }).catch(() => null);
    const text = res?.ok ? await res.text().catch(() => '') : '';
    // A busy server can answer 200 with an XML error page: retry like any other failure.
    const json = text.startsWith('{') ? JSON.parse(text) : null;
    if (json && !json.remark?.includes('error')) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(json));
      console.log(`  overpass ${name}: ${json.elements.length} elements`);
      return json;
    }
    console.log(`  overpass ${name} failed (${res?.status ?? 'network'}${text && !json ? ', not JSON' : ''}) on ${new URL(endpoint).host}, retry ${attempt}`);
    await sleep(5000 * Math.ceil(attempt / endpoints.length));
  }
  throw new Error(`Overpass query ${name} failed`);
}

const bbox = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;
const BE = 'area["ISO3166-1"="BE"]["admin_level"="2"]->.be;';
const NATIONAL = 'relation["boundary"="administrative"]["admin_level"="2"]["ISO3166-1"="BE"]';

/** Main rivers, in the spellings OSM uses on either side of the language border. */
const RIVERS = [
  'Meuse', 'Maas', 'Escaut', 'Schelde', 'Sambre', 'Dyle', 'Dijle', 'Senne', 'Zenne', 'Ourthe',
  'Lesse', 'Semois', 'Dendre', 'Dender', 'Lys', 'Leie', 'Demer', 'Rupel', 'Nete', 'Vesdre',
  'Amblève', 'Yser', 'IJzer', 'Haine', 'Durme', 'Gette', 'Grote Gete', 'Sûre', 'Our', 'Thyle',
  'Orneau', 'Mehaigne', 'Méhaigne', 'Dijle - Dyle',
];

// ── Geometry ────────────────────────────────────────────────────────────────
function simplify(points, tolerance) {
  if (points.length <= 2) return points;
  // A closed ring has its two ends on one point, which leaves Douglas–Peucker no chord to measure
  // against: simplify it as two halves.
  const [fx, fy] = points[0];
  const [lx, ly] = points[points.length - 1];
  if (points.length > 4 && Math.hypot(fx - lx, fy - ly) < 1e-6) {
    const mid = points.length >> 1;
    return simplify(points.slice(0, mid + 1), tolerance).concat(simplify(points.slice(mid), tolerance).slice(1));
  }
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1e-9;
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((points[i][0] - ax) * dy - (points[i][1] - ay) * dx) / len;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const flat = (points) => points.flatMap(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
const projectWay = (way) => way.geometry.map((g) => project(g.lat, g.lon));
const line = (points) => flat(simplify(points, TOLERANCE));

/** Ways chained end to end into as few polylines as possible (closed ones become rings). */
function chain(ways) {
  const key = ([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`;
  const pieces = ways.map((w) => [...w]);
  const out = [];
  while (pieces.length) {
    let current = pieces.pop();
    let grown = true;
    while (grown) {
      grown = false;
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        const head = key(current[0]);
        const tail = key(current[current.length - 1]);
        if (key(p[0]) === tail) current = current.concat(p.slice(1));
        else if (key(p[p.length - 1]) === tail) current = current.concat([...p].reverse().slice(1));
        else if (key(p[p.length - 1]) === head) current = p.concat(current.slice(1));
        else if (key(p[0]) === head) current = [...p].reverse().concat(current.slice(1));
        else continue;
        pieces.splice(i, 1);
        grown = true;
        break;
      }
    }
    out.push(current);
  }
  return out;
}

async function main() {
  console.log('Belgium country sheet');
  const border = await overpass('border', `${NATIONAL};way(r);out geom;`);
  const provinces = await overpass(
    'provinces',
    `${BE}relation(area.be)["boundary"="administrative"]["admin_level"="6"];way(r);out geom;`
  );
  const coast = await overpass('coastline', `way["natural"="coastline"](${bbox});out geom;`);
  const rivers = await overpass(
    'rivers',
    `way["waterway"="river"]["name"~"^(${RIVERS.join('|')})$"](${bbox});out geom;`
  );
  const motorways = await overpass('motorways', `way["highway"="motorway"](${bbox});out geom;`);
  const cities = await overpass('cities', `${BE}(node(area.be)["place"="city"];node(area.be)["place"="town"]["population"];);out;`);

  const borderWays = border.elements.filter((e) => e.type === 'way' && e.geometry);
  const borderIds = new Set(borderWays.map((w) => w.id));
  // The national relation runs out to sea (territorial waters): land is cut by the coastline below.
  const land = chain(borderWays.map(projectWay)).filter((r) => r.length > 3).map(line);
  const borderLines = chain(borderWays.filter((w) => w.tags?.maritime !== 'yes').map(projectWay)).map(line);

  const provinceWays = provinces.elements.filter((e) => e.type === 'way' && e.geometry && !borderIds.has(e.id));
  const provinceLines = chain(provinceWays.map(projectWay)).map(line);

  // Land: the mainland coast (it enters the frame from France on the west and leaves it in
  // Zeeland on the north), closed round the south-east corners, plus every island ring.
  const coastChains = chain(coast.elements.filter((e) => e.type === 'way' && e.geometry).map(projectWay));
  const [fx0, fy0] = project(BBOX.north + 0.3, BBOX.west - 0.3);
  const [fx1, fy1] = project(BBOX.south - 0.3, BBOX.east + 0.3);
  const closedRing = (c) => Math.hypot(c[0][0] - c[c.length - 1][0], c[0][1] - c[c.length - 1][1]) < 1e-6;
  const islands = coastChains.filter((c) => closedRing(c) && c.length > 3).map(line);
  const mainChain = coastChains.filter((c) => !closedRing(c)).sort((a, b) => b.length - a.length)[0];
  const coastLand = [];
  if (mainChain) {
    // From the end nearer the west edge to the end nearer the north edge.
    const westFirst = mainChain[0][0] - fx0 < mainChain[mainChain.length - 1][0] - fx0;
    const c = westFirst ? mainChain : [...mainChain].reverse();
    const start = c[0];
    const end = c[c.length - 1];
    coastLand.push(line([...c, [end[0], fy0], [fx1, fy0], [fx1, fy1], [fx0, fy1], [fx0, start[1]]]));
    console.log(`  coast: main chain ${c.length} pts from (${start.map(Math.round)}) to (${end.map(Math.round)}), ${islands.length} islands`);
  }

  const riverLines = chain(rivers.elements.filter((e) => e.type === 'way' && e.geometry).map(projectWay))
    .map(line)
    .filter((l) => l.length >= 4);
  const motorwayLines = chain(motorways.elements.filter((e) => e.type === 'way' && e.geometry).map(projectWay))
    .map((l) => flat(simplify(l, TOLERANCE * 1.5)))
    .filter((l) => l.length >= 4);

  // Cities: every place=city, and towns of 25 000 people and more; names in French where OSM has one.
  const cityList = cities.elements
    .filter((e) => e.type === 'node' && e.tags)
    .map((e) => {
      const population = Number.parseInt(String(e.tags.population ?? '').replace(/\D/g, ''), 10) || 0;
      const [x, y] = project(e.lat, e.lon);
      const name = e.tags['name:fr'] || e.tags.name;
      return { name, kind: e.tags.place, population, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    })
    .filter((c) => c.name && (c.kind === 'city' || c.population >= 25000))
    .sort((a, b) => b.population - a.population);

  const [x0, y0] = project(BBOX.north, BBOX.west);
  const [x1, y1] = project(BBOX.south, BBOX.east);
  const out = {
    credits: '© OpenStreetMap contributors, ODbL',
    generatedAt: new Date().toISOString().slice(0, 10),
    bounds: { x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1) },
    land,
    coast: coastLand.concat(islands),
    border: borderLines,
    provinces: provinceLines,
    rivers: riverLines,
    motorways: motorwayLines,
    cities: cityList.map(({ name, x, y, population }) => ({ name, x, y, population })),
  };
  const text = JSON.stringify(out);
  fs.writeFileSync(OUT, text + '\n');
  const points = (ls) => ls.reduce((s, l) => s + l.length / 2, 0);
  console.log(
    `  wrote public/carte/belgium.json (${(text.length / 1024).toFixed(0)} KB): land ${land.length} rings, border ${points(borderLines)} pts, provinces ${points(provinceLines)}, rivers ${riverLines.length} (${points(riverLines)} pts), motorways ${points(motorwayLines)} pts, ${cityList.length} cities`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
