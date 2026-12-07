'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { ClipboardDocumentIcon, MapPinIcon } from '@heroicons/react/24/outline';
import { formatCoordinate } from '@/app/components/carte/territory';

type State =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'found'; lat: number; lon: number; accuracy: number }
  | { status: 'error'; message: string };

/** Decimal degrees with a French decimal comma, as read to the 112 operator. */
export function formatDecimal(lat: number, lon: number): string {
  const fmt = (v: number): string => Math.abs(v).toFixed(5).replace('.', ',');
  return `${fmt(lat)}° ${lat >= 0 ? 'N' : 'S'}, ${fmt(lon)}° ${lon >= 0 ? 'E' : 'O'}`;
}

const ERRORS: Record<number, string> = {
  1: 'Localisation refusée. Autorisez-la dans le navigateur, ou lisez la position sur votre compteur.',
  2: 'Position introuvable ici. Lisez-la sur votre compteur GPS.',
  3: 'La position tarde. Réessayez à découvert, ou lisez-la sur votre compteur.',
};

/** Shows where you are, to read to the 112 operator. Asks for location only on tap. */
export default function LocateMe(): React.ReactElement {
  const [state, setState] = useState<State>({ status: 'idle' });

  const locate = (): void => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'error', message: ERRORS[2] });
      return;
    }
    setState({ status: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setState({
          status: 'found',
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        }),
      (err) => setState({ status: 'error', message: ERRORS[err.code] ?? ERRORS[2] }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  };

  const copy = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Position copiée');
    } catch {
      toast.error('Copie impossible : lisez la position à voix haute.');
    }
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={locate}
        disabled={state.status === 'locating'}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md border border-snow-3 px-5 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-snow transition-[background-color,color,translate] hover:bg-snow hover:text-ink active:translate-y-px disabled:opacity-60 sm:w-auto"
      >
        <MapPinIcon className="size-5" aria-hidden="true" />
        {state.status === 'locating' ? 'Localisation…' : 'Afficher ma position'}
      </button>
      <div aria-live="polite">
        {state.status === 'found' && (
          <div className="space-y-1 border-l-2 border-brand pl-4">
            <p className="font-semiwide text-xl font-bold tabular-nums text-snow">{formatDecimal(state.lat, state.lon)}</p>
            <p className="font-narrow text-xs font-bold tracking-[0.06em] text-snow-3 tabular-nums">
              {formatCoordinate(state.lat, 'lat')} · {formatCoordinate(state.lon, 'lon')} · précision {state.accuracy} m
            </p>
            <button
              type="button"
              onClick={() => copy(formatDecimal(state.lat, state.lon))}
              className="mt-1 inline-flex min-h-10 items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-snow-2 underline-offset-4 hover:text-snow hover:underline"
            >
              <ClipboardDocumentIcon className="size-4" aria-hidden="true" />
              Copier
            </button>
          </div>
        )}
        {state.status === 'error' && <p className="text-sm text-snow-2">{state.message}</p>}
      </div>
    </div>
  );
}
