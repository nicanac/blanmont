/**
 * The pixel sprites of the 3D sheet (trees, houses, churches, the flag of the Place, a cyclist
 * pedalling in four frames), drawn by code into one small atlas, plus a glow atlas of the same
 * layout for what shines (windows, the lamp). Every sprite gets the 1 px "selout" outline of
 * pixel art: the neighbour's colour darkened toward the ink, not a black line.
 */

export const TILE = 16;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 2;

export type SpriteName =
  | 'tree'
  | 'tree-b'
  | 'conifer'
  | 'bare'
  | 'house'
  | 'church'
  | 'flag-0'
  | 'flag-1'
  | `rider-r-${0 | 1 | 2 | 3}`
  | `rider-l-${0 | 1 | 2 | 3}`;

/** Tile (column, row from the top) of each sprite. */
export const SPRITES: Record<SpriteName, [number, number]> = {
  tree: [0, 0],
  'tree-b': [1, 0],
  conifer: [2, 0],
  bare: [3, 0],
  house: [4, 0],
  church: [5, 0],
  'flag-0': [6, 0],
  'flag-1': [7, 0],
  'rider-r-0': [0, 1],
  'rider-r-1': [1, 1],
  'rider-r-2': [2, 1],
  'rider-r-3': [3, 1],
  'rider-l-0': [4, 1],
  'rider-l-1': [5, 1],
  'rider-l-2': [6, 1],
  'rider-l-3': [7, 1],
};

/** UV offset of a tile's lower-left corner (textures keep flipY, so row 0 is at the top). */
export function tileUv(name: SpriteName): [number, number] {
  const [c, r] = SPRITES[name];
  return [c / ATLAS_COLS, 1 - (r + 1) / ATLAS_ROWS];
}

type Legend = Record<string, string>;
interface Drawing {
  rows: string[];
  legend: Legend;
  /** Characters that shine (written white into the glow atlas). */
  glow?: string;
}

/** Leafy trees are drawn in greys and tinted per instance with the season's foliage. */
const LEAF: Legend = { a: '#ffffff', b: '#cdcdcd', c: '#949494', t: '#5e4b3a' };

const DRAWINGS: Partial<Record<SpriteName, Drawing>> = {
  tree: {
    legend: LEAF,
    rows: [
      '................',
      '.....aaaaa......',
      '...aaaaaaabb....',
      '..aaaaaaabbbb...',
      '..aaaaaabbbbb...',
      '.aaaaaabbbbbbc..',
      '.aaaaabbbbbbcc..',
      '.aaabbbbbbbccc..',
      '..abbbbbbbcccc..',
      '..bbbbbbbccccc..',
      '...bbbbcccccc...',
      '....ccccttcc....',
      '.......tt.......',
      '.......tt.......',
      '......tttt......',
      '................',
    ],
  },
  'tree-b': {
    legend: LEAF,
    rows: [
      '................',
      '......aaa.......',
      '.....aaaab......',
      '....aaaaabb.....',
      '....aaaabbb.....',
      '...aaaabbbbc....',
      '...aaabbbbbc....',
      '...aabbbbbcc....',
      '...abbbbbccc....',
      '....bbbbcccc....',
      '....bbbccccc....',
      '.....bccccc.....',
      '......cttc......',
      '.......tt.......',
      '......tttt......',
      '................',
    ],
  },
  conifer: {
    legend: LEAF,
    rows: [
      '................',
      '.......a........',
      '......aab.......',
      '......abb.......',
      '.....aabbb......',
      '.....abbbc......',
      '....aabbbcc.....',
      '....abbbbcc.....',
      '...aabbbbccc....',
      '...abbbbcccc....',
      '..aabbbbccccc...',
      '..bbbbbcccccc...',
      '......tttt......',
      '.......tt.......',
      '.......tt.......',
      '................',
    ],
  },
  bare: {
    legend: { w: '#8a7560', v: '#a8957d', t: '#5e4b3a' },
    rows: [
      '................',
      '...v....v...v...',
      '....w..v...w....',
      '.v..ww.w..w..v..',
      '..w..www.ww.w...',
      '..ww..wwww..w...',
      '...ww..ww..ww...',
      '....wwwwwwww....',
      '......wwww......',
      '.......tt.......',
      '.......tt.......',
      '.......tt.......',
      '.......tt.......',
      '......tttt......',
      '................',
      '................',
    ],
  },
  house: {
    legend: { r: '#b4563d', R: '#86392a', w: '#ece2cc', W: '#c4b598', o: '#3a414e', d: '#6a4a35' },
    glow: 'o',
    rows: [
      '................',
      '................',
      '................',
      '................',
      '.....rrrrrr.....',
      '....rrrrrrrR....',
      '...rrrrrrrrRR...',
      '..rrrrrrrrrrRR..',
      '..RRRRRRRRRRRR..',
      '...wwwwwwwwWW...',
      '...woowwwoowW...',
      '...woowwwoowW...',
      '...wwwwddwwwW...',
      '...wwwwddwwwW...',
      '...wwwwddwwwW...',
      '................',
    ],
  },
  church: {
    legend: { k: '#3a3530', r: '#7f8a96', R: '#5a6470', w: '#e6dfd0', W: '#bdb3a1', o: '#3a414e', d: '#6a4a35' },
    glow: 'o',
    rows: [
      '.......k........',
      '......kkk.......',
      '.......k........',
      '......rRR.......',
      '.....rrRRR......',
      '.....wwwWW......',
      '.....wooWW......',
      '.....wooWW......',
      '...rrrrrrrrRR...',
      '..rrrrrrrrrrRR..',
      '..wwwwwwwwwwWW..',
      '..wwoowwwoowWW..',
      '..wwoowwwoowWW..',
      '..wwwwwddwwwWW..',
      '..wwwwwddwwwWW..',
      '................',
    ],
  },
};

const POLE = [
  '....p...........',
  '....p...........',
  '....p...........',
  '....p...........',
  '....p...........',
  '....p...........',
  '....p...........',
  '...ppp..........',
  '..ppppp.........',
  '................',
];
const FLAGS: Array<string[]> = [
  ['....L...........', '....p...........', '....pFFFFFF.....', '....pFFFFFFF....', '....pFFFFFFF....', '....pFFFFFF.....', ...POLE],
  ['....L...........', '....p...........', '....pFFFFFFF....', '....pFFFFFFFF...', '....pFFFFFFF....', '....pFFFFF......', ...POLE],
];

export interface AtlasInks {
  /** Club red (the jersey and the flag: the one saturated colour nothing else wears). */
  route: string;
  /** Darkest ink, warm. */
  ink: string;
}

/** Bresenham line on the pixel grid. */
function line(put: (x: number, y: number) => void, x0: number, y0: number, x1: number, y1: number): void {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const dy = -Math.abs(ty - y);
  const sx = x < tx ? 1 : -1;
  const sy = y < ty ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    put(x, y);
    if (x === tx && y === ty) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/** A rider facing right, crank at `frame` quarter turns: wheels, frame, legs, jersey, helmet. */
function drawRider(put: (x: number, y: number, c: string) => void, frame: number, inks: AtlasInks): void {
  const bike = '#2b2723';
  const skin = '#e5b48e';
  const helmet = '#f4f1ea';
  const wheel = (cx: number, cy: number): void => {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      put(Math.round(cx + 3 * Math.cos(a)), Math.round(cy + 3 * Math.sin(a)), bike);
    }
  };
  wheel(4, 11);
  wheel(12, 11);
  const steel = (x: number, y: number): void => put(x, y, bike);
  line(steel, 4, 11, 8, 11);
  line(steel, 8, 11, 7, 7);
  line(steel, 7, 7, 11, 7);
  line(steel, 8, 11, 11, 7);
  line(steel, 11, 7, 12, 11);
  line(steel, 4, 11, 7, 7);
  // Legs: hip to pedal through a knee pushed forward; the far leg half a turn behind.
  const a = (frame / 4) * Math.PI * 2;
  for (const [phase, colour] of [
    [Math.PI, '#1f1c19'],
    [0, '#2f2a26'],
  ] as const) {
    const px = 8 + 2 * Math.cos(a + phase);
    const py = 11 + 2 * Math.sin(a + phase);
    const kx = (7 + px) / 2 + 1.6;
    const ky = (6 + py) / 2 - 0.8;
    line((x, y) => put(x, y, colour), 7, 6, kx, ky);
    line((x, y) => put(x, y, colour), kx, ky, px, py);
  }
  // Back and arms in the club jersey, then the head.
  line((x, y) => put(x, y, inks.route), 7, 6, 10, 3);
  line((x, y) => put(x, y, inks.route), 8, 6, 10, 4);
  line((x, y) => put(x, y, skin), 10, 4, 11, 6);
  put(11, 2, helmet);
  put(12, 2, helmet);
  put(12, 3, skin);
  put(11, 3, helmet);
}

/**
 * 1 px selout outline inside each tile: a transparent pixel next to a sprite pixel takes that
 * pixel's colour pushed `amount` of the way to the ink. Works on RGBA bytes.
 */
export function selout(data: Uint8ClampedArray, width: number, height: number, ink: [number, number, number], amount = 0.6): void {
  const src = new Uint8ClampedArray(data);
  const at = (x: number, y: number): number => (y * width + x) * 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const k = at(x, y);
      if (src[k + 3] !== 0) continue;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        if (Math.floor(nx / TILE) !== tx || Math.floor(ny / TILE) !== ty) continue;
        const n = at(nx, ny);
        if (src[n + 3] === 0) continue;
        for (let c = 0; c < 3; c++) data[k + c] = Math.round(src[n + c] + (ink[c] - src[n + c]) * amount);
        data[k + 3] = 255;
        break;
      }
    }
  }
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export interface Atlas {
  color: HTMLCanvasElement;
  glow: HTMLCanvasElement;
}

/** Draws the colour atlas and its glow twin. Browser only. */
export function drawAtlas(inks: AtlasInks): Atlas {
  const w = ATLAS_COLS * TILE;
  const h = ATLAS_ROWS * TILE;
  const make = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return [canvas, canvas.getContext('2d', { willReadFrequently: true })!];
  };
  const [color, ctx] = make();
  const [glow, gctx] = make();
  gctx.fillStyle = '#000000';
  gctx.fillRect(0, 0, w, h);

  const tilePut =
    (name: SpriteName, flip = false) =>
    (x: number, y: number, c: string): void => {
      if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
      const [col, row] = SPRITES[name];
      ctx.fillStyle = c;
      ctx.fillRect(col * TILE + (flip ? TILE - 1 - x : x), row * TILE + y, 1, 1);
    };
  const glowPut = (name: SpriteName, x: number, y: number): void => {
    const [col, row] = SPRITES[name];
    gctx.fillStyle = '#ffffff';
    gctx.fillRect(col * TILE + x, row * TILE + y, 1, 1);
  };

  const drawRows = (name: SpriteName, rows: string[], legend: Legend, glowChars = ''): void => {
    const put = tilePut(name);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        const c = legend[ch];
        if (c) put(x, y, c);
        if (glowChars.includes(ch)) glowPut(name, x, y);
      }
    });
  };

  for (const [name, d] of Object.entries(DRAWINGS) as Array<[SpriteName, Drawing]>) drawRows(name, d.rows, d.legend, d.glow);
  FLAGS.forEach((rows, i) => drawRows(`flag-${i}` as SpriteName, rows, { L: '#ffe2a0', p: '#3a3530', F: inks.route }, 'L'));
  for (let f = 0; f < 4; f++) {
    drawRider(tilePut(`rider-r-${f}` as SpriteName), f, inks);
    drawRider(tilePut(`rider-l-${f}` as SpriteName, true), f, inks);
  }

  const image = ctx.getImageData(0, 0, w, h);
  selout(image.data, w, h, hexRgb(inks.ink));
  ctx.putImageData(image, 0, 0);
  return { color, glow };
}

/** Row strings of the drawings, for the tests (each must be one tile wide and tall). */
export const DRAWING_ROWS: string[][] = [...Object.values(DRAWINGS).map((d) => d!.rows), ...FLAGS];
