'use client';

import React, { use, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { gpx as parseGpxToGeoJson } from '@tmcw/togeojson';
import { ArrowTopRightOnSquareIcon, CheckCircleIcon, ExclamationTriangleIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Button } from '@/app/components/ui/Button';
import { encodeTrackPolyline } from '@/app/lib/polyline';
import { computeDirectionFromCoords, LABELS, parseDirection } from '@/app/utils/direction';
import type { Trace } from '@/app/types';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminSection from '../../../components/AdminSection';
import AdminFormActions from '../../../components/AdminFormActions';
import {
  adminBandClass,
  adminBandTitleClass,
  adminCardClass,
  adminCardTitleClass,
  adminEyebrowClass,
  adminInsetClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
  adminStatValueClass,
} from '../../../components/admin-ui';
import { cn } from '@/app/utils/cn';
import { AdminField, AdminFileInput, AdminInput, AdminSelect, AdminTextarea } from '../../../components/AdminFields';
import { TraceLinkFeedback, useTraceLinkCheck } from '../../../components/TraceLinkValidator';
import { classifyTraceLink, isBlockingTraceLink } from '@/app/lib/trace-link-validation';
import { formatNumber } from '@/app/utils/format';
import { practiceRun } from '@/app/lib/practice-club/tab';

// Leaflet needs the browser.
const MapPreview = dynamic(() => import('@/app/components/ui/MapPreview'), { ssr: false });

/** Save and error lines above the form, as on the other admin forms. */
const alertErrorClass =
  'flex items-center gap-2 rounded-md border border-brand/30 bg-brand-tint px-4 py-3 text-xs font-semibold text-brand-strong dark:bg-brand/15 dark:text-brand-soft';
const alertSuccessClass =
  'flex items-center gap-2 rounded-md border border-vert/30 bg-vert-tint px-4 py-3 text-xs font-semibold text-vert-strong dark:bg-vert/15 dark:text-vert-vif';

type SurfaceType = 'route' | 'gravel' | 'vtt' | 'mixte';
type TraceStatus = 'Done' | 'To Do' | 'To rate' | 'In Progress' | 'Archive';

function computeGeoStats(geoJson: ReturnType<typeof parseGpxToGeoJson>): {
  distanceKm: number;
  elevationM: number;
  latLngs: [number, number][];
} {
  let meters = 0;
  let elevation = 0;
  const latLngs: [number, number][] = [];

  const haversine = (a: number[], b: number[]): number => {
    const R = 6371e3;
    const lat1 = (a[1] * Math.PI) / 180;
    const lat2 = (b[1] * Math.PI) / 180;
    const dLat = ((b[1] - a[1]) * Math.PI) / 180;
    const dLon = ((b[0] - a[0]) * Math.PI) / 180;
    const s =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  };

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
      for (let i = 0; i < coords.length; i++) {
        const pt = coords[i];
        if (Number.isFinite(pt[1]) && Number.isFinite(pt[0])) {
          latLngs.push([pt[1], pt[0]]);
        }
        if (i < coords.length - 1) {
          const next = coords[i + 1];
          meters += haversine(pt, next);
          if (pt.length > 2 && next.length > 2 && Number.isFinite(pt[2]) && Number.isFinite(next[2])) {
            const diff = next[2] - pt[2];
            if (diff > 0) elevation += diff;
          }
        }
      }
    }
  }

  return {
    distanceKm: Math.round((meters / 1000) * 10) / 10,
    elevationM: Math.round(elevation),
    latLngs,
  };
}

/** Common link input attributes: disable autocorrect/autocapitalize/spellcheck on URLs. */
const linkInputProps = {
  inputMode: 'url' as const,
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
};

/**
 * Back-office editor of a route sheet (`/admin/traces/[id]/edit`, section Traces & Parcours).
 * proxy.ts guards the path; the PATCH / DELETE API checks the `traces` section again.
 * Left: what the sheet says (identity, profile, terrain, description, links). Right: the track
 * itself, with the GPX that replaces it.
 */
export default function AdminTraceEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): React.ReactElement {
  const { id } = use(params);
  const router = useRouter();

  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const [trace, setTrace] = useState<Trace | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [gpxSummary, setGpxSummary] = useState<string | null>(null);

  // Editable fields matching PatchTraceApiSchema
  const [name, setName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [distance, setDistance] = useState('');
  const [elevation, setElevation] = useState('');
  const [direction, setDirection] = useState('');
  const [surfaceType, setSurfaceType] = useState<SurfaceType | ''>('');
  const [roadCondition, setRoadCondition] = useState('');
  const [rating, setRating] = useState('');
  const [status, setStatus] = useState<TraceStatus | ''>('');
  const [lastDone, setLastDone] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [gpxUrl, setGpxUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [polyline, setPolyline] = useState('');
  const [gpxContent, setGpxContent] = useState('');

  const hasTrackData = Boolean(gpxContent || polyline || trace?.gpxStorageUrl);
  const mapLinkCheck = useTraceLinkCheck({
    url: mapUrl,
    context: 'map',
    hasTrackData,
  });
  const gpxLinkCheck = useTraceLinkCheck({
    url: gpxUrl,
    context: 'gpx',
  });

  useEffect(() => {
    let live = true;
    async function loadTrace(): Promise<void> {
      try {
        const res = await fetch(`/api/traces/${id}`);
        if (!res.ok) throw new Error('Parcours introuvable.');
        const data: Trace = await res.json();
        if (!live) return;

        setTrace(data);
        setName(data.name || '');
        setStart(data.start || '');
        setEnd(data.end || '');
        setDistance(typeof data.distance === 'number' ? String(data.distance) : '');
        setElevation(typeof data.elevation === 'number' ? String(data.elevation) : '');
        const parsedDir = parseDirection(data.direction);
        setDirection(parsedDir?.label || data.direction || '');
        setSurfaceType(data.surfaceType ?? '');
        setRoadCondition(typeof data.roadCondition === 'number' ? String(data.roadCondition) : '');
        setRating(data.rating || '');
        setStatus((data.status as TraceStatus) || '');
        setLastDone(data.lastDone || '');
        setMapUrl(data.mapUrl || '');
        setGpxUrl(data.gpxUrl || '');
        setPhotoUrl(data.photoUrl || '');
        setDescription(data.description || '');
        setPolyline(data.polyline || '');
      } catch (err) {
        if (live) {
          setError(err instanceof Error ? err.message : 'Impossible de charger le parcours.');
        }
      } finally {
        if (live) setLoading(false);
      }
    }
    loadTrace();
    return () => {
      live = false;
    };
  }, [id]);

  const handleGpxFile = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = String(ev.target?.result || '');
        if (!text) return;
        const xmlDoc = new DOMParser().parseFromString(text, 'text/xml');
        const geoJson = parseGpxToGeoJson(xmlDoc);
        const stats = computeGeoStats(geoJson);
        if (stats.latLngs.length < 2) {
          setError('Le fichier GPX ne contient pas assez de points de trace.');
          return;
        }
        const encoded = encodeTrackPolyline(stats.latLngs);
        setGpxContent(text);
        setPolyline(encoded);
        if (stats.distanceKm > 0) setDistance(String(stats.distanceKm));
        if (stats.elevationM >= 0) setElevation(String(stats.elevationM));
        const computedDir = computeDirectionFromCoords(stats.latLngs);
        if (computedDir) setDirection(computedDir.label);
        setGpxSummary(
          `GPX chargé (${formatNumber(stats.latLngs.length)} points · ${formatNumber(stats.distanceKm, 1)} km · ${formatNumber(stats.elevationM)} m D+)`
        );
      } catch {
        setError('Impossible de lire ce fichier GPX.');
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!trace) return;

    const mapStatic = classifyTraceLink(mapUrl, { context: 'map', hasTrackData });
    if (mapLinkCheck.isBlocked || isBlockingTraceLink(mapStatic)) {
      const msg = mapLinkCheck.result?.message || mapStatic?.message || 'Lien carte externe invalide.';
      setError(msg);
      document.getElementById('edit-map-url')?.focus();
      return;
    }
    const gpxStatic = classifyTraceLink(gpxUrl, { context: 'gpx' });
    if (gpxLinkCheck.isBlocked || isBlockingTraceLink(gpxStatic)) {
      const msg = gpxLinkCheck.result?.message || gpxStatic?.message || 'Lien GPX externe invalide.';
      setError(msg);
      document.getElementById('edit-gpx-url')?.focus();
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        start: start.trim(),
        end: end.trim(),
        distance: distance !== '' ? Number(distance) : 0,
        elevation: elevation !== '' ? Number(elevation) : 0,
        direction: direction.trim(),
        rating,
        lastDone: lastDone.trim(),
        mapUrl: mapUrl.trim(),
        gpxUrl: gpxUrl.trim(),
        photoUrl: photoUrl.trim(),
        description,
      };
      // A route without a status keeps none until the admin picks one.
      if (status) {
        payload.status = status;
      }
      if (surfaceType) {
        payload.surfaceType = surfaceType;
      }
      payload.roadCondition = roadCondition !== '' ? Number(roadCondition) : null;
      if (polyline) {
        payload.polyline = polyline;
      }
      if (gpxContent) {
        payload.gpxContent = gpxContent;
      }

      const response = await fetch(`/api/traces/${trace.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Échec de l’enregistrement.');
      }

      setSuccess(true);
      // The public page shows the real club: a practice stays in the back office.
      router.push(practiceRun() ? '/admin/traces' : `/traces/${trace.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!trace) return;
    deleteDialogRef.current?.close();
    setDeleting(true);
    setError(null);

    try {
      const response = await fetch(`/api/traces/${trace.id}`, { method: 'DELETE' });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Échec de la suppression.');
      }
      router.push('/admin/traces');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
      setDeleting(false);
    }
  };

  const sheetHref = `/traces/${trace?.id ?? id}`;

  if (loading) {
    return (
      <div className="animate-pulse space-y-6" aria-busy="true">
        <div className={cn(adminBandClass, 'h-24')} />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className={cn(adminBandClass, 'h-96 lg:col-span-8')} />
          <div className={cn(adminCardClass, 'h-72 lg:col-span-4')} />
        </div>
      </div>
    );
  }

  if (error && !trace) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          variant="compact"
          backHref="/admin/traces"
          backLabel="Retour aux traces et parcours"
          title="Modifier le parcours"
        />
        <div role="alert" className={alertErrorClass}>
          <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      </div>
    );
  }

  const directionOptions = Object.values(LABELS);
  const distanceLabel = distance !== '' ? `${formatNumber(Number(distance), 1)} km` : '—';
  const elevationLabel = elevation !== '' ? `${formatNumber(Number(elevation))} m` : '—';

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref={sheetHref}
        backLabel="Retour à la fiche du parcours"
        title="Modifier le parcours"
        description={trace?.name}
        actions={[
          {
            label: 'Voir la fiche',
            href: sheetHref,
            external: true,
            icon: ArrowTopRightOnSquareIcon,
            variant: 'secondary',
          },
        ]}
      />

      {success && (
        <div role="status" className={alertSuccessClass}>
          <CheckCircleIcon className="size-4 shrink-0" aria-hidden="true" />
          Parcours mis à jour. Redirection vers la fiche…
        </div>
      )}

      {error && (
        <div role="alert" className={alertErrorClass}>
          <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Dashboard split: the sheet in the main band, the track in a sticky side card. */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* What the sheet says */}
          <AdminSection
            id="trace-sheet"
            tone="band"
            title="Fiche du parcours"
            className="lg:col-span-8"
          >
            <div className="space-y-8">
              <FieldGroup id="trace-identity" title="Identité">
                <div className="space-y-4">
                  <AdminField label="Nom du parcours" htmlFor="edit-name" required>
                    <AdminInput
                      id="edit-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </AdminField>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <AdminField label="Départ" htmlFor="edit-start">
                      <AdminInput
                        id="edit-start"
                        type="text"
                        value={start}
                        onChange={(e) => setStart(e.target.value)}
                        placeholder="Ex. Blanmont"
                      />
                    </AdminField>
                    <AdminField label="Arrivée" htmlFor="edit-end">
                      <AdminInput
                        id="edit-end"
                        type="text"
                        value={end}
                        onChange={(e) => setEnd(e.target.value)}
                        placeholder="Ex. Blanmont"
                      />
                    </AdminField>
                  </div>
                </div>
              </FieldGroup>

              <FieldGroup
                id="trace-profile"
                title="Profil"
                description="Recalculés à l’import d’un fichier GPX ; corrigez-les à la main si besoin."
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <AdminField label="Distance (km)" htmlFor="edit-distance">
                    <AdminInput
                      id="edit-distance"
                      type="number"
                      step="0.1"
                      min="0"
                      max="1500"
                      value={distance}
                      onChange={(e) => setDistance(e.target.value)}
                      className="tabular-nums"
                    />
                  </AdminField>
                  <AdminField label="Dénivelé positif (m D+)" htmlFor="edit-elevation">
                    <AdminInput
                      id="edit-elevation"
                      type="number"
                      step="1"
                      min="0"
                      max="20000"
                      value={elevation}
                      onChange={(e) => setElevation(e.target.value)}
                      className="tabular-nums"
                    />
                  </AdminField>
                  <AdminField label="Cap / Direction" htmlFor="edit-direction">
                    <AdminSelect
                      id="edit-direction"
                      value={direction}
                      onChange={(e) => setDirection(e.target.value)}
                    >
                      <option value="">Non précisé</option>
                      {direction && !directionOptions.includes(direction) && (
                        <option value={direction}>{direction}</option>
                      )}
                      {directionOptions.map((dir) => (
                        <option key={dir} value={dir}>
                          {dir}
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminField>
                </div>
              </FieldGroup>

              <FieldGroup id="trace-terrain" title="Terrain et évaluation">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <AdminField label="Type de terrain" htmlFor="edit-surface-type">
                    <AdminSelect
                      id="edit-surface-type"
                      value={surfaceType}
                      onChange={(e) => setSurfaceType(e.target.value as SurfaceType | '')}
                    >
                      <option value="">Auto / hérité</option>
                      <option value="route">Route</option>
                      <option value="gravel">Gravier</option>
                      <option value="vtt">VTT</option>
                      <option value="mixte">Mixte</option>
                    </AdminSelect>
                  </AdminField>
                  <AdminField
                    label="État revêtement (1–7)"
                    htmlFor="edit-road-condition"
                    hint="7 : billard · 1 : impraticable"
                  >
                    <AdminSelect
                      id="edit-road-condition"
                      value={roadCondition}
                      onChange={(e) => setRoadCondition(e.target.value)}
                      className="tabular-nums"
                    >
                      <option value="">Non évalué</option>
                      {[7, 6, 5, 4, 3, 2, 1].map((score) => (
                        <option key={score} value={String(score)}>
                          {score} / 7
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminField>
                  <AdminField label="Qualité (1 à 5)" htmlFor="edit-rating">
                    <AdminSelect
                      id="edit-rating"
                      value={rating}
                      onChange={(e) => setRating(e.target.value)}
                    >
                      <option value="">Non noté</option>
                      {/* The stored value stays the emoji string; only the label is plain French. */}
                      {[1, 2, 3, 4, 5].map((score) => (
                        <option key={score} value={'⭐'.repeat(score)}>
                          {score} sur 5
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminField>
                  <AdminField label="Statut" htmlFor="edit-status">
                    <AdminSelect
                      id="edit-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as TraceStatus)}
                    >
                      {!trace?.status && <option value="">Sans statut</option>}
                      <option value="Done">Validé</option>
                      <option value="To Do">À faire</option>
                      <option value="To rate">À évaluer</option>
                      <option value="In Progress">En cours</option>
                      <option value="Archive">Archivé</option>
                    </AdminSelect>
                  </AdminField>
                  <AdminField label="Dernière sortie" htmlFor="edit-last-done">
                    <AdminInput
                      id="edit-last-done"
                      type="date"
                      value={lastDone}
                      onChange={(e) => setLastDone(e.target.value)}
                      className="tabular-nums"
                    />
                  </AdminField>
                </div>
              </FieldGroup>

              <FieldGroup id="trace-description" title="Description">
                <AdminField
                  label="Description & remarques"
                  htmlFor="edit-description"
                  hint="Secteurs pavés, ravito conseillé, points de vigilance. 2 000 caractères au plus."
                >
                  <AdminTextarea
                    id="edit-description"
                    rows={5}
                    maxLength={2000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </AdminField>
              </FieldGroup>

              <FieldGroup id="trace-links" title="Liens">
                <div className="space-y-4">
                  <AdminField
                    label="Lien carte externe (Komoot, Strava, Garmin…)"
                    htmlFor="edit-map-url"
                    hint="Garmin Connect, Komoot ou Strava : affiché sur la fiche du parcours."
                  >
                    <AdminInput
                      id="edit-map-url"
                      type="url"
                      {...linkInputProps}
                      value={mapUrl}
                      onChange={(e) => setMapUrl(e.target.value)}
                      onBlur={() => void mapLinkCheck.checkUrl()}
                      onPaste={(e) => {
                        const pasted = e.clipboardData?.getData('text')?.trim();
                        if (pasted && /^https?:\/\//i.test(pasted)) {
                          void mapLinkCheck.checkUrl(pasted);
                        }
                      }}
                      aria-invalid={mapLinkCheck.isBlocked ? 'true' : 'false'}
                      aria-describedby={
                        mapLinkCheck.status === 'checking' ||
                        Boolean(mapLinkCheck.result && (mapLinkCheck.result.severity !== 'ok' || mapLinkCheck.result.message))
                          ? 'edit-map-url-feedback'
                          : undefined
                      }
                      placeholder="https://www.komoot.com/tour/…"
                      className={mapLinkCheck.isBlocked ? 'border-brand focus:border-brand focus:ring-brand' : undefined}
                    />
                    <TraceLinkFeedback
                      id="edit-map-url-feedback"
                      status={mapLinkCheck.status}
                      result={mapLinkCheck.result}
                    />
                  </AdminField>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <AdminField label="Lien GPX externe" htmlFor="edit-gpx-url">
                      <AdminInput
                        id="edit-gpx-url"
                        type="url"
                        {...linkInputProps}
                        value={gpxUrl}
                        onChange={(e) => setGpxUrl(e.target.value)}
                        onBlur={() => void gpxLinkCheck.checkUrl()}
                        onPaste={(e) => {
                          const pasted = e.clipboardData?.getData('text')?.trim();
                          if (pasted && /^https?:\/\//i.test(pasted)) {
                            void gpxLinkCheck.checkUrl(pasted);
                          }
                        }}
                        aria-invalid={gpxLinkCheck.isBlocked ? 'true' : 'false'}
                        aria-describedby={
                          gpxLinkCheck.status === 'checking' ||
                          Boolean(gpxLinkCheck.result && (gpxLinkCheck.result.severity !== 'ok' || gpxLinkCheck.result.message))
                            ? 'edit-gpx-url-feedback'
                            : undefined
                        }
                        placeholder="https://…"
                        className={gpxLinkCheck.isBlocked ? 'border-brand focus:border-brand focus:ring-brand' : undefined}
                      />
                      <TraceLinkFeedback
                        id="edit-gpx-url-feedback"
                        status={gpxLinkCheck.status}
                        result={gpxLinkCheck.result}
                      />
                    </AdminField>
                    <AdminField label="Image de couverture (URL)" htmlFor="edit-photo-url">
                      <AdminInput
                        id="edit-photo-url"
                        type="url"
                        {...linkInputProps}
                        value={photoUrl}
                        onChange={(e) => setPhotoUrl(e.target.value)}
                        placeholder="https://…"
                      />
                    </AdminField>
                  </div>
                </div>
              </FieldGroup>
            </div>
          </AdminSection>

          {/* The track itself: stays in view while the sheet scrolls. */}
          <div className="lg:sticky lg:top-20 lg:col-span-4">
            <AdminSection id="trace-track" title="Tracé">
              <div className={cn(adminInsetClass, 'overflow-hidden')}>
                <div className="h-56 bg-paper-2 dark:bg-night-3">
                  {polyline ? (
                    <MapPreview
                      summaryPolyline={polyline}
                      interactive={false}
                      className="h-full w-full"
                    />
                  ) : (
                    <p className="flex h-full items-center justify-center px-4 text-center text-xs text-ink-3 dark:text-snow-3">
                      Aucun tracé enregistré. Importez un fichier GPX.
                    </p>
                  )}
                </div>
                {/* Track figures, read like the command bar legend. */}
                <dl className="grid grid-cols-3 divide-x divide-line border-t border-line bg-white text-center dark:divide-night-line dark:border-night-line dark:bg-night-2">
                  <div className="px-2 py-2.5">
                    <dt className={adminEyebrowClass}>Distance</dt>
                    <dd className={cn(adminStatValueClass, 'mt-0.5 text-sm')}>{distanceLabel}</dd>
                  </div>
                  <div className="px-2 py-2.5">
                    <dt className={adminEyebrowClass}>D+</dt>
                    <dd className={cn(adminStatValueClass, 'mt-0.5 text-sm')}>{elevationLabel}</dd>
                  </div>
                  <div className="px-2 py-2.5">
                    <dt className={adminEyebrowClass}>Cap</dt>
                    <dd className={cn(adminStatValueClass, 'mt-0.5 text-sm')}>
                      {direction || '—'}
                    </dd>
                  </div>
                </dl>
              </div>

              <AdminField
                className="mt-4"
                label="Remplacer le tracé"
                htmlFor="edit-gpx-file"
                hint={
                  gpxSummary ??
                  'Le fichier GPX met à jour la carte, la distance, le dénivelé et le cap.'
                }
              >
                <AdminFileInput
                  id="edit-gpx-file"
                  accept=".gpx,application/gpx+xml"
                  buttonLabel="Choisir un .gpx"
                  onChange={handleGpxFile}
                />
              </AdminField>
            </AdminSection>
          </div>
        </div>

        <AdminFormActions
          submitLabel="Enregistrer les modifications"
          isSubmitting={saving}
          cancelHref={sheetHref}
        >
          <Button
            type="button"
            variant="admin-danger"
            onClick={() => deleteDialogRef.current?.showModal()}
            disabled={deleting}
          >
            <TrashIcon className="size-4" aria-hidden="true" />
            Supprimer le parcours
          </Button>
        </AdminFormActions>
      </form>

      {/* Delete confirmation: a native modal dialog, cut like a band (ink rule, white sheet). */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-trace-title"
        onClick={(e) => {
          if (e.target === deleteDialogRef.current) deleteDialogRef.current?.close();
        }}
        className={cn(
          adminBandClass,
          'm-auto w-full max-w-md p-5 text-ink backdrop:bg-ink/50 dark:text-snow sm:p-6'
        )}
      >
        <div className={adminPanelHeadClass}>
          <h2
            id="delete-trace-title"
            className={cn(adminBandTitleClass, 'flex items-center gap-2')}
          >
            <ExclamationTriangleIcon className="size-5 shrink-0 text-brand" aria-hidden="true" />
            Supprimer ce parcours ?
          </h2>
        </div>
        <p className="mt-4 text-sm text-ink-2 dark:text-snow-2">
          Cette action est définitive. Le tracé « {name} » et ses avis sont retirés du catalogue.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button
            type="button"
            variant="admin-secondary"
            onClick={() => deleteDialogRef.current?.close()}
          >
            Annuler
          </Button>
          <Button type="button" variant="admin-danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Suppression…' : 'Confirmer la suppression'}
          </Button>
        </div>
      </dialog>
    </div>
  );
}

/**
 * A group of fields inside the sheet band: a small-caps heading (h3, under the band's h2) over a
 * hairline, the fields below. Like AdminSection tone="plain", one heading level down.
 */
function FieldGroup({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <div className={cn(adminPanelHeadClass, 'mb-4')}>
        <div className="min-w-0">
          <h3 id={`${id}-title`} className={adminCardTitleClass}>
            {title}
          </h3>
          {description && <p className={adminPanelSubtitleClass}>{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
