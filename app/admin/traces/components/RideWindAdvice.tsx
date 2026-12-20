'use client';

import React from 'react';
import { WindRose } from '@/app/components/carte/WindRose';
import Badge from '@/app/components/ui/Badge';
import type { CatalogTraceOption } from '@/app/lib/event-trace';
import {
  TURN_DEG,
  suggestTraces,
  windAdvice,
  windFit,
  windLabel,
  type NoWindReason,
  type RideWind,
  type WindFit,
} from '@/app/lib/ride-wind';
import { formatFrenchDate, getBrusselsTodayIso } from '@/app/utils/date';

/** French prepositions before a compass point: « vers l’Ouest » but « vers le Nord ». */
const vowel = (label: string): boolean => /^[EO]/.test(label);
const vers = (label: string): string => (vowel(label) ? `vers l’${label}` : `vers le ${label}`);
const de = (label: string): string => (vowel(label) ? `d’${label}` : `de ${label}`);
const du = (label: string): string => (vowel(label) ? `de l’${label}` : `du ${label}`);
const au = (label: string): string => (vowel(label) ? `à l’${label}` : `au ${label}`);

/** Days of hourly forecast Open-Meteo gives (today included). */
const FORECAST_DAYS = 16;

/** Date from which a ride's wind is forecast: `FORECAST_DAYS - 1` days before it. */
function forecastFrom(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(d.getDate() - (FORECAST_DAYS - 1));
  return formatFrenchDate(getBrusselsTodayIso(d));
}

const FIT_TEXT: Record<WindFit, { text: string; variant: 'success' | 'paper' | 'warning' }> = {
  face: { text: 'Aller face au vent', variant: 'success' },
  cote: { text: 'Vent de côté', variant: 'paper' },
  dos: { text: 'Retour face au vent', variant: 'warning' },
};

/** Chip on a linked trace: how its way out sits with the forecast wind. Nothing when unknown. */
export function TraceWindFit({
  trace,
  wind,
}: {
  trace: CatalogTraceOption | undefined;
  wind: RideWind | null;
}): React.ReactElement | null {
  if (!trace?.direction || !wind || windAdvice(wind).kind !== 'head-out') return null;
  const fit = FIT_TEXT[windFit(trace.direction.bearing, wind.fromDeg)];
  return (
    <Badge variant={fit.variant} size="sm" className="ml-1.5 align-middle">
      {fit.text}
    </Badge>
  );
}

interface Props {
  isoDate: string;
  wind: RideWind | { reason: NoWindReason } | null;
  traces: CatalogTraceOption[];
  distances?: string;
  /** Ids of the traces already picked on this ride. */
  picked: string[];
  onUse: (traceId: string) => void;
}

/**
 * The ride's forecast wind and the catalogue traces that head out into it, each one picked with
 * a click (saved with the ride's « Lier » button, like a trace picked in the list).
 */
export default function RideWindAdvice({
  isoDate,
  wind,
  traces,
  distances,
  picked,
  onUse,
}: Props): React.ReactElement | null {
  if (wind === null) return null;
  if ('reason' in wind) {
    if (wind.reason !== 'beyond') return null;
    return (
      <p className="text-xs text-ink-3 dark:text-snow-3">
        Vent : prévision disponible à partir du {forecastFrom(isoDate)}.
      </p>
    );
  }

  const advice = windAdvice(wind);
  const turns = Math.abs(wind.turnDeg) >= TURN_DEG;
  const suggestions = advice.kind === 'head-out' ? suggestTraces(traces, wind, distances) : [];

  return (
    <div className="flex gap-3 rounded-sm border border-line bg-paper-2 p-3 dark:border-night-line dark:bg-night">
      <WindRose fromDeg={wind.fromDeg} className="size-10" />
      <div className="min-w-0 flex-1 space-y-2 text-xs">
        <p className="text-ink-2 dark:text-snow-2">
          <span className="font-narrow font-bold uppercase tracking-wider">
            Vent {wind.startHour}h–{wind.endHour}h
          </span>{' '}
          <span className="tabular-nums">
            {de(windLabel(wind.fromDeg))} · {wind.speedKmh} km/h · rafales {wind.gustsKmh} km/h
          </span>
          {turns && (
            <span>
              {' '}
              · tourne {du(windLabel(wind.startFromDeg))} {au(windLabel(wind.endFromDeg))}
            </span>
          )}
        </p>

        {advice.kind === 'calm' && (
          <p className="text-ink-3 dark:text-snow-3">Vent faible : toutes les directions conviennent.</p>
        )}
        {advice.kind === 'variable' && (
          <p className="text-ink-3 dark:text-snow-3">
            Vent changeant sur la sortie : pas de direction à privilégier.
          </p>
        )}
        {advice.kind === 'head-out' && (
          <>
            <p className="font-semibold text-ink dark:text-snow">
              Conseil : partir {vers(advice.heading.label)}, face au vent, pour rentrer vent dans le dos.
            </p>
            {suggestions.length === 0 ? (
              <p className="text-ink-3 dark:text-snow-3">
                Aucune trace du catalogue ne part {vers(advice.heading.label)}.
              </p>
            ) : (
              <div role="group" aria-label={`Traces qui partent ${vers(advice.heading.label)}`} className="flex flex-wrap gap-2">
                {suggestions.map(({ trace }) => {
                  const taken = picked.includes(trace.id);
                  return (
                    <button
                      key={trace.id}
                      type="button"
                      onClick={() => onUse(trace.id)}
                      disabled={taken}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-line bg-paper px-3 py-1.5 text-left text-xs text-ink transition-colors duration-150 hover:border-brand hover:text-brand-strong disabled:cursor-default disabled:opacity-60 disabled:hover:border-line disabled:hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:text-brand-soft"
                    >
                      <span className="font-semibold">{trace.name}</span>
                      {trace.distance > 0 && <span className="tabular-nums text-ink-3 dark:text-snow-3">{trace.distance} km</span>}
                      {taken && <span className="font-narrow font-bold uppercase tracking-wider">· choisie</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
