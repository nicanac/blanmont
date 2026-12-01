'use client';

import { useState } from 'react';
import TracePreviewForm, { TraceImportData } from '../../features/import/components/TracePreviewForm';
import {
    ArrowLeftIcon,
    CheckCircleIcon,
    CloudArrowUpIcon,
    DocumentArrowUpIcon,
    LinkIcon,
    PencilIcon,
    TrashIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import * as toGeoJSON from '@tmcw/togeojson';
import { encodeTrackPolyline } from '../../lib/polyline';
import { importGpxTraceAction } from './actions';
import {
    deleteTraceAction,
    fetchStravaActivityAction,
    getStravaAuthLink,
    importStravaTraceAction,
} from '../strava/actions';
import type { StravaActivity } from '../../lib/strava';
import Link from 'next/link';
import { toast } from 'sonner';
import { SheetHeader } from '../../components/carte/SheetHeader';
import { Button, buttonVariants } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';

export default function GarminImportPage() {
    const [, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<TraceImportData | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [createdTraceId, setCreatedTraceId] = useState<string | null>(null);
    const [mode, setMode] = useState<'file' | 'url'>('file');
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

    const loadPageLink = async (link: string, provider: 'Garmin' | 'Komoot') => {
        const { fetchGarminActivityAction, fetchKomootTourAction } = await import('./actions');
        const result = provider === 'Komoot'
            ? await fetchKomootTourAction(link)
            : await fetchGarminActivityAction(link);

        if (result.error) {
            setError(result.error);
            return;
        }
        if (result.activity) {
            setPreview({
                name: result.activity.name || `Parcours ${provider} importé`,
                distance: result.activity.distance || 0,
                total_elevation_gain: result.activity.elevation || 0,
                map: { summary_polyline: '' }, // the public page gives no track
                total_photo_count: 0,
                // Saved as the trace's map link (mapUrl)
                mapUrl: link,
            });
            if (!result.activity.hasGpx) {
                setSuccessMessage(`Lien chargé. ${provider} ne fournit pas le tracé depuis un lien : vérifiez la distance et le dénivelé ci-dessous. Le lien sera enregistré avec le parcours.`);
            }
        }
    };

    const handleUrlSubmit = async () => {
        setLoading(true);
        setError(null);
        setStravaAuthLink(null);
        setStravaActivity(null);
        const link = url.trim();
        try {
            if (/^https:\/\/(www\.)?strava\.com\/activities\//.test(link)) {
                await loadStravaLink(link);
            } else if (/^https:\/\/(www\.)?komoot\./.test(link)) {
                await loadPageLink(link, 'Komoot');
            } else if (/^https:\/\/connect\.garmin\.com\//.test(link)) {
                await loadPageLink(link, 'Garmin');
            } else {
                setError('Lien non reconnu. Collez un lien Strava, Komoot ou Garmin Connect, ou utilisez un fichier GPX.');
            }
        } catch {
            setError('Impossible de charger ce lien.');
        } finally {
            setLoading(false);
        }
    };

    const parseGPX = async (file: File) => {
        setLoading(true);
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

            setPreview({
                name: file.name.replace('.gpx', ''),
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
                    setSuccessMessage('Parcours importé avec succès !');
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
                setSuccessMessage('Parcours importé avec succès !');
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
        <>
            <SheetHeader
                sheet="Import GPX"
                title="Importer un parcours"
                description="Importez un fichier GPX ou collez un lien Strava, Komoot ou Garmin Connect."
                actions={
                    <Link href="/traces" className={buttonVariants({ variant: 'outline' })}>
                        <ArrowLeftIcon className="size-4" aria-hidden="true" />
                        Retour aux parcours
                    </Link>
                }
            />
            <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
                {/* Main Card */}
                <div className="overflow-hidden rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2">

                    {/* Mode Toggle - Section Header */}
                    {!preview && !successMessage && (
                        <div className="bg-paper-2 dark:bg-night-3 px-6 py-4 border-b border-line dark:border-night-line">
                            <div className="flex flex-wrap items-center gap-4">
                                <span className="text-sm font-medium text-ink-2 dark:text-snow-2" id="import-method">Méthode d’import&nbsp;:</span>
                                <div className="flex gap-2" role="group" aria-labelledby="import-method">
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
                                </div>
                            </div>
                        </div>
                    )}

                    {!preview && !successMessage && mode === 'file' && (
                        <div className="p-6">
                            <div className="flex justify-center rounded-lg border border-dashed border-line dark:border-ink-2 px-6 py-10 hover:border-line-strong dark:hover:border-ink-3 transition-colors duration-150">
                                <div className="text-center">
                                    <CloudArrowUpIcon className="mx-auto h-12 w-12 text-ink-3 dark:text-snow-3" aria-hidden="true" />
                                    <div className="mt-4 flex text-sm leading-6 text-ink-2 dark:text-snow-2 justify-center">
                                        <label
                                            htmlFor="file-upload"
                                            className="relative cursor-pointer rounded-md font-semibold text-brand dark:text-brand-soft focus-within:outline-none focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 hover:opacity-80 transition-opacity duration-150"
                                        >
                                            <span>Téléverser un fichier GPX</span>
                                            <input id="file-upload" name="file-upload" type="file" className="sr-only" accept=".gpx" onChange={handleFileChange} />
                                        </label>
                                        <p className="pl-1">ou glisser-déposer</p>
                                    </div>
                                    <p className="text-xs leading-5 text-ink-3 dark:text-snow-3 mt-1">Fichier GPX jusqu&apos;à 10&nbsp;Mo</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {!preview && !successMessage && mode === 'url' && (
                        <div className="p-6">
                            <div className="flex flex-wrap items-end gap-4">
                                <div className="min-w-0 flex-1">
                                    <Field
                                        label="Lien de l’activité"
                                        type="url"
                                        value={url}
                                        onChange={(e) => setUrl(e.target.value)}
                                        placeholder="https://www.strava.com/activities/… · komoot.com/tour/… · connect.garmin.com/…"
                                    />
                                </div>
                                <Button type="button" onClick={handleUrlSubmit} disabled={loading || !url}>
                                    {loading ? 'Chargement…' : 'Charger'}
                                </Button>
                            </div>
                            <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
                                Les données sont lues si le parcours est public (Strava : compte du club connecté). Sinon, utilisez un fichier GPX.
                            </p>
                        </div>
                    )}

                    {loading && (
                        <div className="p-6 text-center">
                            <div className="animate-spin h-8 w-8 md:h-8 md:w-8 border-2 border-brand border-t-transparent rounded-full mx-auto"></div>
                            <p className="mt-2 text-ink-2 dark:text-snow-3">Traitement en cours...</p>
                        </div>
                    )}

                    {error && (
                        <div className="m-6 p-4 bg-brand-tint dark:bg-brand-strong/30 text-brand-strong dark:text-brand-soft rounded-md border border-brand/30 dark:border-brand/50">
                            {error}
                            {stravaAuthLink && (
                                <a
                                    href={stravaAuthLink}
                                    className={`${buttonVariants()} mt-3 w-fit`}
                                >
                                    Se connecter avec Strava
                                </a>
                            )}
                        </div>
                    )}

                    {successMessage && (
                        <div className="rounded-md bg-vert-tint dark:bg-vert-strong/30 p-4 border border-vert/30 dark:border-vert/50">
                            <div className="flex">
                                <div className="flex-shrink-0">
                                    <CheckCircleIcon className="h-5 w-5 text-vert-vif" aria-hidden="true" />
                                </div>
                                <div className="ml-3">
                                    <p className="text-sm font-medium text-vert-strong dark:text-vert-vif">{successMessage}</p>
                                </div>
                                <div className="ml-auto pl-3">
                                    <div className="-mx-1.5 -my-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setSuccessMessage(null)}
                                            className="inline-flex items-center justify-center rounded-md bg-vert-tint dark:bg-vert-strong/30 p-2 min-h-[44px] min-w-[44px] text-vert dark:text-vert-vif hover:bg-vert-tint dark:hover:bg-vert-strong/40 focus:outline-none focus:ring-2 focus:ring-vert focus:ring-offset-2 cursor-pointer"
                                        >
                                            <span className="sr-only">Fermer</span>
                                            <XMarkIcon className="h-5 w-5" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                            {createdTraceId && (
                                <div className="action-row mt-4 flex gap-3 flex-wrap">
                                    <Link
                                        href={`/traces/${createdTraceId}`}
                                        className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] text-sm font-medium text-white bg-vert rounded-md hover:bg-vert-strong transition-colors duration-150"
                                    >
                                        Voir le parcours →
                                    </Link>
                                    <Link
                                        href={`/traces/${createdTraceId}/edit`}
                                        className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] text-sm font-medium text-vert-strong dark:text-vert-vif bg-white dark:bg-night-2 border border-vert/30 dark:border-vert/40 rounded-md hover:bg-vert-tint dark:hover:bg-vert-strong/50 transition-colors duration-150"
                                    >
                                        <PencilIcon className="h-4 w-4 mr-1.5" />
                                        Modifier
                                    </Link>
                                    <button
                                        onClick={handleDelete}
                                        disabled={loading}
                                        className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] text-sm font-medium text-brand-strong dark:text-brand-soft bg-white dark:bg-night-2 border border-brand/30 dark:border-brand/40 rounded-md hover:bg-brand-tint dark:hover:bg-brand-strong/50 disabled:opacity-50 transition-colors duration-150 cursor-pointer"
                                    >
                                        <TrashIcon className="h-4 w-4 mr-1.5" />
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
                </div>
            </div>
        </>
    );
}
