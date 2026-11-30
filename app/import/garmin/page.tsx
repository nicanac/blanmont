'use client';

import { useState } from 'react';
import TracePreviewForm, { TraceImportData } from '../../features/import/components/TracePreviewForm';
import { CloudArrowUpIcon, CheckCircleIcon, XMarkIcon, TrashIcon, PencilIcon } from '@heroicons/react/24/outline';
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
        <div className="min-h-screen bg-paper dark:bg-night py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-5xl mx-auto">
                {/* Header */}
                <div className="text-center mb-10">
                    <Link href="/traces" className="inline-flex items-center text-sm text-ink-2 dark:text-snow-3 hover:text-ink dark:hover:text-white mb-4">
                        <span className="mr-1">←</span> Retour aux parcours
                    </Link>
                    <h1 className="text-3xl font-bold text-ink dark:text-snow">Importer un Parcours</h1>
                    <p className="mt-2 text-ink-2 dark:text-snow-3">
                        Importez un fichier GPX ou collez un lien Strava, Komoot ou Garmin Connect.
                    </p>
                </div>

                {/* Main Card */}
                <div className="bg-white dark:bg-night-2 rounded-xl shadow-lg border border-line dark:border-night-line overflow-hidden">

                    {/* Mode Toggle - Section Header */}
                    {!preview && !successMessage && (
                        <div className="bg-paper-2 dark:bg-night-3 px-6 py-4 border-b border-line dark:border-night-line">
                            <div className="flex items-center gap-4">
                                <span className="text-sm font-medium text-ink-2 dark:text-snow-2">Méthode d&apos;import:</span>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setMode('file')}
                                        className={`px-4 py-2 min-h-[44px] inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors duration-150 cursor-pointer ${mode === 'file'
                                            ? 'bg-brand text-white'
                                            : 'bg-white dark:bg-night-2 text-ink-2 dark:text-snow-2 border border-line dark:border-night-line hover:bg-paper-2 dark:hover:bg-night-3'}`}
                                    >
                                        📁 Fichier GPX
                                    </button>
                                    <button
                                        onClick={() => setMode('url')}
                                        className={`px-4 py-2 min-h-[44px] inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors duration-150 cursor-pointer ${mode === 'url'
                                            ? 'bg-brand text-white'
                                            : 'bg-white dark:bg-night-2 text-ink-2 dark:text-snow-2 border border-line dark:border-night-line hover:bg-paper-2 dark:hover:bg-night-3'}`}
                                    >
                                        🔗 Lien
                                    </button>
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
                                            className="relative cursor-pointer rounded-md font-semibold text-brand focus-within:outline-none focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 hover:opacity-80 transition-opacity duration-150"
                                        >
                                            <span>Téléverser un fichier GPX</span>
                                            <input id="file-upload" name="file-upload" type="file" className="sr-only" accept=".gpx" onChange={handleFileChange} />
                                        </label>
                                        <p className="pl-1">ou glisser-déposer</p>
                                    </div>
                                    <p className="text-xs leading-5 text-ink-3 dark:text-snow-3 mt-1">Fichier .GPX jusqu&apos;à 10MB</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {!preview && !successMessage && mode === 'url' && (
                        <div className="p-6">
                            <label className="block text-sm font-medium text-ink dark:text-snow mb-2">Lien du parcours (Strava, Komoot ou Garmin)</label>
                            <div className="flex gap-4">
                                <input
                                    type="text"
                                    value={url}
                                    onChange={(e) => setUrl(e.target.value)}
                                    placeholder="https://www.strava.com/activities/… · komoot.com/tour/… · connect.garmin.com/…"
                                    className="flex-1 rounded-md border-line dark:border-night-line bg-white dark:bg-night text-ink dark:text-snow shadow-sm focus:border-brand focus:ring-brand sm:text-sm p-2 border placeholder:text-ink-3 dark:placeholder:text-ink-3 transition-colors duration-150"
                                />
                                <button
                                    onClick={handleUrlSubmit}
                                    disabled={loading || !url}
                                    className="bg-brand text-white px-6 py-2 min-h-[44px] inline-flex items-center justify-center rounded-md hover:opacity-90 transition-opacity duration-150 disabled:opacity-50 font-medium cursor-pointer"
                                >
                                    {loading ? 'Chargement...' : 'Charger'}
                                </button>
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
                        <div className="m-6 p-4 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 rounded-md border border-red-200 dark:border-red-900/50">
                            {error}
                            {stravaAuthLink && (
                                <a
                                    href={stravaAuthLink}
                                    className="mt-3 flex w-fit items-center justify-center px-4 py-2 min-h-[44px] rounded-md bg-[#fc4c02] text-sm font-semibold text-white hover:bg-[#e34402] transition-colors duration-150"
                                >
                                    Se connecter avec Strava
                                </a>
                            )}
                        </div>
                    )}

                    {successMessage && (
                        <div className="rounded-md bg-green-50 dark:bg-emerald-950/30 p-4 border border-green-200 dark:border-emerald-900/50">
                            <div className="flex">
                                <div className="flex-shrink-0">
                                    <CheckCircleIcon className="h-5 w-5 text-green-400" aria-hidden="true" />
                                </div>
                                <div className="ml-3">
                                    <p className="text-sm font-medium text-green-800 dark:text-emerald-200">{successMessage}</p>
                                </div>
                                <div className="ml-auto pl-3">
                                    <div className="-mx-1.5 -my-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setSuccessMessage(null)}
                                            className="inline-flex items-center justify-center rounded-md bg-green-50 dark:bg-emerald-950/30 p-2 min-h-[44px] min-w-[44px] text-green-500 dark:text-emerald-400 hover:bg-green-100 dark:hover:bg-emerald-900/40 focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2 cursor-pointer"
                                        >
                                            <span className="sr-only">Fermer</span>
                                            <XMarkIcon className="h-5 w-5" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                            {createdTraceId && (
                                <div className="mt-4 flex gap-3 flex-wrap">
                                    <Link
                                        href={`/traces/${createdTraceId}`}
                                        className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors duration-150"
                                    >
                                        Voir le parcours →
                                    </Link>
                                    <Link
                                        href={`/traces/${createdTraceId}/edit`}
                                        className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] text-sm font-medium text-green-700 dark:text-emerald-300 bg-white dark:bg-night-2 border border-green-300 dark:border-emerald-800 rounded-md hover:bg-green-50 dark:hover:bg-emerald-950/50 transition-colors duration-150"
                                    >
                                        <PencilIcon className="h-4 w-4 mr-1.5" />
                                        Modifier
                                    </Link>
                                    <button
                                        onClick={handleDelete}
                                        disabled={loading}
                                        className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] text-sm font-medium text-red-700 dark:text-red-300 bg-white dark:bg-night-2 border border-red-300 dark:border-red-800 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-50 transition-colors duration-150 cursor-pointer"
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
        </div>
    );
}
