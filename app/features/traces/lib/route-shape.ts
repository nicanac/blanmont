import polyline from '@mapbox/polyline';

export interface RouteShape {
  /** SVG path data in the given viewBox. */
  d: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
  /** True when the route ends within ~2 % of the frame from its start. */
  loop: boolean;
}

const MAX_POINTS = 400;

/**
 * Projects an encoded polyline (Strava/Garmin imports) into an SVG path that fills a
 * `width × height` frame with `padding`, keeping the route's real proportions
 * (equirectangular projection: longitude scaled by cos(latitude), fine at club scale).
 * Returns null for an empty or undecodable polyline.
 */
export function polylineToShape(
  encoded: string | null | undefined,
  width = 400,
  height = 300,
  padding = 24
): RouteShape | null {
  if (!encoded) return null;
  let coords: [number, number][];
  try {
    coords = polyline.decode(encoded) as [number, number][];
  } catch {
    return null;
  }
  coords = coords.filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
  if (coords.length < 2) return null;

  // Keep the drawing light: at most MAX_POINTS points, always keeping the last one.
  if (coords.length > MAX_POINTS) {
    const step = coords.length / MAX_POINTS;
    const sampled: [number, number][] = [];
    for (let i = 0; i < MAX_POINTS; i++) sampled.push(coords[Math.floor(i * step)]);
    sampled.push(coords[coords.length - 1]);
    coords = sampled;
  }

  const meanLat = coords.reduce((s, [lat]) => s + lat, 0) / coords.length;
  const kx = Math.cos((meanLat * Math.PI) / 180);
  const xs = coords.map(([, lon]) => lon * kx);
  const ys = coords.map(([lat]) => -lat);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1e-9;
  const spanY = maxY - minY || 1e-9;
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;

  const points = xs.map((x, i) => ({
    x: Math.round((offX + (x - minX) * scale) * 10) / 10,
    y: Math.round((offY + (ys[i] - minY) * scale) * 10) / 10,
  }));
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join('');
  const start = points[0];
  const end = points[points.length - 1];
  const loop = Math.hypot(end.x - start.x, end.y - start.y) < Math.max(width, height) * 0.02;
  return { d, start, end, loop };
}
