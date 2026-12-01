'use client';

import { use, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { gpx as parseGpxToGeoJson } from '@tmcw/togeojson';
import {
  ArrowLeftIcon,
  ArrowUpTrayIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '@/app/context/AuthContext';
import { useMyAdminAccess } from '@/app/admin/components/useMyAdminAccess';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { encodeTrackPolyline } from '@/app/lib/polyline';
import { cn } from '@/app/utils/cn';
import { computeDirectionFromCoords, LABELS, parseDirection } from '@/app/utils/direction';
import type { Trace } from '@/app/types';

type SurfaceType = 'route' | 'gravel' | 'vtt' | 'mixte';
type TraceStatus = 'Done' | 'To Do' | 'To rate' | 'In Progress' | 'Archive';

const INPUT_CLASS =
  'min-h-11 w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-3 dark:text-snow dark:placeholder:text-snow-3';
const LABEL_CLASS =
  'mb-1.5 block font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-2 dark:text-snow-2';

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

/**
 * Protected route sheet editor (`/traces/[id]/edit`): accessible only to full admins
 * or delegated `traces` section officers (`verifySectionRequest(req, 'traces')` on the API).
 */
export default function TraceEditPage({ params }: { params: Promise<{ id: string }> }): React.ReactElement {
  const { id } = use(params);
  const router = useRouter();
  const { user, isAdmin, isLoading: authLoading } = useAuth();
  const access = useMyAdminAccess(isAdmin ? null : user?.id);
  const accessLoading = authLoading || Boolean(user && !isAdmin && access === null);
  const canManage = Boolean(isAdmin || access?.sections.includes('traces'));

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
  const [status, setStatus] = useState<TraceStatus>('Done');
  const [lastDone, setLastDone] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [gpxUrl, setGpxUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [polyline, setPolyline] = useState('');
  const [gpxContent, setGpxContent] = useState('');

  useEffect(() => {
    if (accessLoading || !canManage) return;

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
        setStatus((data.status as TraceStatus) || 'Done');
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
  }, [id, accessLoading, canManage]);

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
          `GPX chargé (${stats.latLngs.length} pts · ${stats.distanceKm} km · ${stats.elevationM} m D+)`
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
        status,
        lastDone: lastDone.trim(),
        mapUrl: mapUrl.trim(),
        gpxUrl: gpxUrl.trim(),
        photoUrl: photoUrl.trim(),
        description,
      };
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
      router.push(`/traces/${trace.id}`);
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
      router.push('/traces');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
      setDeleting(false);
    }
  };

  const isLoadingPage = accessLoading || (canManage && loading);

  if (isLoadingPage) {
    return (
      <div className="min-h-screen bg-paper px-4 py-12 text-ink dark:bg-night dark:text-snow">
        <div className="mx-auto max-w-3xl animate-pulse space-y-4">
          <div className="h-7 w-48 rounded bg-paper-2 dark:bg-night-3" />
          <div className="h-96 rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2" />
        </div>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="min-h-screen bg-paper px-4 py-16 text-ink dark:bg-night dark:text-snow">
        <div className="mx-auto max-w-lg rounded-md border border-line bg-white p-6 dark:border-night-line dark:bg-night-2">
          <h1 className="font-wide text-xl font-extrabold uppercase text-ink dark:text-snow">
            Accès restreint
          </h1>
          <p className="mt-2 text-sm text-ink-3 dark:text-snow-3">
            La modification d’un parcours est réservée aux administrateurs et aux responsables de la
            section Parcours.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={`/traces/${id}`} className={buttonVariants({ variant: 'secondary' })}>
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              Retour à la fiche
            </Link>
            {!user && (
              <Link href="/login" className={buttonVariants()}>
                Se connecter
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (error && !trace) {
    return (
      <div className="min-h-screen bg-paper px-4 py-12 text-ink dark:bg-night dark:text-snow">
        <div className="mx-auto max-w-2xl space-y-4">
          <div
            role="alert"
            className="rounded-md border border-brand/40 bg-brand-tint p-4 text-sm font-medium text-brand-strong dark:bg-brand/15 dark:text-brand-soft"
          >
            {error}
          </div>
          <Link href="/traces" className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            Retour au catalogue
          </Link>
        </div>
      </div>
    );
  }

  const directionOptions = Object.values(LABELS);

  return (
    <div className="min-h-screen bg-paper px-4 py-10 text-ink transition-colors duration-200 sm:px-6 lg:px-8 dark:bg-night dark:text-snow">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5 dark:border-night-line">
          <div>
            <Link
              href={`/traces/${trace?.id ?? id}`}
              className="mb-2 inline-flex items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
              Retour au parcours
            </Link>
            <h1 className="font-wide text-2xl font-extrabold uppercase text-ink sm:text-3xl dark:text-snow">
              Modifier le parcours
            </h1>
          </div>

          <Button
            type="button"
            variant="admin-danger"
            size="sm"
            onClick={() => deleteDialogRef.current?.showModal()}
            disabled={deleting}
          >
            <TrashIcon className="size-4" aria-hidden="true" />
            Supprimer
          </Button>
        </div>

        {success && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-vert/40 bg-bois px-4 py-3 text-sm font-medium text-vert dark:bg-vert/15 dark:text-snow"
          >
            <CheckCircleIcon className="size-5 shrink-0" aria-hidden="true" />
            Parcours mis à jour. Redirection vers la fiche…
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-brand/40 bg-brand-tint px-4 py-3 text-sm font-medium text-brand-strong dark:bg-brand/15 dark:text-brand-soft"
          >
            <ExclamationTriangleIcon className="size-5 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="space-y-8 rounded-md border border-line bg-white p-6 dark:border-night-line dark:bg-night-2"
        >
          {/* Identité & Itinéraire */}
          <fieldset className="space-y-4">
            <legend className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Identité & itinéraire
            </legend>

            <div>
              <label htmlFor="edit-name" className={LABEL_CLASS}>
                Nom du parcours *
              </label>
              <input
                id="edit-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-start" className={LABEL_CLASS}>
                  Départ
                </label>
                <input
                  id="edit-start"
                  type="text"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  placeholder="Ex. Blanmont"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="edit-end" className={LABEL_CLASS}>
                  Arrivée
                </label>
                <input
                  id="edit-end"
                  type="text"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  placeholder="Ex. Blanmont"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="edit-distance" className={LABEL_CLASS}>
                  Distance (km)
                </label>
                <input
                  id="edit-distance"
                  type="number"
                  step="0.1"
                  min="0"
                  max="1500"
                  value={distance}
                  onChange={(e) => setDistance(e.target.value)}
                  className={cn(INPUT_CLASS, 'tabular-nums')}
                />
              </div>
              <div>
                <label htmlFor="edit-elevation" className={LABEL_CLASS}>
                  Dénivelé positif (m D+)
                </label>
                <input
                  id="edit-elevation"
                  type="number"
                  step="1"
                  min="0"
                  max="20000"
                  value={elevation}
                  onChange={(e) => setElevation(e.target.value)}
                  className={cn(INPUT_CLASS, 'tabular-nums')}
                />
              </div>
              <div>
                <label htmlFor="edit-direction" className={LABEL_CLASS}>
                  Cap / Direction
                </label>
                <select
                  id="edit-direction"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value)}
                  className={INPUT_CLASS}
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
                </select>
              </div>
            </div>
          </fieldset>

          {/* Terrain & État */}
          <fieldset className="space-y-4 border-t border-line pt-6 dark:border-night-line">
            <legend className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Terrain & notation peloton
            </legend>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="edit-surface-type" className={LABEL_CLASS}>
                  Type de terrain
                </label>
                <select
                  id="edit-surface-type"
                  value={surfaceType}
                  onChange={(e) => setSurfaceType(e.target.value as SurfaceType | '')}
                  className={INPUT_CLASS}
                >
                  <option value="">Auto / hérité</option>
                  <option value="route">Route</option>
                  <option value="gravel">Gravel</option>
                  <option value="vtt">VTT</option>
                  <option value="mixte">Mixte</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-road-condition" className={LABEL_CLASS}>
                  État revêtement (1–7)
                </label>
                <select
                  id="edit-road-condition"
                  value={roadCondition}
                  onChange={(e) => setRoadCondition(e.target.value)}
                  className={cn(INPUT_CLASS, 'tabular-nums')}
                >
                  <option value="">Non évalué</option>
                  {[7, 6, 5, 4, 3, 2, 1].map((score) => (
                    <option key={score} value={String(score)}>
                      {score} / 7
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-rating" className={LABEL_CLASS}>
                  Note club
                </label>
                <select
                  id="edit-rating"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Non noté</option>
                  <option value="⭐">⭐</option>
                  <option value="⭐⭐">⭐⭐</option>
                  <option value="⭐⭐⭐">⭐⭐⭐</option>
                  <option value="⭐⭐⭐⭐">⭐⭐⭐⭐</option>
                  <option value="⭐⭐⭐⭐⭐">⭐⭐⭐⭐⭐</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-status" className={LABEL_CLASS}>
                  Statut
                </label>
                <select
                  id="edit-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TraceStatus)}
                  className={INPUT_CLASS}
                >
                  <option value="Done">Validé (Done)</option>
                  <option value="To Do">À faire (To Do)</option>
                  <option value="To rate">À évaluer (To rate)</option>
                  <option value="In Progress">En cours</option>
                  <option value="Archive">Archivé</option>
                </select>
              </div>
            </div>

            <div className="sm:max-w-xs">
              <label htmlFor="edit-last-done" className={LABEL_CLASS}>
                Dernière sortie (YYYY-MM-DD)
              </label>
              <input
                id="edit-last-done"
                type="date"
                value={lastDone}
                onChange={(e) => setLastDone(e.target.value)}
                className={cn(INPUT_CLASS, 'tabular-nums')}
              />
            </div>

            <div>
              <label htmlFor="edit-description" className={LABEL_CLASS}>
                Description & remarques
              </label>
              <textarea
                id="edit-description"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Secteurs pavés, ravito conseillé, points de vigilance…"
                className={cn(INPUT_CLASS, 'min-h-24')}
              />
            </div>
          </fieldset>

          {/* Fichiers & Liens */}
          <fieldset className="space-y-4 border-t border-line pt-6 dark:border-night-line">
            <legend className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Tracé GPX & liens associés
            </legend>

            <div className="rounded-md border border-dashed border-line-strong bg-paper-2 p-4 dark:border-night-line-strong dark:bg-night-3">
              <label
                htmlFor="edit-gpx-file"
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3"
              >
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink dark:text-snow">
                  <ArrowUpTrayIcon className="size-4 text-brand" aria-hidden="true" />
                  Importer un fichier .gpx pour mettre à jour le tracé et le profil
                </span>
                <span className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  Choisir un .gpx
                </span>
              </label>
              <input
                id="edit-gpx-file"
                type="file"
                accept=".gpx,application/gpx+xml"
                onChange={handleGpxFile}
                className="sr-only"
              />
              {gpxSummary && (
                <p className="mt-2 font-narrow text-xs font-bold text-vert dark:text-bois">
                  {gpxSummary}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label htmlFor="edit-map-url" className={LABEL_CLASS}>
                  Lien carte externe (Komoot, Strava, Garmin…)
                </label>
                <input
                  id="edit-map-url"
                  type="url"
                  value={mapUrl}
                  onChange={(e) => setMapUrl(e.target.value)}
                  placeholder="https://www.komoot.com/tour/…"
                  className={INPUT_CLASS}
                />
                {/komoot\.[a-z]+/i.test(mapUrl) &&
                  /\/tour\/\d+/i.test(mapUrl) &&
                  !/share_token=/i.test(mapUrl) &&
                  !polyline && (
                    <p className="mt-2 rounded-sm border border-ambre/40 bg-ambre/10 px-3 py-2 text-xs text-ink dark:text-snow">
                      Astuce : ce lien Komoot n’a pas de <code className="font-mono">share_token</code>. Si la sortie est privée sur Komoot, collez son lien de partage complet ou importez le fichier <code className="font-mono">.gpx</code> ci-dessus pour alimenter la carte et le profil altimétrique.
                    </p>
                  )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-gpx-url" className={LABEL_CLASS}>
                    Lien GPX externe
                  </label>
                  <input
                    id="edit-gpx-url"
                    type="url"
                    value={gpxUrl}
                    onChange={(e) => setGpxUrl(e.target.value)}
                    placeholder="https://…"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="edit-photo-url" className={LABEL_CLASS}>
                    Image de couverture (URL)
                  </label>
                  <input
                    id="edit-photo-url"
                    type="url"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder="https://…"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5 dark:border-night-line">
            <Link
              href={`/traces/${trace?.id ?? id}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              Annuler
            </Link>
            <Button type="submit" disabled={saving}>
              {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
            </Button>
          </div>
        </form>
      </div>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-trace-title"
        onClick={(e) => {
          if (e.target === deleteDialogRef.current) deleteDialogRef.current?.close();
        }}
        className="m-auto w-full max-w-md rounded-md border border-line bg-paper p-6 text-ink shadow-xl backdrop:bg-ink/50 dark:border-night-line dark:bg-night-2 dark:text-snow"
      >
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand dark:bg-brand/20">
            <ExclamationTriangleIcon className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 id="delete-trace-title" className="font-semiwide text-lg font-extrabold">
              Supprimer ce parcours ?
            </h2>
            <p className="text-sm text-ink-3 dark:text-snow-3">
              Cette action est définitive. Le tracé « {name} » ainsi que ses avis associés seront
              retirés du catalogue.
            </p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button
            type="button"
            variant="outline"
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
