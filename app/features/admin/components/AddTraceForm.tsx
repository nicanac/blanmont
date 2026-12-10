'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { gpx } from '@tmcw/togeojson';
import type { GeoJsonObject } from 'geojson';
import { computeDirectionFromCoords, DIRECTION_EN_BY_CODE } from '@/app/utils/direction';
import { ADMIN_SECTION_HEADING } from '@/app/admin/components/AdminSection';
import {
  adminBandClass,
  adminBandTitleClass,
  adminEyebrowClass,
  adminInsetClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
} from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
import { Button } from '@/app/components/ui/Button';
import { UploadProgress } from '@/app/components/ui/UploadProgress';
import AdminFormActions from '@/app/admin/components/AdminFormActions';
import {
  AdminField,
  AdminFileInput,
  AdminInput,
  AdminSelect,
  AdminTextarea,
} from '@/app/admin/components/AdminFields';
import { TraceLinkFeedback, useTraceLinkCheck } from '@/app/admin/components/TraceLinkValidator';
import { classifyTraceLink, isBlockingTraceLink } from '@/app/lib/trace-link-validation';
import { suggestTraceName } from '@/app/features/import/traceName';
import { extractElevationProfile, parseGpx } from '@/app/lib/gpx-parse';
import ElevationProfile from '@/app/features/traces/components/ElevationProfile';
import { polylineStart } from '../trace-duplicates';
import SimilarTracesWarning from './SimilarTracesWarning';
import {
  joinFrench,
  prefilledFieldLabels,
  todayInBrussels,
  TRACE_LINK_SOURCE_LABELS,
  type TraceLinkPrefill,
  type TraceSurfaceType,
} from '../trace-link';

type GpxGeoJson = ReturnType<typeof gpx>;

/**
 * What the admin is about to save, read once from the track: the elevation profile (from the
 * full GPX, when there is one) and the departure point (GPX first point, else the polyline's).
 */
export function trackPreview(
  gpxContent: string | null,
  polyline: string
): { profile: [number, number][]; start: [number, number] | null } {
  if (gpxContent) {
    const parsed = parseGpx(gpxContent);
    const first = parsed?.lines.find((l) => l.length > 0)?.[0];
    return {
      profile: parsed ? extractElevationProfile(parsed.lines) : [],
      start: first ? [first[1], first[0]] : polylineStart(polyline),
    };
  }
  return { profile: [], start: polylineStart(polyline) };
}

/** "104,5" or "104.5" as a number of km; undefined when empty or not a number. */
function kmValue(value: string): number | undefined {
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

// Leaflet touches window: client only.
const MapPreview = dynamic(() => import('./MapPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-paper-2 text-xs text-ink-3 dark:bg-night dark:text-snow-3">
      Chargement de la carte…
    </div>
  ),
});

interface FormState {
  name: string;
  date: string;
  distance: string;
  elevation: string;
  direction: string;
  start: string;
  end: string;
  /** Online map link (Komoot, Garmin, Strava…), saved as the trace's `mapUrl`. */
  komootLink: string;
  gpxLink: string;
  photoLink: string;
  roadQuality: string;
  surfaceType: TraceSurfaceType | '';
  rating: string;
  status: string;
  note: string;
}

/** What the map shows: the uploaded file, or the track read from the link. */
type Track = { kind: 'geojson'; data: GpxGeoJson } | { kind: 'polyline'; value: string };

export interface AddTraceFormProps {
  /** Values read from the pasted link; null or absent = manual entry. */
  prefill?: TraceLinkPrefill | null;
  /** A pasted link that could not be read: kept as the map link of the trace. */
  fallbackLink?: string;
  /** Back to the link step (« Changer de lien »). */
  onChangeLink?: () => void;
  /** The trace was saved. */
  onCreated?: (trace: { id: string; name: string }) => void;
}

function initialState(prefill: TraceLinkPrefill | null | undefined, fallbackLink?: string): FormState {
  return {
    name: prefill?.name ?? '',
    date: prefill?.date ?? todayInBrussels(),
    distance: prefill?.distanceKm !== undefined ? String(prefill.distanceKm) : '',
    elevation: prefill?.elevationM !== undefined ? String(prefill.elevationM) : '',
    direction: prefill?.direction ?? '',
    start: prefill?.start ?? '',
    end: prefill?.end ?? '',
    komootLink: prefill?.url ?? fallbackLink ?? '',
    gpxLink: prefill?.gpxLink ?? '',
    photoLink: prefill?.photoLink ?? '',
    roadQuality: '',
    surfaceType: prefill?.surfaceType ?? '',
    rating: '',
    status: 'Done',
    note: prefill?.note ?? '',
  };
}

/** Komoot's own embedded map, for a Komoot link typed by hand when no track is loaded. */
function komootEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!/(^|\.)komoot\.[a-z]+$/i.test(parsed.hostname)) return null;
    const match = parsed.pathname.match(/(.*\/tour\/\d+)/);
    return match ? `${parsed.origin}${match[1]}/embed?profile=1` : null;
  } catch {
    return null;
  }
}

/** Length (m), positive climb (m) and [lat, lon] points of a parsed GPX. */
function gpxStats(geoJson: GpxGeoJson): {
  totalDistance: number;
  totalElevation: number;
  latLngs: [number, number][];
} {
  const R = 6371e3;
  const rad = (d: number): number => (d * Math.PI) / 180;
  let totalDistance = 0;
  let totalElevation = 0;
  const latLngs: [number, number][] = [];
  for (const feature of geoJson.features ?? []) {
    const geom = feature.geometry;
    if (!geom) continue;
    const lines =
      geom.type === 'LineString'
        ? [geom.coordinates as number[][]]
        : geom.type === 'MultiLineString'
          ? (geom.coordinates as number[][][])
          : [];
    for (const coords of lines) {
      coords.forEach((pt, i) => {
        if (Number.isFinite(pt[1]) && Number.isFinite(pt[0])) latLngs.push([pt[1], pt[0]]);
        const next = coords[i + 1];
        if (!next) return;
        const a =
          Math.sin(rad(next[1] - pt[1]) / 2) ** 2 +
          Math.cos(rad(pt[1])) * Math.cos(rad(next[1])) * Math.sin(rad(next[0] - pt[0]) / 2) ** 2;
        totalDistance += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        if (pt.length > 2 && next.length > 2 && next[2] > pt[2]) totalElevation += next[2] - pt[2];
      });
    }
  }
  return { totalDistance, totalElevation, latLngs };
}

/** « 104,7 » : French decimal comma for the figures printed over the map. */
const frenchNumber = (value: string): string => value.replace('.', ',');

const linkInputProps = {
  inputMode: 'url' as const,
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
};

/**
 * Step 2 of « Ajouter un parcours »: every field of the trace, prefilled from the link of step 1
 * when there was one, for the admin to check and complete before saving.
 */
export default function AddTraceForm({
  prefill = null,
  fallbackLink,
  onChangeLink,
  onCreated,
}: AddTraceFormProps): React.ReactElement {
  const [formData, setFormData] = useState<FormState>(() => initialState(prefill, fallbackLink));
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [track, setTrack] = useState<Track | null>(() =>
    prefill?.polyline ? { kind: 'polyline', value: prefill.polyline } : null
  );
  const [polyline, setPolyline] = useState(prefill?.polyline ?? '');
  const [gpxContent, setGpxContent] = useState<string | null>(prefill?.gpxContent ?? null);
  const [isParsingGpx, setIsParsingGpx] = useState(false);
  const [fileError, setFileError] = useState('');
  const [mapKey, setMapKey] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const preview = useMemo(() => trackPreview(gpxContent, polyline), [gpxContent, polyline]);
  const hasTrackData = Boolean(gpxContent || polyline);

  const mapLinkCheck = useTraceLinkCheck({
    url: formData.komootLink,
    context: 'map',
    hasTrackData,
  });
  const gpxLinkCheck = useTraceLinkCheck({
    url: formData.gpxLink,
    context: 'gpx',
  });

  // Coming from the link step: focus moves to this step so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (onChangeLink) headingRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the step opens
  }, []);

  const handleChange = (e: { target: { name: string; value: string } }): void => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const mapStatic = classifyTraceLink(formData.komootLink, { context: 'map', hasTrackData });
    if (mapLinkCheck.isBlocked || isBlockingTraceLink(mapStatic)) {
      const msg = mapLinkCheck.result?.message || mapStatic?.message || 'Lien du parcours invalide.';
      setStatus('error');
      setMessage(msg);
      document.getElementById('trace-komoot-link')?.focus();
      return;
    }
    const gpxStatic = classifyTraceLink(formData.gpxLink, { context: 'gpx' });
    if (gpxLinkCheck.isBlocked || isBlockingTraceLink(gpxStatic)) {
      const msg = gpxLinkCheck.result?.message || gpxStatic?.message || 'Lien GPX invalide.';
      setStatus('error');
      setMessage(msg);
      document.getElementById('trace-gpx-link')?.focus();
      return;
    }

    setStatus('loading');
    setMessage('');

    try {
      const payload = {
        ...formData,
        distance: formData.distance !== '' ? Number(formData.distance) : undefined,
        elevation: formData.elevation !== '' ? Number(formData.elevation) : undefined,
        surfaceType: formData.surfaceType || undefined,
        // The full GPX when there is one (it carries the line); the link's line alone otherwise.
        gpxContent: gpxContent || undefined,
        polyline: !gpxContent && polyline ? polyline : undefined,
      };

      const res = await fetch('/api/admin/add-trace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { id?: string; error?: string; details?: { message?: string }[] };

      if (!res.ok || !data.id) {
        const detail = data.details?.map((d) => d.message).filter(Boolean).join(' · ');
        throw new Error(
          detail
            ? `Vérifiez les champs : ${detail}`
            : 'Le parcours n’a pas pu être enregistré. Réessayez dans un instant.'
        );
      }

      setStatus('success');
      setMessage('Parcours ajouté.');
      onCreated?.({ id: data.id, name: formData.name.trim() });
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : String(err));
    }
  };

  // A GPX file replaces whatever the link gave: track, distance, climb and direction.
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsingGpx(true);
    setFileError('');
    const reader = new FileReader();
    reader.onerror = () => {
      setFileError('Impossible de lire le fichier GPX. Réessayez.');
      setIsParsingGpx(false);
    };
    reader.onabort = () => {
      setFileError('Lecture du fichier GPX annulée.');
      setIsParsingGpx(false);
    };
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) throw new Error('empty GPX');
        const geoJson = gpx(new DOMParser().parseFromString(text, 'text/xml'));
        const { totalDistance, totalElevation, latLngs } = gpxStats(geoJson);
        if (latLngs.length < 2) throw new Error('no track');

        setGpxContent(text);
        setPolyline('');
        setTrack({ kind: 'geojson', data: geoJson });
        setMapKey((k) => k + 1);

        const heading = computeDirectionFromCoords(latLngs);
        const direction = heading ? DIRECTION_EN_BY_CODE[heading.code] : undefined;
        const distanceKm = totalDistance / 1000;
        const trackName = geoJson.features.find((f) => typeof f.properties?.name === 'string')?.properties?.name;
        setFormData((prev) => ({
          ...prev,
          name:
            prev.name ||
            suggestTraceName(typeof trackName === 'string' ? trackName : '', { distanceKm, direction }),
          distance: distanceKm.toFixed(1),
          elevation: Math.round(totalElevation).toString(),
          direction: direction ?? prev.direction,
        }));
      } catch (err) {
        console.error('Error parsing GPX:', err);
        setFileError('Ce fichier ne contient pas de tracé lisible. Vérifiez qu’il s’agit d’un fichier .gpx.');
      } finally {
        setIsParsingGpx(false);
      }
    };
    reader.readAsText(file);
  };

  const embedUrl = track ? null : komootEmbedUrl(formData.komootLink);
  const filled = prefill ? prefilledFieldLabels(prefill) : [];
  const mapHasFeedback =
    mapLinkCheck.status === 'checking' ||
    Boolean(mapLinkCheck.result && (mapLinkCheck.result.severity !== 'ok' || mapLinkCheck.result.message));
  const gpxHasFeedback =
    gpxLinkCheck.status === 'checking' ||
    Boolean(gpxLinkCheck.result && (gpxLinkCheck.result.severity !== 'ok' || gpxLinkCheck.result.message));

  return (
    <section className={cn(adminBandClass, 'overflow-hidden')} aria-labelledby="add-trace-details-title">
      <div className={cn(adminPanelHeadClass, 'px-5 py-4')}>
        <div className="min-w-0">
          <h2
            id="add-trace-details-title"
            ref={headingRef}
            tabIndex={-1}
            className={cn(adminBandTitleClass, 'outline-none')}
          >
            {prefill ? 'Vérifier et compléter' : 'Détails du parcours'}
          </h2>
          <p className={adminPanelSubtitleClass}>
            {prefill
              ? `Prérempli depuis ${TRACE_LINK_SOURCE_LABELS[prefill.source]}.`
              : fallbackLink
                ? 'Le lien n’a pas pu être lu : il est gardé comme lien du parcours.'
                : 'Saisie à la main.'}
          </p>
        </div>
        {onChangeLink && (
          <Button type="button" variant="admin-secondary" size="sm" onClick={onChangeLink}>
            {prefill || fallbackLink ? 'Changer de lien' : 'Partir d’un lien'}
          </Button>
        )}
      </div>

      {filled.length > 0 && (
        <p className="border-b border-line bg-paper-2 px-5 py-3 text-xs text-ink-2 dark:border-night-line dark:bg-night dark:text-snow-2">
          <span className="font-semibold text-ink dark:text-snow">Lu sur le lien : </span>
          {joinFrench(filled)}. Vérifiez ces valeurs, puis complétez la note et la qualité de la route.
        </p>
      )}

      {(track || embedUrl) && (
        <div className="relative h-64 w-full border-b border-line bg-paper dark:border-night-line dark:bg-night-2 sm:h-80 lg:h-96">
          {track?.kind === 'geojson' && <MapPreview key={mapKey} geoJson={track.data as GeoJsonObject} />}
          {track?.kind === 'polyline' && <MapPreview key={mapKey} summaryPolyline={track.value} />}
          {!track && embedUrl && (
            <iframe
              src={embedUrl}
              title="Carte Komoot du parcours"
              className="absolute inset-0 h-full w-full border-0"
              allowFullScreen
            />
          )}
          {(formData.distance || formData.elevation) && (
            <dl className="absolute right-4 bottom-4 z-[400] flex gap-4 rounded-md border border-line bg-white p-3 text-xs dark:border-night-line dark:bg-night-2">
              <div>
                <dt className={adminEyebrowClass}>Distance</dt>
                <dd className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">
                  {formData.distance ? `${frenchNumber(formData.distance)}\u00a0km` : '–'}
                </dd>
              </div>
              <div>
                <dt className={adminEyebrowClass}>Dénivelé</dt>
                <dd className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">
                  {formData.elevation ? `${formData.elevation}\u00a0m` : '–'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      )}

      {/* Elevation of the track about to be saved (full GPX only: a polyline carries no altitude). */}
      {preview.profile.length > 1 && (
        <ElevationProfile points={preview.profile} totalDistanceKm={kmValue(formData.distance)} />
      )}

      <div className="px-5 pt-5 empty:hidden sm:px-6">
        <SimilarTracesWarning
          candidate={{ name: formData.name, distanceKm: kmValue(formData.distance), start: preview.start }}
        />
      </div>

      <form onSubmit={handleSubmit} className="space-y-8 p-5 sm:p-6" aria-labelledby="add-trace-details-title">
        <fieldset className="min-w-0">
          <legend className={`${ADMIN_SECTION_HEADING} mb-4`}>Informations générales</legend>
          <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-6">
            <AdminField
              className="sm:col-span-4"
              label="Nom du parcours"
              htmlFor="trace-name"
              required
              hint={
                prefill?.sourceName
                  ? `Nom proposé : l’original (« ${prefill.sourceName} ») ne décrit pas le parcours.`
                  : undefined
              }
            >
              <AdminInput id="trace-name" type="text" name="name" required value={formData.name} onChange={handleChange} />
            </AdminField>

            <AdminField
              className="sm:col-span-2"
              label="Date"
              htmlFor="trace-date"
              required
              hint={prefill?.date ? 'Date de l’activité.' : 'Aujourd’hui par défaut.'}
            >
              <AdminInput id="trace-date" type="date" name="date" required value={formData.date} onChange={handleChange} />
            </AdminField>

            <AdminField className="sm:col-span-3" label="Statut" htmlFor="trace-status">
              <AdminSelect id="trace-status" name="status" value={formData.status} onChange={handleChange}>
                <option value="Done">Terminé</option>
                <option value="To rate">À noter</option>
                <option value="In Progress">En cours</option>
              </AdminSelect>
            </AdminField>
          </div>
        </fieldset>

        <fieldset className="min-w-0 border-t border-line pt-8 dark:border-night-line">
          <legend className={`${ADMIN_SECTION_HEADING} float-left mb-4 w-full`}>Localisation et stats</legend>
          <div className="clear-left grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-6">
            <div className={cn(adminInsetClass, 'col-span-full p-4')}>
              <AdminField
                label={gpxContent || polyline ? 'Remplacer le tracé par un fichier GPX' : 'Importer un fichier GPX'}
                htmlFor="trace-gpx-upload"
                hint={
                  isParsingGpx
                    ? 'Lecture du fichier GPX…'
                    : 'Calcule la distance, le dénivelé et la direction, et affiche la carte.'
                }
                error={fileError || undefined}
              >
                <AdminFileInput id="trace-gpx-upload" accept=".gpx" onChange={handleFileUpload} disabled={isParsingGpx || status === 'loading'} />
                {isParsingGpx && <UploadProgress className="mt-3" value={null} label="Lecture et analyse du fichier GPX…" />}
              </AdminField>
            </div>

            <AdminField className="sm:col-span-2" label="Direction" htmlFor="trace-direction">
              <AdminSelect id="trace-direction" name="direction" value={formData.direction} onChange={handleChange}>
                <option value="">Choisir…</option>
                <option value="North">↑ Nord</option>
                <option value="South">↓ Sud</option>
                <option value="East">→ Est</option>
                <option value="West">← Ouest</option>
                <option value="North-East">↗ Nord-Est</option>
                <option value="North-West">↖ Nord-Ouest</option>
                <option value="South-East">↘ Sud-Est</option>
                <option value="South-West">↙ Sud-Ouest</option>
              </AdminSelect>
            </AdminField>

            <AdminField className="sm:col-span-2" label="Départ" htmlFor="trace-start">
              <AdminInput
                id="trace-start"
                type="text"
                name="start"
                placeholder="Blanmont"
                value={formData.start}
                onChange={handleChange}
              />
            </AdminField>

            <AdminField className="sm:col-span-2" label="Arrivée" htmlFor="trace-end">
              <AdminInput
                id="trace-end"
                type="text"
                name="end"
                placeholder="Blanmont"
                value={formData.end}
                onChange={handleChange}
              />
            </AdminField>

            <AdminField className="sm:col-span-3" label="Distance (km)" htmlFor="trace-distance">
              <AdminInput
                id="trace-distance"
                type="number"
                inputMode="decimal"
                name="distance"
                step="0.1"
                min="0"
                className="tabular-nums"
                value={formData.distance}
                onChange={handleChange}
              />
            </AdminField>

            <AdminField className="sm:col-span-3" label="Dénivelé positif (m)" htmlFor="trace-elevation">
              <AdminInput
                id="trace-elevation"
                type="number"
                inputMode="numeric"
                name="elevation"
                min="0"
                className="tabular-nums"
                value={formData.elevation}
                onChange={handleChange}
              />
            </AdminField>
          </div>
        </fieldset>

        <fieldset className="min-w-0 border-t border-line pt-8 dark:border-night-line">
          <legend className={`${ADMIN_SECTION_HEADING} float-left mb-4 w-full`}>Évaluation</legend>
          <div className="clear-left grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-6">
            <AdminField className="sm:col-span-2" label="Type de terrain" htmlFor="trace-surface-type">
              <AdminSelect id="trace-surface-type" name="surfaceType" value={formData.surfaceType} onChange={handleChange}>
                <option value="">Non précisé</option>
                <option value="route">Route</option>
                <option value="gravel">Gravier</option>
                <option value="vtt">VTT</option>
                <option value="mixte">Mixte</option>
              </AdminSelect>
            </AdminField>
            <AdminField className="sm:col-span-2" label="Qualité de la route" htmlFor="trace-road-quality">
              <AdminSelect id="trace-road-quality" name="roadQuality" value={formData.roadQuality} onChange={handleChange}>
                <option value="">Choisir…</option>
                <option value="1 - bad">1 – mauvaise</option>
                <option value="2 - bad -> average">2 – mauvaise à moyenne</option>
                <option value="3 - average -> good">3 – moyenne à bonne</option>
                <option value="4 - good">4 – bonne</option>
                <option value="5 - good -> very good">5 – bonne à très bonne</option>
                <option value="6 - very good -> excellent">6 – très bonne à excellente</option>
                <option value="7 - Excellent">7 – excellente</option>
              </AdminSelect>
            </AdminField>
            <AdminField className="sm:col-span-2" label="Note globale" htmlFor="trace-rating">
              <AdminSelect id="trace-rating" name="rating" value={formData.rating} onChange={handleChange}>
                <option value="">Choisir…</option>
                <option value="⭐">1 étoile</option>
                <option value="⭐⭐">2 étoiles</option>
                <option value="⭐⭐⭐">3 étoiles</option>
                <option value="⭐⭐⭐⭐">4 étoiles</option>
                <option value="⭐⭐⭐⭐⭐">5 étoiles</option>
              </AdminSelect>
            </AdminField>
            <AdminField className="col-span-full" label="Notes et remarques" htmlFor="trace-note">
              <AdminTextarea id="trace-note" name="note" rows={3} value={formData.note} onChange={handleChange} />
            </AdminField>
          </div>
        </fieldset>

        <fieldset className="min-w-0 border-t border-line pt-8 dark:border-night-line">
          <legend className={`${ADMIN_SECTION_HEADING} float-left mb-4 w-full`}>Liens</legend>
          <div className="clear-left grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-6">
            <AdminField
              className="col-span-full"
              label="Lien du parcours en ligne"
              htmlFor="trace-komoot-link"
              hint="Garmin Connect, Komoot ou Strava : affiché sur la fiche du parcours."
            >
              <AdminInput
                id="trace-komoot-link"
                type="url"
                name="komootLink"
                {...linkInputProps}
                placeholder="https://connect.garmin.com/app/course/…"
                value={formData.komootLink}
                onChange={handleChange}
                onBlur={() => void mapLinkCheck.checkUrl()}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData('text')?.trim();
                  if (pasted && /^https?:\/\//i.test(pasted)) {
                    void mapLinkCheck.checkUrl(pasted);
                  }
                }}
                aria-invalid={mapLinkCheck.isBlocked ? 'true' : 'false'}
                aria-describedby={mapHasFeedback ? 'trace-komoot-link-feedback' : undefined}
                className={mapLinkCheck.isBlocked ? 'border-brand focus:border-brand focus:ring-brand' : undefined}
              />
              <TraceLinkFeedback
                id="trace-komoot-link-feedback"
                status={mapLinkCheck.status}
                result={mapLinkCheck.result}
              />
            </AdminField>
            <AdminField
              className="sm:col-span-3"
              label="Fichier GPX (lien de téléchargement)"
              htmlFor="trace-gpx-link"
              hint="Facultatif : le GPX du tracé est déjà gardé avec le parcours."
            >
              <AdminInput
                id="trace-gpx-link"
                type="url"
                name="gpxLink"
                {...linkInputProps}
                value={formData.gpxLink}
                onChange={handleChange}
                onBlur={() => void gpxLinkCheck.checkUrl()}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData('text')?.trim();
                  if (pasted && /^https?:\/\//i.test(pasted)) {
                    void gpxLinkCheck.checkUrl(pasted);
                  }
                }}
                aria-invalid={gpxLinkCheck.isBlocked ? 'true' : 'false'}
                aria-describedby={gpxHasFeedback ? 'trace-gpx-link-feedback' : undefined}
                className={gpxLinkCheck.isBlocked ? 'border-brand focus:border-brand focus:ring-brand' : undefined}
              />
              <TraceLinkFeedback
                id="trace-gpx-link-feedback"
                status={gpxLinkCheck.status}
                result={gpxLinkCheck.result}
              />
            </AdminField>
            <AdminField
              className="sm:col-span-3"
              label="Photo (lien)"
              htmlFor="trace-photo-link"
              hint="Sans photo, une carte du tracé est générée."
            >
              <AdminInput
                id="trace-photo-link"
                type="url"
                name="photoLink"
                {...linkInputProps}
                value={formData.photoLink}
                onChange={handleChange}
              />
            </AdminField>
          </div>
        </fieldset>

        <div className="space-y-3">
          {status === 'loading' && <UploadProgress value={null} label="Envoi et enregistrement du parcours…" />}
          <AdminFormActions
            cancelHref="/admin/traces"
            submitLabel="Ajouter le parcours"
            submittingLabel="Enregistrement…"
            isSubmitting={status === 'loading'}
            submitDisabled={isParsingGpx}
          />
          <p role="status" className="text-center text-sm font-semibold text-vert-strong dark:text-vert-vif">
            {status === 'success' ? message : ''}
          </p>
          {status === 'error' && (
            <p role="alert" className="text-center text-sm font-semibold text-brand-strong dark:text-brand-soft">
              {message}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
