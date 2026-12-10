'use client';

import { useState } from 'react';
import TracePreviewForm, { TraceImportData } from '@/app/features/import/components/TracePreviewForm';
import { isGenericTraceName } from '@/app/features/import/traceName';
import {
    CheckCircleIcon,
    CloudArrowUpIcon,
    DocumentArrowUpIcon,
    LinkIcon,
    PencilIcon,
    TrashIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import * as toGeoJSON from '@tmcw/togeojson';
import { encodeTrackPolyline } from '@/app/lib/polyline';
import { importGpxTraceAction } from '@/app/import/garmin/actions';
import {
    deleteTraceAction,
    fetchStravaActivityAction,
    getStravaAuthLink,
    importStravaTraceAction,
} from '@/app/import/strava/actions';
import type { StravaActivity } from '@/app/lib/strava';
import { classifyTraceLink, isBlockingTraceLink } from '@/app/lib/trace-link-validation';
import Link from 'next/link';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { UploadProgress } from '@/app/components/ui/UploadProgress';
import { Field } from '@/app/components/ui/Field';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminSection from '../../components/AdminSection';
import { adminEyebrowClass } from '../../components/admin-ui';

/**
 * Back-office import of a trace (Traces & Parcours): a Strava, Komoot or Garmin Connect link
 * (the default) or a GPX file, reviewed in TracePreviewForm before it is saved.
 */
export default function AdminTraceImportPage(): React.ReactElement {
    const [, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<TraceImportData | null>(null);
    const [loading, setLoading] = useState(false);
    const [stage, setStage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [createdTraceId, setCreatedTraceId] = useState<string | null>(null);
    const [mode, setMode] = useState<'url' | 'file'>('url');
    const [url, setUrl] = useState('');
    // Set when the link was a Strava activity: saved through the Strava action (keeps the photos).
    const [stravaActivity, setStravaActivity] = useState<StravaActivity | null>(null);
    const [stravaAuthLink, setStravaAuthLink] = useState<string | null>(null);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0]);
            await parseGPX(e.target.files[0]);
        }
    };

    /** Strava needs the club's Strava connection; every other link is read from its public page. */
    const loadStravaLink = async (link: string) => {
        const result = await fetchStravaActivityAction(link);
        if (result.error === 'Not authenticated with Strava') {
            setStravaAuthLink(await getStravaAuthLink());
            setError('Connectez Strava pour importer cette activité, puis revenez ici.');
            return;
        }
        if (result.error || !result.activity) {
            setError(result.error || 'Impossible de charger cette activité Strava.');
            return;
        }
        setStravaActivity(result.activity);
        setPreview({
            name: result.activity.name,
            distance: result.activity.distance,
            total_elevation_gain: result.activity.total_elevation_gain,
            map: { summary_polyline: result.activity.map?.summary_polyline ?? '' },
            total_photo_count: 0,
            mapUrl: link,
        });
    };

    const loadGarminCourseLink = async (link: string) => {
        const { fetchGarminCourseAction } = await import('@/app/import/garmin/actions');
        const result = await fetchGarminCourseAction(link);
        if (result.error || !result.course) {
            setError(result.error || 'Impossible de charger ce parcours Garmin Connect.');
            return;
        }
        setPreview({
            name: result.course.name,
            distance: result.course.distanceM,
            total_elevation_gain: result.course.elevationM,
            map: { summary_polyline: result.course.polyline },
            total_photo_count: 0,
            mapUrl: link,
        });
    };

    const loadKomootLink = async (link: string) => {
        const { fetchKomootTourAction } = await import('@/app/import/garmin/actions');
        const result = await fetchKomootTourAction(link);

        if (result.error) {
            setError(result.error);
            return;
        }
        if (result.activity) {
            setPreview({
                name: result.activity.name || 'Parcours Komoot importé',
                distance: result.activity.distance || 0,
                total_elevation_gain: result.activity.elevation || 0,
                map: { summary_polyline: '' }, // the public page gives no track
                total_photo_count: 0,
                // Saved as the trace's map link (mapUrl)
                mapUrl: link,
            });
            if (!result.activity.hasGpx) {
                setSuccessMessage('Lien chargé. Komoot ne fournit pas le tracé depuis un lien : vérifiez la distance et le dénivelé ci-dessous. Le lien sera enregistré avec le parcours.');
            }
        }
    };

    const handleUrlSubmit = async () => {
        setLoading(true);
        setStage('Lecture du lien du parcours…');
        setError(null);
        setSuccessMessage(null);
        setStravaAuthLink(null);
        setStravaActivity(null);
        const link = url.trim();
        try {
            if (/^https:\/\/(www\.)?strava\.com\/activities\/\d+/i.test(link)) {
                await loadStravaLink(link);
                return;
            }
            const check = classifyTraceLink(link, { context: 'event' });
            if (isBlockingTraceLink(check)) {
                setError(check!.message);
                return;
            }
            if (check?.code === 'verified-garmin') {
                await loadGarminCourseLink(link);
                return;
            }
            if (check?.code === 'verified-komoot' || check?.code === 'komoot-no-share-token') {
                await loadKomootLink(link);
                return;
            }
            if (check?.code === 'short-link') {
                setError('Lien raccourci Strava : ouvrez-le dans votre navigateur puis collez l’URL complète (strava.com/activities/…).');
                return;
            }
            if (check?.severity === 'warning') {
                setError(check.message);
                return;
            }
            setError('Lien non reconnu. Collez un parcours Garmin Connect (/course/…), Komoot (/tour/…), une activité Strava, ou utilisez un fichier .gpx.');
        } catch {
            setError('Impossible de charger ce lien.');
        } finally {
            setLoading(false);
        }
    };

    const parseGPX = async (file: File) => {
        setLoading(true);
        setStage('Lecture et analyse du fichier GPX…');
        setError(null);
        try {
            const text = await file.text();
            const dom = new DOMParser().parseFromString(text, 'text/xml');

            // Convert to GeoJSON to easily calculate stats and polyline
            const geojson = toGeoJSON.gpx(dom);

            // We expect a FeatureCollection with at least one LineString
            const track = geojson.features.find((f) => f.geometry.type === 'LineString');

            if (!track || !track.geometry || track.geometry.type !== 'LineString') {
                // Fallback: Check for MultiLineString
                const multiTrack = geojson.features.find((f) => f.geometry.type === 'MultiLineString');
                if (multiTrack) throw new Error('MultiLineString not yet supported.');

                throw new Error('No track found in GPX file.');
            }

            const coordinates = track.geometry.coordinates as [number, number, number?][];

            // Calculate distance (simplified)
            let distance = 0;
            for (let i = 0; i < coordinates.length - 1; i++) {
                distance += calculateDistance(
                    coordinates[i][1], coordinates[i][0],
                    coordinates[i + 1][1], coordinates[i + 1][0]
                );
            }

            // Calculate Elevation Gain (if Z matches exist)
            let elevationGain = 0;
            for (let i = 0; i < coordinates.length - 1; i++) {
                const alt1 = coordinates[i][2] || 0;
                const alt2 = coordinates[i + 1][2] || 0;
                if (alt2 > alt1) {
                    elevationGain += (alt2 - alt1);
                }
            }

            // Encode the polyline ([lat, lng]); a dense recording is thinned to fit what a trace stores
            const pathForPolyline = coordinates.map(c => [c[1], c[0]] as [number, number]);
            const encodedPolyline = encodeTrackPolyline(pathForPolyline);

            // The GPX's own track name wins over a file name that is only an id (COURSE_440063455.gpx).
            const fileName = file.name.replace(/\.gpx$/i, '');
            const trackName = typeof track.properties?.name === 'string' ? track.properties.name.trim() : '';

            setPreview({
                name: trackName && !isGenericTraceName(trackName) ? trackName : fileName,
                distance: distance,
                total_elevation_gain: Math.round(elevationGain),
                map: {
                    summary_polyline: encodedPolyline
                },
                total_photo_count: 0
            });

        } catch (e) {
            console.error('GPX Parse Error:', e);
            setError('Impossible de lire ce fichier. Vérifiez qu’il s’agit d’un fichier GPX valide.');
        } finally {
            setLoading(false);
        }
    };

    // Haversine formula for distance
    function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
        const R = 6371e3; // metres
        const φ1 = lat1 * Math.PI / 180;
        const φ2 = lat2 * Math.PI / 180;
        const Δφ = (lat2 - lat1) * Math.PI / 180;
        const Δλ = (lon2 - lon1) * Math.PI / 180;

        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c;
    }

    const handleImport = async (details: {
        name: string;
        direction: string;
        surface: string;
        rating: string;
        distance: number;
        elevation: number;
        description: string;
    }) => {
        if (!preview) return;
        setLoading(true);
        setStage('Enregistrement du parcours…');
        setError(null);

        try {
            if (stravaActivity) {
                const stravaResult = await importStravaTraceAction(
                    {
                        ...stravaActivity,
                        distance: details.distance * 1000,
                        total_elevation_gain: details.elevation,
                        description: details.description || stravaActivity.description,
                    },
                    { name: details.name, direction: details.direction, surface: details.surface, rating: details.rating }
                );
                if (stravaResult.success) {
                    setSuccessMessage('Parcours importé.');
                    setCreatedTraceId(stravaResult.traceId || null);
                    setPreview(null);
                    setStravaActivity(null);
                    setUrl('');
                    toast.success('Parcours ajouté au catalogue.');
                } else {
                    const message = stravaResult.error || 'Échec de l’importation.';
                    setError(message);
                    toast.error(message);
                }
                return;
            }

            // Saved straight to the club's database (Firebase /traces); no Strava connection needed.
            const result = await importGpxTraceAction({
                name: details.name,
                distance: details.distance,
                elevation: details.elevation,
                direction: details.direction,
                surface: details.surface,
                rating: details.rating,
                description: details.description,
                polyline: preview.map.summary_polyline || undefined,
                mapUrl: preview.mapUrl || undefined,
            });

            if (result.success) {
                setSuccessMessage('Parcours importé.');
                setCreatedTraceId(result.traceId);
                setPreview(null);
                setFile(null);
                setUrl('');
                toast.success('Parcours ajouté au catalogue.');
            } else {
                setError(result.error);
                toast.error(result.error);
            }
        } catch (e) {
            console.error(e);
            setError('Erreur lors de l’importation du parcours.');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!createdTraceId) return;
        if (!confirm('Êtes-vous sûr de vouloir supprimer ce parcours ?')) return;

        setLoading(true);
        try {
            const result = await deleteTraceAction(createdTraceId);
            if (result.success) {
                setSuccessMessage(null);
                setCreatedTraceId(null);
                toast.success('Parcours supprimé avec succès.');
            } else {
                setError('Échec de la suppression du parcours.');
                toast.error('Échec de la suppression du parcours.');
            }
        } catch {
            setError('Erreur lors de la suppression.');
            toast.error('Erreur lors de la suppression.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <AdminPageHeader
                variant="compact"
                backHref="/admin/traces"
                backLabel="Retour aux traces et parcours"
                title="Importer un parcours"
                description="Lien Strava, Komoot ou Garmin Connect, ou fichier GPX."
            />

            <AdminSection
                tone="band"
                flush
                title={preview ? 'Vérification du parcours' : successMessage ? 'Parcours importé' : 'Source du parcours'}
                aside={
                    !preview && !successMessage ? (
                        <div className="flex flex-wrap items-center gap-3">
                            <span className={adminEyebrowClass} id="import-method">Méthode d’import&nbsp;:</span>
                            <div className="flex gap-2" role="group" aria-labelledby="import-method">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={mode === 'url' ? 'secondary' : 'outline'}
                                    aria-pressed={mode === 'url'}
                                    leftIcon={LinkIcon}
                                    onClick={() => setMode('url')}
                                >
                                    Lien
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={mode === 'file' ? 'secondary' : 'outline'}
                                    aria-pressed={mode === 'file'}
                                    leftIcon={DocumentArrowUpIcon}
                                    onClick={() => setMode('file')}
                                >
                                    Fichier GPX
                                </Button>
                            </div>
                        </div>
                    ) : undefined
                }
            >
                {!preview && !successMessage && mode === 'file' && (
                    <div className="p-5">
                        <div className="flex justify-center rounded-md border border-dashed border-line-strong bg-paper-2 px-6 py-10 transition-colors duration-150 hover:border-brand dark:border-night-line dark:bg-night">
                            <div className="text-center">
                                <CloudArrowUpIcon className="mx-auto h-6 w-6 text-brand" aria-hidden="true" />
                                <div className="mt-2 flex justify-center text-sm leading-6 text-ink-2 dark:text-snow-2">
                                    <label
                                        htmlFor="file-upload"
                                        className="relative cursor-pointer rounded-md font-narrow font-bold uppercase tracking-wider text-brand-strong focus-within:outline-none focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 hover:underline dark:text-brand-soft"
                                    >
                                        <span>Téléverser un fichier GPX</span>
                                        <input id="file-upload" name="file-upload" type="file" className="sr-only" accept=".gpx" onChange={handleFileChange} disabled={loading} />
                                    </label>
                                    <p className="pl-1">ou glisser-déposer</p>
                                </div>
                                <p className="mt-1 text-xs leading-5 text-ink-3 dark:text-snow-3">Fichier GPX jusqu&apos;à 10&nbsp;Mo</p>
                            </div>
                        </div>
                    </div>
                )}

                {!preview && !successMessage && mode === 'url' && (
                    <div className="p-5">
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="min-w-0 flex-1">
                                <Field
                                    label="Lien du parcours ou de l’activité"
                                    type="url"
                                    inputMode="url"
                                    autoCorrect="off"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    value={url}
                                    onChange={(e) => {
                                        setUrl(e.target.value);
                                        if (error) setError(null);
                                    }}
                                    placeholder="https://connect.garmin.com/app/course/… · komoot.com/tour/… · strava.com/activities/…"
                                />
                            </div>
                            <Button type="button" variant="admin-primary" onClick={handleUrlSubmit} disabled={loading || !url}>
                                {loading ? 'Chargement…' : 'Charger'}
                            </Button>
                        </div>
                        <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
                            Les données sont lues si le parcours est public (Strava : compte du club connecté). Sinon, utilisez un fichier GPX.
                        </p>
                    </div>
                )}

                {loading && (
                    <UploadProgress value={null} label={stage} className="px-5 py-6" />
                )}

                {error && (
                    <div
                        role="alert"
                        className="m-5 rounded-md border border-brand/30 bg-brand-tint px-4 py-3 text-xs font-semibold text-brand-strong dark:bg-brand/15 dark:text-brand-soft"
                    >
                        {error}
                        {stravaAuthLink && (
                            <a href={stravaAuthLink} className={`${buttonVariants({ variant: 'admin-primary', size: 'sm' })} mt-3 w-fit`}>
                                Se connecter avec Strava
                            </a>
                        )}
                    </div>
                )}

                {successMessage && (
                    <div className="p-5">
                        <div className="flex items-start gap-3 rounded-md border border-vert/30 bg-vert-tint px-4 py-3 dark:bg-vert/15" role="status">
                            <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-vert-strong dark:text-vert-vif" aria-hidden="true" />
                            <p className="flex-1 text-xs font-semibold text-vert-strong dark:text-vert-vif">{successMessage}</p>
                            <button
                                type="button"
                                onClick={() => setSuccessMessage(null)}
                                className="-my-2 -mr-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-vert-strong hover:bg-vert/10 focus:outline-none focus:ring-2 focus:ring-vert dark:text-vert-vif sm:min-h-9 sm:min-w-9"
                            >
                                <span className="sr-only">Fermer</span>
                                <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                        {createdTraceId && (
                            <div className="action-row mt-4 flex flex-wrap gap-3">
                                <Link href={`/traces/${createdTraceId}`} className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
                                    Voir le parcours →
                                </Link>
                                <Link
                                    href={`/admin/traces/${createdTraceId}/edit`}
                                    className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
                                >
                                    <PencilIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                                    Modifier
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={loading}
                                    className={`${buttonVariants({ variant: 'admin-danger', size: 'sm' })} disabled:opacity-50`}
                                >
                                    <TrashIcon className="h-4 w-4" aria-hidden="true" />
                                    Supprimer
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {preview && (
                    <TracePreviewForm
                        data={preview}
                        onImport={handleImport}
                        isLoading={loading}
                    />
                )}
            </AdminSection>
        </div>
    );
}
