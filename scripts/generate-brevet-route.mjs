#!/usr/bin/env node
/**
 * Traces the course of « Le Brevet du membre » (docs/brevet.md) on the real roads of the club's territory.
 *
 * Input:  public/carte/roads-*.svg (OpenStreetMap roads, 1 unit = 10 m), public/carte/relief-height.png and
 *         app/data/territory.json (villages). Nothing is fetched.
 * Output: app/data/brevet-route.json: the line (sheet %, like every overlay of TerritoryMap), the distance and
 *         altitude of each control, and the altitude profile.
 *         app/data/brevet-comite.json: the same for the petals of « Le Brevet du comité », one per office.
 *         app/data/brevet-loops.json: the invented club routes of the practice pages, on the same real roads.
 *
 * Usage: node scripts/generate-brevet-route.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import polyline from '@mapbox/polyline';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CARTE = path.join(ROOT, 'public', 'carte');
const territory = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data/territory.json'), 'utf8'));
const relief = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data/territory-height.json'), 'utf8'));

/** Villages in riding order: the start, one control per mission, back to the start. */
const STOPS = [
  'Blanmont',
  'Chastre',
  'Gentinnes',
  'Villers-la-Ville',
  'Sombreffe',
  'Gembloux',
  'Grand-Leez',
  'Perwez',
  'Tourinnes-Saint-Lambert',
  'Nil-Saint-Vincent-Saint-Martin',
  'Corbais',
  'Mont-Saint-Guibert',
  'Blanmont',
];
/** « Le Brevet du comité »: a clover leaf, each office rides its own petal from Blanmont. One control per mission. */
const PETALS = {
  prologue: ['Blanmont', 'Chastre', 'Blanmont'],
  sorties: ['Blanmont', 'Corbais', 'Vieusart', 'Louvain-la-Neuve', 'Ottignies', 'Court-Saint-Etienne', 'Mont-Saint-Guibert', 'Blanmont'],
  membres: ['Blanmont', 'Walhain', 'Orbais', 'Perwez', 'Thorembais-Saint-Trond', 'Tourinnes-Saint-Lambert', 'Blanmont'],
  tresorerie: ['Blanmont', 'Ernage', 'Sauvenière', 'Lonzée', 'Gembloux', 'Blanmont'],
  vitrine: ['Blanmont', 'Cortil-Noirmont', 'Sombreffe', 'Gentinnes', 'Blanmont'],
  maison: ['Blanmont', 'Villeroux', 'Mellery', 'Villers-la-Ville', 'Bousval', 'Hévillers', 'Blanmont'],
};
/** Routes of the practice catalogue: a file per loop would teach nothing more. */
const LOOPS = {
  orne: ['Blanmont', 'Chastre', 'Gentinnes', 'Mellery', 'Villers-la-Ville', 'Court-Saint-Etienne', 'Mont-Saint-Guibert', 'Blanmont'],
  hesbaye: ['Blanmont', 'Ernage', 'Sauvenière', 'Grand-Leez', 'Perwez', 'Thorembais-Saint-Trond', 'Tourinnes-Saint-Lambert', 'Walhain', 'Blanmont'],
  dyle: ['Blanmont', 'Mont-Saint-Guibert', 'Court-Saint-Etienne', 'Ottignies', 'Wavre', 'Chaumont-Gistoux', 'Corroy-le-Grand', 'Corbais', 'Blanmont'],
  gembloux: ['Blanmont', 'Cortil-Noirmont', 'Sombreffe', 'Bothey', 'Lonzée', 'Gembloux', 'Ernage', 'Walhain', 'Blanmont'],
  // Not in the catalogue: the one an officer adds from a link (app/lib/practice-club/link.ts).
  mellery: ['Blanmont', 'Perbais', 'Cortil-Noirmont', 'Gentinnes', 'Mellery', 'Hévillers', 'Blanmont'],
  walhain: ['Blanmont', 'Perbais', 'Walhain', 'Nil-Saint-Vincent-Saint-Martin', 'Corbais', 'Hévillers', 'Blanmont'],
};
const SHEET = 3200; // units on a side of the road files
const STEP = 2; // roads are cut in pieces of 20 m
const JOIN = 3; // roads closer than 30 m meet
/** Quiet roads first, as a ride leader would choose. */
const ROADS = { 'roads-tertiary': 1, 'roads-secondary': 1.2, 'roads-primary': 1.7 };

/** Points of every sub-path of an SVG made of M and l commands. */
function readPaths(file) {
  const svg = fs.readFileSync(path.join(CARTE, `${file}.svg`), 'utf8');
  return [...svg.matchAll(/ d="([^"]+)"/g)].flatMap(([, d]) =>
    d
      .split('M')
      .filter(Boolean)
      .map((sub) => {
        const [first, ...rest] = sub.split('l').map((pair) => pair.match(/-?\d+(?:\.\d+)?/g).map(Number));
        const points = [first.slice(0, 2)];
        for (const step of [first.slice(2), ...rest]) {
          for (let i = 0; i + 1 < step.length; i += 2) {
            const [x, y] = points.at(-1);
            points.push([x + step[i], y + step[i + 1]]);
          }
        }
        return points;
      })
  );
}

const nodes = [];
const grid = new Map();
const cell = (i, j) => `${i}:${j}`;
const link = (a, b, cost) => {
  const length = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y) * cost;
  nodes[a].next.set(b, Math.min(length, nodes[a].next.get(b) ?? Infinity));
  nodes[b].next.set(a, Math.min(length, nodes[b].next.get(a) ?? Infinity));
};

for (const [file, cost] of Object.entries(ROADS)) {
  for (const points of readPaths(file)) {
    let last = -1;
    const add = (x, y) => {
      const id = nodes.push({ x, y, next: new Map() }) - 1;
      const key = cell(Math.floor(x / JOIN), Math.floor(y / JOIN));
      grid.set(key, [...(grid.get(key) ?? []), id]);
      if (last >= 0) link(last, id, cost);
      last = id;
    };
    add(...points[0]);
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      const pieces = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / STEP));
      for (let k = 1; k <= pieces; k++) add(ax + ((bx - ax) * k) / pieces, ay + ((by - ay) * k) / pieces);
    }
  }
}
// The road files are drawn way by way: two pieces that touch are the same crossing.
nodes.forEach(({ x, y }, id) => {
  const [ci, cj] = [Math.floor(x / JOIN), Math.floor(y / JOIN)];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      for (const other of grid.get(cell(ci + i, cj + j)) ?? []) {
        if (other > id && Math.hypot(nodes[other].x - x, nodes[other].y - y) <= JOIN) link(id, other, 2);
      }
    }
  }
});

/** Nodes of the largest connected network: a village must not start on an isolated piece of road. */
function mainNetwork() {
  const seen = new Set();
  let main = [];
  for (let start = 0; start < nodes.length; start++) {
    if (seen.has(start)) continue;
    const part = [start];
    seen.add(start);
    for (let i = 0; i < part.length; i++) {
      for (const id of nodes[part[i]].next.keys()) {
        if (!seen.has(id)) {
          seen.add(id);
          part.push(id);
        }
      }
    }
    if (part.length > main.length) main = part;
  }
  return main;
}
const network = mainNetwork();

function nearest(name) {
  const place = territory.places.find((p) => p.name === name && p.kind !== 'station');
  if (!place) throw new Error(`Unknown village: ${name}`);
  const [x, y] = [(place.x / 100) * SHEET, (place.y / 100) * SHEET];
  return network.reduce((best, id) =>
    Math.hypot(nodes[id].x - x, nodes[id].y - y) < Math.hypot(nodes[best].x - x, nodes[best].y - y) ? id : best
  );
}

/** Shortest way, avoiding the roads already ridden when there is another one. */
function ride(from, to, ridden) {
  const cost = new Map([[from, 0]]);
  const came = new Map();
  const heap = [[0, from]];
  const push = (item) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const end = heap.pop();
    if (heap.length > 0) {
      heap[0] = end;
      for (let i = 0; ; ) {
        const [l, r] = [2 * i + 1, 2 * i + 2];
        let small = i;
        if (l < heap.length && heap[l][0] < heap[small][0]) small = l;
        if (r < heap.length && heap[r][0] < heap[small][0]) small = r;
        if (small === i) break;
        [heap[small], heap[i]] = [heap[i], heap[small]];
        i = small;
      }
    }
    return top;
  };
  while (heap.length > 0) {
    const [d, id] = pop();
    if (id === to) break;
    if (d > cost.get(id)) continue;
    for (const [next, length] of nodes[id].next) {
      const total = d + length * (ridden.has(next) ? 2 : 1);
      if (total < (cost.get(next) ?? Infinity)) {
        cost.set(next, total);
        came.set(next, id);
        push([total, next]);
      }
    }
  }
  if (!came.has(to)) throw new Error('No road between two controls');
  const way = [to];
  while (way[0] !== from) way.unshift(came.get(way[0]));
  return way;
}

/** The course through these villages, and where each of them is on it. */
function course(stops) {
  const ids = stops.map(nearest);
  const ridden = new Set();
  const way = [ids[0]];
  const stopIndex = [0];
  for (let i = 1; i < ids.length; i++) {
    const leg = ride(ids[i - 1], ids[i], ridden);
    leg.forEach((id) => ridden.add(id));
    way.push(...leg.slice(1));
    stopIndex.push(way.length - 1);
  }
  const line = way.map((id) => nodes[id]);
  const km = [0];
  for (let i = 1; i < line.length; i++) {
    km.push(km[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y) / 100);
  }
  return { line, km, stopIndex };
}

/* Altitude, read from the relief image, smoothed like a GPS profile. */
const { data, info } = await sharp(path.join(CARTE, 'relief-height.png')).greyscale().raw().toBuffer({ resolveWithObject: true });
const altitude = ({ x, y }) => {
  const [px, py] = [(x / SHEET) * (info.width - 1), (y / SHEET) * (info.height - 1)];
  const [i, j] = [Math.floor(px), Math.floor(py)];
  const at = (a, b) => data[Math.min(b, info.height - 1) * info.width * info.channels + Math.min(a, info.width - 1) * info.channels];
  const [fx, fy] = [px - i, py - j];
  const grey = at(i, j) * (1 - fx) * (1 - fy) + at(i + 1, j) * fx * (1 - fy) + at(i, j + 1) * (1 - fx) * fy + at(i + 1, j + 1) * fx * fy;
  return relief.min + (grey / 255) * (relief.max - relief.min);
};

/** Altitudes at regular distances, each one averaged over 500 m. */
function profileOf({ line, km }, samples) {
  const raw = line.map(altitude);
  const total = km.at(-1);
  const at = (distance) => {
    const i = km.findIndex((d) => d >= distance);
    return i < 0 ? raw.length - 1 : i;
  };
  return Array.from({ length: samples + 1 }, (_, s) => {
    const distance = (total * s) / samples;
    const slice = raw.slice(at(Math.max(0, distance - 0.25)), at(Math.min(total, distance + 0.25)) + 1);
    return Math.round(slice.reduce((sum, h) => sum + h, 0) / slice.length);
  });
}
const climbOf = (profile) => profile.reduce((sum, h, i) => sum + (i > 0 ? Math.max(0, h - profile[i - 1]) : 0), 0);

/** Ramer-Douglas-Peucker, 9 m: the line keeps its bends and loses its weight. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  let [far, index] = [0, 0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const d = long === 0 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / long;
    if (d > far) [far, index] = [d, i];
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

const write = (name, value) => fs.writeFileSync(path.join(ROOT, 'app/data', name), `${JSON.stringify(value)}\n`);
const percent = (n) => Number(((n / SHEET) * 100).toFixed(2));

/** What people say, and what fits on a stamp. */
const SAID = {
  'Tourinnes-Saint-Lambert': 'Tourinnes',
  'Nil-Saint-Vincent-Saint-Martin': 'Nil-Saint-Vincent',
  'Thorembais-Saint-Trond': 'Thorembais',
};
/** A ride through these villages, as the screens draw it. */
function routeOf(stops, samples) {
  const way = course(stops);
  const profile = profileOf(way, samples);
  const controls = stops.map((name, i) => {
    const p = way.line[way.stopIndex[i]];
    return { name: SAID[name] ?? name, x: percent(p.x), y: percent(p.y), km: Number(way.km[way.stopIndex[i]].toFixed(1)), alt: Math.round(altitude(p)) };
  });
  const legs = way.stopIndex.slice(1).map((end, i) =>
    simplify(way.line.slice(way.stopIndex[i], end + 1), 0.9).map((p) => [percent(p.x), percent(p.y)])
  );
  const totalKm = Number(way.km.at(-1).toFixed(1));
  console.log(`${stops.length - 2} controls: ${totalKm} km, ${climbOf(profile)} m D+, ${legs.flat().length} points`);
  return { totalKm, climb: climbOf(profile), controls, legs, profile };
}
write('brevet-route.json', routeOf(STOPS, 240));
write('brevet-comite.json', Object.fromEntries(Object.entries(PETALS).map(([id, stops]) => [id, routeOf(stops, 80)])));

/* Back from the sheet to coordinates: the projection of generate-territory-map.mjs. */
const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON = 111.32 * Math.cos((territory.center.lat * Math.PI) / 180);
const toLatLon = ({ x, y }) => [
  territory.center.lat - (y / 100 - SHEET / 200) / KM_PER_DEG_LAT,
  territory.center.lon + (x / 100 - SHEET / 200) / KM_PER_DEG_LON,
];
const loops = Object.fromEntries(
  Object.entries(LOOPS).map(([id, stops]) => {
    const loop = course(stops);
    const heights = profileOf(loop, 100);
    const km = Number(loop.km.at(-1).toFixed(1));
    console.log(`${id}: ${km} km, ${climbOf(heights)} m D+`);
    return [id, { km, climb: climbOf(heights), profile: heights, polyline: polyline.encode(simplify(loop.line, 1.2).map(toLatLon)) }];
  })
);
write('brevet-loops.json', loops);
