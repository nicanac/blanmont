/**
 * Weather & Wind service powered by Open-Meteo API.
 * Default location: Blanmont / Chastre (Brabant Wallon, Belgique): 50.6092° N, 4.6366° E.
 */

import type { RideConditions } from './ride-outfit';

export interface RideWeather {
  isAvailable: boolean;
  date: string;
  temperature: number;
  tempMin?: number;
  tempMax?: number;
  weatherCode: number;
  condition: string;
  icon: string;
  windSpeed: number; // km/h
  windDirection: number; // 0-360 degrees
  windCardinal: string; // "N", "NE", "E", "SE", "S", "SO", "O", "NO"
  windDescription: string;
  precipitationProb: number; // percentage (0-100)
}

const DEFAULT_LAT = 50.6092;
const DEFAULT_LON = 4.6366;

export function getWindCardinal(degrees: number): { cardinal: string; name: string } {
  const normalized = ((degrees % 360) + 360) % 360;
  if (normalized >= 337.5 || normalized < 22.5) return { cardinal: 'N', name: 'Nord' };
  if (normalized >= 22.5 && normalized < 67.5) return { cardinal: 'NE', name: 'Nord-Est' };
  if (normalized >= 67.5 && normalized < 112.5) return { cardinal: 'E', name: 'Est' };
  if (normalized >= 112.5 && normalized < 157.5) return { cardinal: 'SE', name: 'Sud-Est' };
  if (normalized >= 157.5 && normalized < 202.5) return { cardinal: 'S', name: 'Sud' };
  if (normalized >= 202.5 && normalized < 247.5) return { cardinal: 'SO', name: 'Sud-Ouest' };
  if (normalized >= 247.5 && normalized < 292.5) return { cardinal: 'O', name: 'Ouest' };
  return { cardinal: 'NO', name: 'Nord-Ouest' };
}

export function getWeatherConditionInfo(code: number): { condition: string; icon: string } {
  switch (code) {
    case 0:
      return { condition: 'Ciel dégagé', icon: '☀️' };
    case 1:
      return { condition: 'Principalement dégagé', icon: '🌤️' };
    case 2:
      return { condition: 'Éclaircies', icon: '⛅' };
    case 3:
      return { condition: 'Couvert', icon: '☁️' };
    case 45:
    case 48:
      return { condition: 'Brume / Brouillard', icon: '🌫️' };
    case 51:
    case 53:
    case 55:
      return { condition: 'Bruine légère', icon: '🌦️' };
    case 61:
    case 63:
      return { condition: 'Pluie modérée', icon: '🌧️' };
    case 65:
      return { condition: 'Forte pluie', icon: '🌧️' };
    case 71:
    case 73:
    case 75:
      return { condition: 'Chutes de neige', icon: '❄️' };
    case 80:
    case 81:
    case 82:
      return { condition: 'Averses', icon: '🌦️' };
    case 95:
    case 96:
    case 99:
      return { condition: 'Risque d\'orage', icon: '⛈️' };
    default:
      return { condition: 'Variable', icon: '⛅' };
  }
}

/**
 * Parses time string like "8h30", "09:00", "13h" into an integer hour (0-23).
 */
export function parseHour(departureStr?: string): number {
  if (!departureStr) return 9; // Default morning 9h
  const match = departureStr.match(/(\d{1,2})/);
  if (match) {
    const val = parseInt(match[1], 10);
    if (val >= 0 && val <= 23) return val;
  }
  return 9;
}

/**
 * Fetches weather forecast from Open-Meteo for a specific ride date and departure time.
 */
export async function getRideWeather(
  isoDate: string,
  departureTime?: string,
  latitude = DEFAULT_LAT,
  longitude = DEFAULT_LON
): Promise<RideWeather | null> {
  if (!isoDate) return null;

  try {
    const targetDate = new Date(isoDate);
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const diffDays = Math.round((targetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    // Open-Meteo forecast is available for today up to 14 days ahead
    if (diffDays < 0 || diffDays > 14) {
      return {
        isAvailable: false,
        date: isoDate,
        temperature: 0,
        weatherCode: 0,
        condition: 'Prévisions non disponibles',
        icon: '⛅',
        windSpeed: 0,
        windDirection: 0,
        windCardinal: 'N',
        windDescription: '',
        precipitationProb: 0,
      };
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&hourly=temperature_2m,weathercode,windspeed_10m,winddirection_10m,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,weathercode,windspeed_10m_max,winddirection_10m_dominant,precipitation_probability_max&timezone=Europe%2FBrussels&forecast_days=16`;

    const response = await fetch(url, {
      next: { revalidate: 1800 }, // Cache for 30 minutes
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const hour = parseHour(departureTime);
    const targetTimePrefix = `${isoDate}T${String(hour).padStart(2, '0')}:00`;

    // Find hourly index
    const hourlyTimes: string[] = data.hourly?.time || [];
    let hourlyIdx = hourlyTimes.findIndex((t) => t.startsWith(targetTimePrefix));

    if (hourlyIdx === -1) {
      // Fallback: look for just the date
      hourlyIdx = hourlyTimes.findIndex((t) => t.startsWith(isoDate));
    }

    if (hourlyIdx !== -1) {
      const weatherCode = data.hourly.weathercode[hourlyIdx] ?? 0;
      const temperature = Math.round(data.hourly.temperature_2m[hourlyIdx] ?? 15);
      const windSpeed = Math.round(data.hourly.windspeed_10m[hourlyIdx] ?? 10);
      const windDirection = Math.round(data.hourly.winddirection_10m[hourlyIdx] ?? 0);
      const precipitationProb = Math.round(data.hourly.precipitation_probability[hourlyIdx] ?? 0);

      const { condition, icon } = getWeatherConditionInfo(weatherCode);
      const { cardinal, name: cardinalName } = getWindCardinal(windDirection);

      return {
        isAvailable: true,
        date: isoDate,
        temperature,
        weatherCode,
        condition,
        icon,
        windSpeed,
        windDirection,
        windCardinal: cardinal,
        windDescription: `Vent de ${cardinalName} (${cardinal})`,
        precipitationProb,
      };
    }

    // Daily fallback if hourly wasn't matched
    const dailyDates: string[] = data.daily?.time || [];
    const dailyIdx = dailyDates.indexOf(isoDate);

    if (dailyIdx !== -1) {
      const weatherCode = data.daily.weathercode[dailyIdx] ?? 0;
      const tempMax = Math.round(data.daily.temperature_2m_max[dailyIdx] ?? 15);
      const tempMin = Math.round(data.daily.temperature_2m_min[dailyIdx] ?? 10);
      const windSpeed = Math.round(data.daily.windspeed_10m_max[dailyIdx] ?? 10);
      const windDirection = Math.round(data.daily.winddirection_10m_dominant[dailyIdx] ?? 0);
      const precipitationProb = Math.round(data.daily.precipitation_probability_max[dailyIdx] ?? 0);

      const { condition, icon } = getWeatherConditionInfo(weatherCode);
      const { cardinal, name: cardinalName } = getWindCardinal(windDirection);

      return {
        isAvailable: true,
        date: isoDate,
        temperature: tempMax,
        tempMin,
        tempMax,
        weatherCode,
        condition,
        icon,
        windSpeed,
        windDirection,
        windCardinal: cardinal,
        windDescription: `Vent dominant de ${cardinalName} (${cardinal})`,
        precipitationProb,
      };
    }

    return null;
  } catch (err) {
    console.error('Failed to fetch ride weather:', err);
    return null;
  }
}

/* ── Wind along a route (route sheet arrows) ──────────────────────────────────────────── */

/** Most points asked in one request (a mark every 10 km: a 300 km route). */
export const MAX_WIND_POINTS = 30;

/** A point of a route and the hour (0–23) the riders reach it. */
export interface WindAlongPoint {
  lat: number;
  lon: number;
  hour: number;
}

/**
 * Wind at each point of a route on `isoDate`, at the hour the riders get there, in ONE Open-Meteo
 * request (comma-separated coordinates). One entry per point, in order: null for a point the
 * answer does not cover. Null as a whole when the request fails, so the caller falls back to the
 * day's wind at Blanmont.
 */
export async function fetchWindAlong(
  points: readonly WindAlongPoint[],
  isoDate: string
): Promise<({ fromDeg: number; speedKmh: number } | null)[] | null> {
  const asked = points.slice(0, MAX_WIND_POINTS);
  if (asked.length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  // Two decimals (about 1 km): the forecast grid is coarser, and the URL stays cacheable.
  const lats = asked.map((p) => p.lat.toFixed(2)).join(',');
  const lons = asked.map((p) => p.lon.toFixed(2)).join(',');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=wind_speed_10m,wind_direction_10m&timezone=Europe%2FBrussels&start_date=${isoDate}&end_date=${isoDate}`;
  try {
    const res = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    // One location answers an object, several an array of them.
    const answers = (Array.isArray(body) ? body : [body]) as {
      hourly?: { time?: string[]; wind_speed_10m?: (number | null)[]; wind_direction_10m?: (number | null)[] };
    }[];
    return asked.map((p, i) => {
      const hourly = answers[i]?.hourly;
      const idx = hourly?.time?.indexOf(`${isoDate}T${String(p.hour).padStart(2, '0')}:00`) ?? -1;
      if (idx < 0) return null;
      const speed = hourly?.wind_speed_10m?.[idx];
      const dir = hourly?.wind_direction_10m?.[idx];
      return typeof speed === 'number' && typeof dir === 'number' && Number.isFinite(speed) && Number.isFinite(dir)
        ? { fromDeg: dir, speedKmh: speed }
        : null;
    });
  } catch {
    return null;
  }
}

/* ── Ride window forecast (outfit guide) ──────────────────────────────────────────────── */


/** Raw hourly series of the ride-window request (current Open-Meteo variable names). */
export interface HourlySeries {
  time: string[];
  temperature_2m: number[];
  apparent_temperature: number[];
  precipitation_probability: (number | null)[];
  precipitation: number[];
  weather_code: number[];
  wind_speed_10m: number[];
  /** Where the wind comes from, degrees (0 = north). Read by the trace linker's wind advice. */
  wind_direction_10m?: (number | null)[];
  wind_gusts_10m: number[];
  uv_index: (number | null)[];
  is_day: number[];
}

const FORECAST_TTL_MS = 30 * 60 * 1000;
const forecastCache = new Map<string, { at: number; data: Promise<HourlySeries | null> }>();

/**
 * One hourly forecast per place for the whole page (calendar drawer, weekend poll slots),
 * kept 30 min: every ride of the next 16 days is read from the same answer.
 */
export function fetchHourlyForecast(
  latitude = DEFAULT_LAT,
  longitude = DEFAULT_LON
): Promise<HourlySeries | null> {
  const key = `${latitude},${longitude}`;
  const hit = forecastCache.get(key);
  if (hit && Date.now() - hit.at < FORECAST_TTL_MS) return hit.data;

  const vars = [
    'temperature_2m',
    'apparent_temperature',
    'precipitation_probability',
    'precipitation',
    'weather_code',
    'wind_speed_10m',
    'wind_direction_10m',
    'wind_gusts_10m',
    'uv_index',
    'is_day',
  ].join(',');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&hourly=${vars}&timezone=Europe%2FBrussels&forecast_days=16`;
  const data = fetch(url, { signal: AbortSignal.timeout(4000) })
    .then(async (res) => (res.ok ? ((await res.json()).hourly as HourlySeries) : null))
    .catch(() => null)
    .then((hourly) => {
      // A failed answer is not kept: the next ride opened tries again.
      if (!hourly?.time?.length) forecastCache.delete(key);
      return hourly?.time?.length ? hourly : null;
    });
  forecastCache.set(key, { at: Date.now(), data });
  return data;
}

/** Test hook: forget the cached forecasts. */
export function clearForecastCache(): void {
  forecastCache.clear();
}

/**
 * Weather over a ride window (departure hour to departure + `hours`), read from the hourly
 * forecast. Null when the date is outside the forecast (past, or beyond J-15) or the
 * request failed: the outfit guide then shows nothing.
 */
export function rideConditionsFrom(
  hourly: HourlySeries,
  isoDate: string,
  departure?: string,
  hours = 3
): RideConditions | null {
  const start = parseHour(departure);
  const span = Math.max(1, Math.ceil(hours));
  const startIdx = hourly.time.indexOf(`${isoDate}T${String(start).padStart(2, '0')}:00`);
  if (startIdx === -1) return null;
  // Departure hour through the hour the ride ends, inclusive.
  const idx = Array.from({ length: span + 1 }, (_, i) => startIdx + i).filter(
    (i) => i < hourly.time.length
  );
  const pick = (series: (number | null)[] | undefined): number[] =>
    idx.map((i) => series?.[i]).filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  const max = (xs: number[], d = 0): number => (xs.length ? Math.max(...xs) : d);
  const min = (xs: number[], d = 0): number => (xs.length ? Math.min(...xs) : d);
  const temps = pick(hourly.temperature_2m);
  const feels = pick(hourly.apparent_temperature);
  if (!temps.length) return null;
  const wind = pick(hourly.wind_speed_10m);

  return {
    tempStart: temps[0],
    tempMax: max(temps),
    tempMin: min(temps),
    feelsMin: min(feels, min(temps)),
    feelsMax: max(feels, max(temps)),
    windSpeed: wind.length ? wind.reduce((a, b) => a + b, 0) / wind.length : 0,
    windGusts: max(pick(hourly.wind_gusts_10m)),
    precipitationProb: max(pick(hourly.precipitation_probability)),
    precipitationMm: pick(hourly.precipitation).reduce((a, b) => a + b, 0),
    weatherCode: hourly.weather_code?.[startIdx] ?? 0,
    uvMax: max(pick(hourly.uv_index)),
    dark: pick(hourly.is_day).some((d) => d === 0),
    hours,
  };
}

/** Forecast over a ride window, from the shared hourly forecast. */
export async function getRideConditions(
  isoDate: string,
  departure?: string,
  hours = 3
): Promise<RideConditions | null> {
  if (!isoDate) return null;
  const hourly = await fetchHourlyForecast();
  return hourly ? rideConditionsFrom(hourly, isoDate, departure, hours) : null;
}
