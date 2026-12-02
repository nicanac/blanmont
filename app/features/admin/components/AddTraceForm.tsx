'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { gpx } from '@tmcw/togeojson';
import { computeDirectionFromCoords, DIRECTION_EN_BY_CODE } from '@/app/utils/direction';
import { ADMIN_SECTION_HEADING } from '@/app/admin/components/AdminSection';
import { adminBandClass, adminBandTitleClass, adminEyebrowClass, adminInsetClass, adminPanelHeadClass } from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
import AdminFormActions from '@/app/admin/components/AdminFormActions';
import {
  AdminFileInput,
  adminInputClass,
  adminLabelClass,
  adminTextareaClass,
} from '@/app/admin/components/AdminFields';

type GpxGeoJson = ReturnType<typeof gpx>;

// Dynamic import for Map to avoid SSR issues with Leaflet
const MapPreview = dynamic(() => import('./MapPreview'), {
    ssr: false,
    loading: () => <div className="h-full w-full flex items-center justify-center bg-paper-2">Chargement de la carte...</div>
});

export default function AddTraceForm() {
    const [formData, setFormData] = useState({
        name: '',
        date: '',
        distance: '',
        elevation: '',
        direction: '',
        start: '',
        end: '',
        komootLink: '',
        gpxLink: '',
        photoLink: '',
        roadQuality: '',
        rating: '',
        status: 'Done',
        note: ''
    });
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    // GPX State
    const [gpxGeoJson, setGpxGeoJson] = useState<GpxGeoJson | null>(null);
    const [isParsingGpx, setIsParsingGpx] = useState(false);
    const [mapKey, setMapKey] = useState(0);
    const [isMapOpen, setIsMapOpen] = useState(false); // Collapsible: closed by default
    const [gpxContent, setGpxContent] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('loading');
        setMessage('');

        try {
            // Send form data with coerced numeric distance/elevation AND raw GPX content
            const payload = {
                ...formData,
                distance: formData.distance !== '' ? Number(formData.distance) : undefined,
                elevation: formData.elevation !== '' ? Number(formData.elevation) : undefined,
                gpxContent,
            };

            const res = await fetch('/api/admin/add-trace', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Failed to submit');
            }

            setStatus('success');
            setMessage('Parcours ajouté avec succès !');
            setFormData({
                name: '', date: '', distance: '', elevation: '',
                direction: '', start: '', end: '',
                komootLink: '', gpxLink: '', photoLink: '',
                roadQuality: '', rating: '', status: 'Done', note: ''
            });
            setGpxGeoJson(null);
            setGpxContent(null);
            setIsMapOpen(false); // Reset map state
        } catch (err) {
            setStatus('error');
            setMessage(err instanceof Error ? err.message : String(err));
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    // Auto-generate GPX link from Komoot URL
    useEffect(() => {
        const komootUrl = formData.komootLink;
        if (!komootUrl) return;

        // Try to match standard tour URL
        const match = komootUrl.match(/tour\/(\d+)/);
        if (match && match[1]) {
            const tourId = match[1];
            const downloadUrl = `https://www.komoot.com/tour/${tourId}/download`;

            // Only auto-fill if currently empty to avoid overwriting user custom input
            if (!formData.gpxLink) {
                // eslint-disable-next-line react-hooks/set-state-in-effect -- derives the GPX link from the pasted Komoot URL
                setFormData(prev => ({ ...prev, gpxLink: downloadUrl }));
            }
        }
    }, [formData.komootLink]);

    // --- GPX File Upload & Parsing ---
    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsParsingGpx(true);
        setIsMapOpen(true); // Auto-open map

        const reader = new FileReader();

        reader.onload = (event) => {
            try {
                const text = event.target?.result as string;
                if (!text) return;

                setGpxContent(text); // Save raw content

                // Parse XML
                const parser = new DOMParser();
                const gpxDoc = parser.parseFromString(text, 'text/xml');

                // Convert to GeoJSON
                const geoJson = gpx(gpxDoc);
                setGpxGeoJson(geoJson);
                setMapKey(prev => prev + 1); // Force map re-render

                // Calculate Stats & Direction
                const { totalDistance, totalElevation, latLngs } = calculateStats(geoJson);
                const computedDir = computeDirectionFromCoords(latLngs);

                setFormData(prev => ({
                    ...prev,
                    distance: (totalDistance / 1000).toFixed(1), // km
                    elevation: Math.round(totalElevation).toString(), // m
                    direction: computedDir ? DIRECTION_EN_BY_CODE[computedDir.code] : prev.direction,
                }));

            } catch (err) {
                console.error('Error parsing GPX:', err);
                setMessage('Erreur lors de la lecture du fichier GPX.');
            } finally {
                setIsParsingGpx(false);
            }
        };

        reader.readAsText(file);
    };

    // Helper: Calculate stats & coordinates from GeoJSON
    const calculateStats = (geoJson: GpxGeoJson) => {
        let totalDistance = 0;
        let totalElevation = 0;
        const latLngs: [number, number][] = [];

        const getDist = (c1: number[], c2: number[]) => {
            const R = 6371e3;
            const lat1 = c1[1] * Math.PI / 180;
            const lat2 = c2[1] * Math.PI / 180;
            const dLat = (c2[1] - c1[1]) * Math.PI / 180;
            const dLon = (c2[0] - c1[0]) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(lat1) * Math.cos(lat2) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
            return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        };

        if (geoJson.features) {
            geoJson.features.forEach((feature) => {
                const geom = feature.geometry;
                if (!geom) return;
                const lines =
                    geom.type === 'LineString'
                        ? [geom.coordinates as number[][]]
                        : geom.type === 'MultiLineString'
                            ? (geom.coordinates as number[][][])
                            : [];
                lines.forEach((coords) => {
                    for (let i = 0; i < coords.length; i++) {
                        const pt = coords[i];
                        if (Number.isFinite(pt[1]) && Number.isFinite(pt[0])) {
                            latLngs.push([pt[1], pt[0]]);
                        }
                        if (i < coords.length - 1) {
                            const p2 = coords[i + 1];
                            totalDistance += getDist(pt, p2);
                            if (pt.length > 2 && p2.length > 2) {
                                const diff = p2[2] - pt[2];
                                if (diff > 0) totalElevation += diff;
                            }
                        }
                    }
                });
            });
        }
        return { totalDistance, totalElevation, latLngs };
    };

    // Helper to get embed URL from Komoot link
    const getKomootEmbedUrl = (url: string) => {
        if (!url) return null;
        try {
            const urlObj = new URL(url);
            const match = urlObj.pathname.match(/(.*\/tour\/\d+)/);
            if (match && match[1]) {
                return `${urlObj.origin}${match[1]}/embed?profile=1`;
            }
        } catch {
            return null;
        }
        return null;
    };

    const mapEmbedUrl = getKomootEmbedUrl(formData.komootLink);

    return (
        <div className={cn(adminBandClass, 'overflow-hidden')}>

            {/* COLLAPSIBLE HEADER */}
            <div
                className="flex cursor-pointer items-center justify-between border-b border-line bg-paper-2 px-5 py-3 transition-colors duration-150 hover:bg-paper dark:border-night-line dark:bg-night dark:hover:bg-night-3"
                onClick={() => setIsMapOpen(!isMapOpen)}
            >
                <div className="flex items-center gap-3">
                    <svg className="h-4 w-4 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 7m0 13V7m0 0L9 7" />
                    </svg>
                    <h3 className={cn(adminEyebrowClass, 'text-ink dark:text-snow')}>
                        {isMapOpen ? 'Masquer la carte' : 'Afficher la carte'}
                    </h3>
                </div>
                <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center text-ink-3 dark:text-snow-3 sm:min-h-9 sm:min-w-9"
                    onClick={() => setIsMapOpen(!isMapOpen)}
                    aria-label={isMapOpen ? "Masquer la carte" : "Afficher la carte"}
                    aria-expanded={isMapOpen}
                    aria-controls="map-preview-container"
                >
                    {isMapOpen ? (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                        </svg>
                    ) : (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                    )}
                </button>
            </div>

            {/* MAP SECTION (CONDITIONAL) */}
            {isMapOpen && (
                <div id="map-preview-container" className="w-full h-64 sm:h-80 lg:h-96 bg-paper dark:bg-ink border-b border-line dark:border-night-line relative animate-in slide-in-from-top-4 duration-300">
                    {gpxGeoJson ? (
                        <MapPreview key={mapKey} geoJson={gpxGeoJson} />
                    ) : mapEmbedUrl ? (
                        <iframe
                            src={mapEmbedUrl}
                            width="100%"
                            height="100%"
                            frameBorder="0"
                            allowFullScreen
                            className="absolute inset-0 w-full h-full"
                        ></iframe>
                    ) : (
                        <div className="h-full w-full flex flex-col items-center justify-center text-ink-3 dark:text-snow-3 p-6">
                            {isParsingGpx ? (
                                <div className="animate-pulse flex flex-col items-center">
                                    <svg className="animate-spin h-8 w-8 md:h-8 md:w-8 text-brand mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    <span>Lecture du fichier GPX...</span>
                                </div>
                            ) : (
                                <>
                                    <svg className="h-12 w-12 text-line dark:text-ink-2 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 7m0 13V7m0 0L9 7" />
                                    </svg>
                                    <p className="text-sm">Aperçu de la carte</p>
                                </>
                            )}
                        </div>
                    )}

                    {/* Floating Stats Summary (Optional overlay) */}
                    {(formData.distance || formData.elevation) && (
                        <div className="absolute bottom-4 right-4 z-[400] flex gap-4 rounded-md border border-line bg-white p-3 text-xs dark:border-night-line dark:bg-night-2">
                            <div>
                                <span className={cn(adminEyebrowClass, 'block')}>Distance</span>
                                <span className="block font-semiwide font-bold tabular-nums text-ink dark:text-snow">{formData.distance ? `${formData.distance} km` : '-'}</span>
                            </div>
                            <div>
                                <span className={cn(adminEyebrowClass, 'block')}>Dénivelé</span>
                                <span className="block font-semiwide font-bold tabular-nums text-ink dark:text-snow">{formData.elevation ? `${formData.elevation} m` : '-'}</span>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* FORM SECTION */}
            <div className="p-5 sm:p-6">
                <div className={cn(adminPanelHeadClass, 'mb-6')}>
                    <h2 className={adminBandTitleClass}>Détails du parcours</h2>
                </div>

                <form onSubmit={handleSubmit} className="space-y-8">

                    {/* SECTION: GENERAL */}
                    <div>
                        <h3 className={`${ADMIN_SECTION_HEADING} mb-4`}>Informations Générales</h3>
                        <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-6">
                            <div className="sm:col-span-4">
                                <label htmlFor="trace-name" className={adminLabelClass}>Nom du Parcours</label>
                                <input
                                    id="trace-name"
                                    type="text"
                                    name="name"
                                    required
                                    className={adminInputClass}
                                    value={formData.name}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label htmlFor="trace-date" className={adminLabelClass}>Date</label>
                                <input
                                    id="trace-date"
                                    type="date"
                                    name="date"
                                    required
                                    className={adminInputClass}
                                    value={formData.date}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="sm:col-span-3">
                                <label htmlFor="trace-status" className={adminLabelClass}>Statut</label>
                                <select
                                    id="trace-status"
                                    name="status"
                                    className={adminInputClass}
                                    value={formData.status}
                                    onChange={handleChange}
                                >
                                    <option value="Done">Terminé</option>
                                    <option value="To rate">À noter</option>
                                    <option value="In Progress">En cours</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* SECTION: STATS & LOC */}
                    <div className="border-t border-line dark:border-night-line pt-8">
                        <h3 className={`${ADMIN_SECTION_HEADING} mb-4`}>Localisation & Stats</h3>
                        <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-6">

                            <div className={cn(adminInsetClass, 'col-span-full p-4')}>
                                <label htmlFor="trace-gpx-upload" className={cn(adminLabelClass, 'cursor-pointer')}>
                                    Importer un fichier GPX (Recommandé)
                                </label>
                                <div className="flex flex-col sm:flex-row gap-4 items-center">
                                    <AdminFileInput
                                        id="trace-gpx-upload"
                                        accept=".gpx"
                                        aria-label="Importer un fichier GPX"
                                        onChange={handleFileUpload}
                                    />
                                    <p className="text-xs text-ink-3 dark:text-snow-3 sm:max-w-xs">
                                        Calcule la distance et le dénivelé, et affiche la carte ci-dessus.
                                    </p>
                                </div>
                            </div>

                            <div className="sm:col-span-2">
                                <label htmlFor="trace-direction" className={adminLabelClass}>Direction</label>
                                <select
                                    id="trace-direction"
                                    name="direction"
                                    className={adminInputClass}
                                    value={formData.direction}
                                    onChange={handleChange}
                                >
                                    <option value="">Choisir…</option>
                                    <option value="North">↑ Nord</option>
                                    <option value="South">↓ Sud</option>
                                    <option value="East">→ Est</option>
                                    <option value="West">← Ouest</option>
                                    <option value="North-East">↗ Nord-Est</option>
                                    <option value="North-West">↖ Nord-Ouest</option>
                                    <option value="South-East">↘ Sud-Est</option>
                                    <option value="South-West">↙ Sud-Ouest</option>
                                </select>
                            </div>

                            <div className="sm:col-span-2">
                                <label htmlFor="trace-start" className={adminLabelClass}>Départ</label>
                                <input
                                    id="trace-start"
                                    type="text"
                                    name="start"
                                    placeholder="Ville"
                                    className={adminInputClass}
                                    value={formData.start}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label htmlFor="trace-end" className={adminLabelClass}>Arrivée</label>
                                <input
                                    id="trace-end"
                                    type="text"
                                    name="end"
                                    placeholder="Ville"
                                    className={adminInputClass}
                                    value={formData.end}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="sm:col-span-3">
                                <label htmlFor="trace-distance" className={adminLabelClass}>Distance (km)</label>
                                <input
                                    id="trace-distance"
                                    type="number"
                                    name="distance"
                                    step="0.1"
                                    className={adminInputClass}
                                    value={formData.distance}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="sm:col-span-3">
                                <label htmlFor="trace-elevation" className={adminLabelClass}>Dénivelé (D+)</label>
                                <input
                                    id="trace-elevation"
                                    type="number"
                                    name="elevation"
                                    className={adminInputClass}
                                    value={formData.elevation}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                    </div>

                    {/* SECTION: RATINGS */}
                    <div className="border-t border-line dark:border-night-line pt-8">
                        <h3 className={`${ADMIN_SECTION_HEADING} mb-4`}>Évaluation</h3>
                        <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-6">
                            <div className="sm:col-span-3">
                                <label htmlFor="trace-road-quality" className={adminLabelClass}>Qualité Route</label>
                                <select
                                    id="trace-road-quality"
                                    name="roadQuality"
                                    className={adminInputClass}
                                    value={formData.roadQuality}
                                    onChange={handleChange}
                                >
                                    <option value="">Choisir…</option>
                                    <option value="1 - bad">1 – mauvaise</option>
                                    <option value="2 - bad -> average">2 – mauvaise à moyenne</option>
                                    <option value="3 - average -> good">3 – moyenne à bonne</option>
                                    <option value="4 - good">4 – bonne</option>
                                    <option value="5 - good -> very good">5 – bonne à très bonne</option>
                                    <option value="6 - very good -> excellent">6 – très bonne à excellente</option>
                                    <option value="7 - Excellent">7 – excellente</option>
                                </select>
                            </div>
                            <div className="sm:col-span-3">
                                <label htmlFor="trace-rating" className={adminLabelClass}>Note Globale</label>
                                <select
                                    id="trace-rating"
                                    name="rating"
                                    className={adminInputClass}
                                    value={formData.rating}
                                    onChange={handleChange}
                                >
                                    <option value="">Choisir…</option>
                                    <option value="⭐">1 étoile</option>
                                    <option value="⭐⭐">2 étoiles</option>
                                    <option value="⭐⭐⭐">3 étoiles</option>
                                    <option value="⭐⭐⭐⭐">4 étoiles</option>
                                    <option value="⭐⭐⭐⭐⭐">5 étoiles</option>
                                </select>
                            </div>
                            <div className="col-span-full">
                                <label htmlFor="trace-note" className={adminLabelClass}>Notes / Remarques</label>
                                <textarea
                                    id="trace-note"
                                    name="note"
                                    rows={2}
                                    className={adminTextareaClass}
                                    value={formData.note}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                    </div>

                    {/* SECTION: LINKS */}
                    <div className="border-t border-line dark:border-night-line pt-8">
                        <h3 className={`${ADMIN_SECTION_HEADING} mb-4`}>Liens Externes</h3>
                        <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-6">
                            <div className="col-span-full">
                                <label htmlFor="trace-komoot-link" className={adminLabelClass}>Lien Komoot (Optionnel)</label>
                                <input
                                    id="trace-komoot-link"
                                    type="url"
                                    name="komootLink"
                                    placeholder="https://www.komoot.fr/tour/..."
                                    className={adminInputClass}
                                    value={formData.komootLink}
                                    onChange={handleChange}
                                />
                                <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">
                                    Si vide, la carte au-dessus se basera sur l&apos;import GPX.
                                </p>
                                {/komoot\.[a-z]+/i.test(formData.komootLink) &&
                                  /\/tour\/\d+/i.test(formData.komootLink) &&
                                  !/share_token=/i.test(formData.komootLink) &&
                                  !gpxContent && (
                                    <p className="mt-2 rounded-sm border border-ambre/40 bg-ambre/10 px-3 py-2 text-xs text-ink dark:text-snow">
                                      Astuce : ce lien Komoot ne contient pas de <code className="font-narrow">share_token</code>. Si la sortie est privée sur Komoot, utilisez le lien « Partager » ou importez un fichier <code className="font-narrow">.gpx</code> pour générer la carte interactive et le profil d&apos;altitude.
                                    </p>
                                  )}
                            </div>
                            <div className="sm:col-span-3">
                                <label htmlFor="trace-gpx-link" className={adminLabelClass}>Fichier GPX (URL de référence)</label>
                                <input
                                    id="trace-gpx-link"
                                    type="url"
                                    name="gpxLink"
                                    className={adminInputClass}
                                    value={formData.gpxLink}
                                    onChange={handleChange}
                                />
                                <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">
                                    Pour le téléchargement par les membres (ex: lien Google Drive).
                                </p>
                            </div>
                            <div className="sm:col-span-3">
                                <label htmlFor="trace-photo-link" className={adminLabelClass}>Photo (URL)</label>
                                <input
                                    id="trace-photo-link"
                                    type="url"
                                    name="photoLink"
                                    className={adminInputClass}
                                    value={formData.photoLink}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-3">
                        <AdminFormActions
                            cancelHref="/admin/traces"
                            submitLabel="Ajouter le parcours"
                            submittingLabel="Envoi en cours…"
                            isSubmitting={status === 'loading'}
                        />
                        {status === 'success' && <p role="status" className="text-center text-sm font-semibold text-vert-strong">{message}</p>}
                        {status === 'error' && <p role="alert" className="text-center text-sm font-semibold text-brand-strong">{message}</p>}
                    </div>

                </form>
            </div>
        </div>
    );
}
