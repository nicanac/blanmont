/** GPX 1.1 writer shared by the browser download button and the Garmin course export route. */

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Builds a GPX 1.1 document with a single track from [lon, lat] or [lon, lat, ele] points. */
export function buildGpx(name: string, lonLat: number[][]): string {
  const points = lonLat
    .map(
      ([lon, lat, ele]) =>
        `<trkpt lat="${lat}" lon="${lon}">${typeof ele === 'number' && Number.isFinite(ele) ? `<ele>${ele}</ele>` : ''}</trkpt>`
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<gpx version="1.1" creator="CC Saint-Martin Blanmont" xmlns="http://www.topografix.com/GPX/1/1">' +
    `<trk><name>${escapeXml(name)}</name><trkseg>${points}</trkseg></trk></gpx>`
  );
}

function haversineKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Interpolates elevation from a stored `[distKm, eleM]` profile onto `[lon, lat]` points,
 * returning `[lon, lat, eleM]` triples so polyline-derived GPX exports preserve elevation.
 */
export function interpolateElevation(
  points: [number, number][],
  profile?: [number, number][]
): number[][] {
  if (!profile || profile.length < 2 || points.length === 0) return points;

  const cumDistKm: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cumDistKm.push(
      cumDistKm[i - 1] + haversineKm(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1])
    );
  }
  const totalTrackKm = cumDistKm[cumDistKm.length - 1];
  const totalProfileKm = profile[profile.length - 1][0];
  const ratio = totalTrackKm > 0 && totalProfileKm > 0 ? totalProfileKm / totalTrackKm : 1;

  let cursor = 0;
  return points.map(([lon, lat], idx) => {
    const d = cumDistKm[idx] * ratio;
    while (cursor < profile.length - 2 && profile[cursor + 1][0] < d) {
      cursor++;
    }
    const [d0, e0] = profile[cursor];
    const [d1, e1] = profile[Math.min(cursor + 1, profile.length - 1)];
    const t = d1 > d0 ? Math.max(0, Math.min(1, (d - d0) / (d1 - d0))) : 0;
    const ele = Math.round(e0 + (e1 - e0) * t);
    return [lon, lat, ele];
  });
}

/** ASCII file name for a download: "NordEst Tirlemont 105km" → "nordest-tirlemont-105km.gpx". */
export function gpxFileName(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'trace'}.gpx`;
}
