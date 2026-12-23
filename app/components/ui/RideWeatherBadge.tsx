'use client';

import React, { useEffect, useState } from 'react';
import { getRideWeather, type RideWeather } from '@/app/lib/weather';
import { WeatherGlyph, WindArrow } from '@/app/components/carte/WeatherGlyph';
import { cn } from '@/app/utils/cn';

interface RideWeatherBadgeProps {
  isoDate?: string;
  departure?: string;
  compact?: boolean;
  /**
   * Compact only: below sm, stack the reading in a narrow column (sky and temperature, then wind
   * speed, then unit and direction), with no frame. Used under the date stamp of a ride card.
   */
  stackOnPhone?: boolean;
  theme?: 'paper' | 'dark';
  className?: string;
}

function windLabel(speed: number): string {
  if (speed < 15) return 'Vent faible';
  if (speed < 30) return 'Vent modéré';
  return 'Vent soutenu';
}

export default function RideWeatherBadge({
  isoDate,
  departure,
  compact = false,
  stackOnPhone = false,
  theme = 'paper',
  className,
}: RideWeatherBadgeProps) {
  const [weather, setWeather] = useState<RideWeather | null>(null);
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const requestKey = `${isoDate ?? ''}|${departure ?? ''}`;
  const loading = Boolean(isoDate) && settledKey !== requestKey;

  useEffect(() => {
    if (!isoDate) return;

    let isMounted = true;
    getRideWeather(isoDate, departure)
      .then((data) => {
        if (isMounted) {
          setWeather(data);
          setSettledKey(requestKey);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setWeather(null);
        setSettledKey(requestKey);
      });

    return () => {
      isMounted = false;
    };
  }, [isoDate, departure, requestKey]);

  const onDark = theme === 'dark';
  const stacked = compact && stackOnPhone;

  if (!isoDate || loading) {
    return (
      <div
        className={cn(
          'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs motion-safe:animate-pulse',
          onDark
            ? 'border-night-line bg-night-3 text-snow-3'
            : 'border-line bg-paper-2 text-ink-3 dark:border-night-line dark:bg-night-3 dark:text-snow-3',
          // Too narrow for the word under the date stamp: the pulsing sky alone says it is loading.
          stacked &&
            'max-sm:justify-center max-sm:border-transparent max-sm:bg-transparent max-sm:px-0 max-sm:dark:border-transparent max-sm:dark:bg-transparent',
          className
        )}
      >
        <WeatherGlyph className="size-4" />
        <span className={cn('text-xs', stacked && 'max-sm:sr-only')}>Météo…</span>
      </div>
    );
  }

  if (!weather || !weather.isAvailable) {
    if (compact) return null;
    return (
      <div
        className={cn(
          'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-medium',
          onDark
            ? 'border-night-line bg-night-3 text-snow-3'
            : 'border-line bg-paper-2 text-ink-3 dark:border-night-line dark:bg-night-3 dark:text-snow-3',
          className
        )}
      >
        <WeatherGlyph className="size-4" />
        <span>{weather ? 'Météo disponible J-14' : 'Météo indisponible'}</span>
      </div>
    );
  }

  const summary = `${weather.condition} • ${weather.temperature}°C • ${weather.windDescription} à ${weather.windSpeed} km/h • Pluie: ${weather.precipitationProb}%`;

  if (compact) {
    return (
      <div
        className={cn(
          'inline-flex items-center gap-2 rounded-sm border px-2.5 py-1 text-xs font-medium',
          onDark
            ? 'border-night-line bg-night-3 text-snow'
            : 'border-line bg-white text-ink dark:border-night-line dark:bg-night-2 dark:text-snow',
          // Phone column under the date stamp: one centred reading per line, no frame of its own.
          stacked &&
            'max-sm:flex-col max-sm:gap-0.5 max-sm:border-transparent max-sm:bg-transparent max-sm:px-0 max-sm:py-0 max-sm:dark:border-transparent max-sm:dark:bg-transparent',
          className
        )}
        title={summary}
      >
        <span className={cn('inline-flex items-center gap-2', stacked && 'max-sm:gap-1')}>
          <WeatherGlyph
            code={weather.weatherCode}
            className={cn('size-4', onDark ? 'text-snow' : 'text-ink dark:text-snow')}
          />
          <span className="font-bold tabular-nums">{weather.temperature}°C</span>
        </span>
        <span
          className={cn(
            onDark ? 'text-night-line-strong' : 'text-line-strong dark:text-night-line-strong',
            stacked && 'max-sm:hidden'
          )}
          aria-hidden="true"
        >
          |
        </span>
        <span
          className={cn(
            'flex items-center gap-1 font-semibold tabular-nums',
            onDark ? 'text-snow-2' : 'text-ink-2 dark:text-snow-2',
            // Arrow and speed on one line, unit and direction on the next.
            stacked && 'max-sm:flex-wrap max-sm:justify-center max-sm:gap-y-0 max-sm:leading-tight'
          )}
        >
          <WindArrow fromDeg={weather.windDirection} className="text-hydro dark:text-hydro-soft" />
          <span>{weather.windSpeed}</span>
          <span className={cn(stacked && 'max-sm:basis-full')}>
            {/* The space keeps « 2 km/h » apart for screen readers and copy; flex hides it. */}{' '}
            km/h {/* The arrow already gives the direction in the narrow phone stack. */}
            <span className={cn(stacked && 'max-sm:sr-only')}>{weather.windCardinal}</span>
          </span>
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'space-y-2.5 rounded-md border p-3.5',
        onDark
          ? 'border-night-line bg-night-3 text-snow'
          : 'border-line bg-white dark:border-night-line dark:bg-night-2'
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <WeatherGlyph
            code={weather.weatherCode}
            className={cn('size-7', onDark ? 'text-snow' : 'text-ink dark:text-snow')}
          />
          <div>
            <div
              className={cn('text-xs font-bold', onDark ? 'text-snow' : 'text-ink dark:text-snow')}
            >
              {weather.condition}
            </div>
            <div className={cn('text-xs', onDark ? 'text-snow-3' : 'text-ink-3 dark:text-snow-3')}>
              Prévisions pour le départ {departure ? `(${departure})` : ''}
            </div>
          </div>
        </div>
        <div className="text-right">
          <span
            className={cn(
              'font-narrow text-lg font-extrabold tabular-nums',
              onDark ? 'text-snow' : 'text-ink dark:text-snow'
            )}
          >
            {weather.temperature}°C
          </span>
          {weather.precipitationProb > 10 && (
            <div
              className={cn(
                'text-xs font-semibold',
                onDark ? 'text-hydro-soft' : 'text-hydro dark:text-hydro-soft'
              )}
            >
              {weather.precipitationProb}% pluie
            </div>
          )}
        </div>
      </div>

      <div
        className={cn(
          'flex items-center justify-between gap-2 border-t pt-2 text-xs',
          onDark ? 'border-night-line' : 'border-line dark:border-night-line'
        )}
      >
        <div
          className={cn(
            'flex items-center gap-1.5 font-medium',
            onDark ? 'text-snow-2' : 'text-ink-2 dark:text-snow-2'
          )}
        >
          <WindArrow fromDeg={weather.windDirection} className="text-hydro dark:text-hydro-soft" />
          <span title={`Direction du vent: ${weather.windDirection}° (${weather.windCardinal})`}>
            Vent :{' '}
            <strong
              className={cn('tabular-nums', onDark ? 'text-snow' : 'text-ink dark:text-snow')}
            >
              {weather.windSpeed} km/h
            </strong>{' '}
            ({weather.windCardinal})
          </span>
        </div>

        <span
          className={cn(
            'rounded-full border px-2 py-0.5 text-xs font-semibold',
            onDark
              ? 'border-night-line text-snow-2'
              : 'border-line bg-paper text-ink-2 dark:border-night-line dark:bg-night-3 dark:text-snow-2'
          )}
        >
          {windLabel(weather.windSpeed)}
        </span>
      </div>
    </div>
  );
}
