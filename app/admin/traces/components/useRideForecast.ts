'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clearForecastCache, fetchHourlyForecast, type HourlySeries } from '@/app/lib/weather';

/** The forecast is read again this often while the page is open and visible. */
export const FORECAST_REFRESH_MS = 30 * 60 * 1000;

export interface RideForecastState {
  status: 'loading' | 'ready' | 'error';
  hourly: HourlySeries | null;
  /** When the shown forecast was received. */
  fetchedAt: Date | null;
}

/**
 * The hourly Open-Meteo forecast over Blanmont for the wind advice of the trace linker. The wind
 * changes a lot from one run to the next, so it is read again every 30 minutes while the tab is
 * visible, on coming back to a tab left open longer than that, and on demand (`refresh`).
 * `enabled: false` (no ride listed) reads nothing.
 */
export function useRideForecast(enabled: boolean): RideForecastState & { refresh: () => void } {
  const [state, setState] = useState<RideForecastState>({ status: 'loading', hourly: null, fetchedAt: null });
  const [version, setVersion] = useState(0);
  const fetchedAt = useRef<number>(0);
  const refresh = useCallback(() => {
    // A fresh request, not the copy kept for the calendar and outfit guide.
    clearForecastCache();
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fetchHourlyForecast().then((hourly) => {
      if (!live) return;
      if (!hourly?.wind_direction_10m) {
        // Keep the last good forecast on screen when a refresh fails.
        setState((s) => (s.hourly ? s : { status: 'error', hourly: null, fetchedAt: null }));
        return;
      }
      fetchedAt.current = Date.now();
      setState({ status: 'ready', hourly, fetchedAt: new Date(fetchedAt.current) });
    });
    return () => {
      live = false;
    };
  }, [enabled, version]);

  useEffect(() => {
    if (!enabled) return;
    // No timer while the tab is hidden: it would only spend requests nobody reads.
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = (): void => {
      if (timer === null) timer = setInterval(refresh, FORECAST_REFRESH_MS);
    };
    const stop = (): void => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibility = (): void => {
      if (document.visibilityState !== 'visible') {
        stop();
        return;
      }
      if (fetchedAt.current && Date.now() - fetchedAt.current >= FORECAST_REFRESH_MS) refresh();
      start();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, refresh]);

  return { ...state, refresh };
}
