import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getWindCardinal,
  getWeatherConditionInfo,
  parseHour,
  getRideWeather,
  fetchWindAlong,
} from '@/app/lib/weather';

describe('weather utils', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('getWindCardinal', () => {
    it('accurately identifies primary compass directions', () => {
      expect(getWindCardinal(0)).toEqual({ cardinal: 'N', name: 'Nord' });
      expect(getWindCardinal(90)).toEqual({ cardinal: 'E', name: 'Est' });
      expect(getWindCardinal(180)).toEqual({ cardinal: 'S', name: 'Sud' });
      expect(getWindCardinal(270)).toEqual({ cardinal: 'O', name: 'Ouest' });
    });

    it('identifies intercardinal directions', () => {
      expect(getWindCardinal(45)).toEqual({ cardinal: 'NE', name: 'Nord-Est' });
      expect(getWindCardinal(135)).toEqual({ cardinal: 'SE', name: 'Sud-Est' });
      expect(getWindCardinal(225)).toEqual({ cardinal: 'SO', name: 'Sud-Ouest' });
      expect(getWindCardinal(315)).toEqual({ cardinal: 'NO', name: 'Nord-Ouest' });
    });

    it('normalizes degrees outside 0-360 range and handles negative values', () => {
      expect(getWindCardinal(360)).toEqual({ cardinal: 'N', name: 'Nord' });
      expect(getWindCardinal(450)).toEqual({ cardinal: 'E', name: 'Est' });
      expect(getWindCardinal(-90)).toEqual({ cardinal: 'O', name: 'Ouest' });
    });
  });

  describe('getWeatherConditionInfo', () => {
    it('maps standard WMO weather codes to French text and icons', () => {
      expect(getWeatherConditionInfo(0)).toEqual({ condition: 'Ciel dégagé', icon: '☀️' });
      expect(getWeatherConditionInfo(3)).toEqual({ condition: 'Couvert', icon: '☁️' });
      expect(getWeatherConditionInfo(61)).toEqual({ condition: 'Pluie modérée', icon: '🌧️' });
      expect(getWeatherConditionInfo(71)).toEqual({ condition: 'Chutes de neige', icon: '❄️' });
      expect(getWeatherConditionInfo(95)).toEqual({ condition: 'Risque d\'orage', icon: '⛈️' });
    });

    it('falls back to default condition for unrecognized weather codes', () => {
      expect(getWeatherConditionInfo(999)).toEqual({ condition: 'Variable', icon: '⛅' });
    });
  });

  describe('parseHour', () => {
    it('extracts the integer hour from standard French departure formats', () => {
      expect(parseHour('8h30')).toBe(8);
      expect(parseHour('09:00')).toBe(9);
      expect(parseHour('13h')).toBe(13);
      expect(parseHour('14h15')).toBe(14);
    });

    it('defaults to 9 AM when string is missing or invalid', () => {
      expect(parseHour('')).toBe(9);
      expect(parseHour(undefined)).toBe(9);
      expect(parseHour('matin')).toBe(9);
    });
  });

  describe('getRideWeather', () => {
    it('returns null if isoDate is missing or empty', async () => {
      const result = await getRideWeather('');
      expect(result).toBeNull();
    });

    it('returns unavailable forecast if date is in the past or > 14 days ahead', async () => {
      // 30 days in past
      const pastDate = '2020-01-01';
      const result = await getRideWeather(pastDate);
      expect(result).not.toBeNull();
      expect(result?.isAvailable).toBe(false);
      expect(result?.condition).toBe('Prévisions non disponibles');
    });

    it('fetches hourly forecast from Open-Meteo for valid target date within range', async () => {
      const targetDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const mockData = {
        hourly: {
          time: [`${targetDate}T08:00`, `${targetDate}T09:00`, `${targetDate}T10:00`],
          weathercode: [1, 2, 3],
          temperature_2m: [16.2, 18.5, 20.1],
          windspeed_10m: [12.4, 15.0, 14.1],
          winddirection_10m: [45, 90, 180],
          precipitation_probability: [5, 10, 15],
        },
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockData,
      } as any);

      const weather = await getRideWeather(targetDate, '9h00');

      expect(weather).not.toBeNull();
      expect(weather?.isAvailable).toBe(true);
      expect(weather?.temperature).toBe(19); // Math.round(18.5)
      expect(weather?.windCardinal).toBe('E'); // 90 deg
      expect(weather?.precipitationProb).toBe(10);
      expect(weather?.condition).toBe('Éclaircies');
    });

    it('falls back to daily forecast if hourly timestamp is not matched', async () => {
      const targetDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const mockData = {
        hourly: {
          time: [],
          weathercode: [],
        },
        daily: {
          time: [targetDate],
          weathercode: [0],
          temperature_2m_max: [22.4],
          temperature_2m_min: [12.1],
          windspeed_10m_max: [18.2],
          winddirection_10m_dominant: [225],
          precipitation_probability_max: [20],
        },
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockData,
      } as any);

      const weather = await getRideWeather(targetDate, '14h');

      expect(weather).not.toBeNull();
      expect(weather?.isAvailable).toBe(true);
      expect(weather?.temperature).toBe(22);
      expect(weather?.windCardinal).toBe('SO');
      expect(weather?.condition).toBe('Ciel dégagé');
    });

    it('handles HTTP error responses from Open-Meteo', async () => {
      const targetDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      } as any);

      const weather = await getRideWeather(targetDate);
      expect(weather).toBeNull();
    });

    it('catches network exceptions and returns null', async () => {
      const targetDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      global.fetch = vi.fn().mockRejectedValue(new Error('Network offline'));

      const weather = await getRideWeather(targetDate);
      expect(weather).toBeNull();
    });
  });
});

describe('ride window forecast', () => {
  const hourly = () => {
    const time = Array.from({ length: 24 }, (_, h) => `2026-12-12T${String(h).padStart(2, '0')}:00`);
    const series = (f: (h: number) => number) => time.map((_, h) => f(h));
    return {
      time,
      temperature_2m: series((h) => h / 2), // 4 °C at 8h, 6 °C at 12h
      apparent_temperature: series((h) => h / 2 - 3),
      precipitation_probability: series((h) => (h === 10 ? 70 : 10)),
      precipitation: series((h) => (h >= 9 && h <= 10 ? 0.6 : 0)),
      weather_code: series(() => 61),
      wind_speed_10m: series(() => 20),
      wind_gusts_10m: series((h) => 30 + h),
      uv_index: series((h) => (h >= 10 && h <= 14 ? 2 : 0)),
      is_day: series((h) => (h >= 9 && h < 17 ? 1 : 0)),
    };
  };

  it('reads the departure hour through the finish', async () => {
    const { rideConditionsFrom } = await import('@/app/lib/weather');
    const c = rideConditionsFrom(hourly(), '2026-12-12', '8h30', 4);
    expect(c).toMatchObject({
      tempStart: 4,
      tempMin: 4,
      tempMax: 6,
      feelsMin: 1,
      feelsMax: 3,
      windSpeed: 20,
      windGusts: 42,
      precipitationProb: 70,
      weatherCode: 61,
      uvMax: 2,
      dark: true, // 8h is before sunrise in December
      hours: 4,
    });
    expect(c?.precipitationMm).toBeCloseTo(1.2);
  });

  it('is null outside the forecast', async () => {
    const { rideConditionsFrom } = await import('@/app/lib/weather');
    expect(rideConditionsFrom(hourly(), '2027-01-30', '9h00')).toBeNull();
  });

  it('shares one request between rides and retries after a failure', async () => {
    const { getRideConditions, clearForecastCache } = await import('@/app/lib/weather');
    clearForecastCache();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: false } as Response)
      .mockResolvedValue({ ok: true, json: async () => ({ hourly: hourly() }) } as Response);
    expect(await getRideConditions('2026-12-12', '9h00')).toBeNull();
    const [a, b] = await Promise.all([
      getRideConditions('2026-12-12', '9h00'),
      getRideConditions('2026-12-12', '13h00'),
    ]);
    expect(a?.tempStart).toBe(4.5);
    expect(b?.tempStart).toBe(6.5);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[1][0])).toContain('apparent_temperature');
  });
});

describe('fetchWindAlong (route sheet wind arrows)', () => {
  const day = '2026-12-12';
  const hourly = (speed: number, dir: number) => ({
    hourly: {
      time: Array.from({ length: 24 }, (_, h) => `${day}T${String(h).padStart(2, '0')}:00`),
      wind_speed_10m: Array.from({ length: 24 }, (_, h) => speed + h),
      wind_direction_10m: Array.from({ length: 24 }, () => dir),
    },
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('asks every point in one request and reads each at its own hour', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [hourly(10, 225), hourly(20, 270)],
    } as Response);
    const winds = await fetchWindAlong(
      [
        { lat: 50.6092, lon: 4.6366, hour: 9 },
        { lat: 50.7123, lon: 4.8, hour: 11 },
      ],
      day
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const url = String(fetchSpy.mock.calls[0][0]);
    expect(url).toContain('latitude=50.61,50.71');
    expect(url).toContain('longitude=4.64,4.80');
    expect(url).toContain(`start_date=${day}&end_date=${day}`);
    expect(winds).toEqual([
      { fromDeg: 225, speedKmh: 19 },
      { fromDeg: 270, speedKmh: 31 },
    ]);
  });

  it('reads a single point answered as an object, and leaves out hours it lacks', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => hourly(5, 90) } as Response);
    expect(await fetchWindAlong([{ lat: 50.6, lon: 4.6, hour: 10 }], day)).toEqual([{ fromDeg: 90, speedKmh: 15 }]);
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ hourly: { time: [] } }) } as Response);
    expect(await fetchWindAlong([{ lat: 50.6, lon: 4.6, hour: 10 }], day)).toEqual([null]);
  });

  it('answers null on a failed request, a bad date or no point, so the day’s wind stands in', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as Response);
    expect(await fetchWindAlong([{ lat: 50.6, lon: 4.6, hour: 9 }], day)).toBeNull();
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await fetchWindAlong([{ lat: 50.6, lon: 4.6, hour: 9 }], day)).toBeNull();
    expect(await fetchWindAlong([], day)).toBeNull();
    expect(await fetchWindAlong([{ lat: 50.6, lon: 4.6, hour: 9 }], 'demain')).toBeNull();
  });
});
