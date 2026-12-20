'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { computeDirectionFromPolyline, DIRECTION_EN_BY_CODE } from '@/app/utils/direction';
import { suggestTraceName } from '../traceName';
import { Select } from '@/app/components/ui/Select';
import SimilarTracesWarning from '@/app/features/admin/components/SimilarTracesWarning';
import { polylineStart } from '@/app/features/admin/trace-duplicates';

// Dynamic import for Leaflet map
const MapPreview = dynamic(() => import('../../traces/components/MapPreview'), { ssr: false });

export interface TraceImportData {
    name: string;
    distance: number;
    total_elevation_gain: number;
    map: {
        summary_polyline: string;
    };
    total_photo_count?: number;
    mapUrl?: string;
}

interface TracePreviewFormProps {
    data: TraceImportData;
    onImport: (details: {
        name: string;
        direction: string;
        surface: string;
        rating: string;
        distance: number;
        elevation: number;
        description: string;
    }) => Promise<void>;
    isLoading: boolean;
}

export default function TracePreviewForm({ data, onImport, isLoading }: TracePreviewFormProps) {
    const initialDirection = useMemo(() => {
        const computed = computeDirectionFromPolyline(data.map?.summary_polyline);
        return computed ? DIRECTION_EN_BY_CODE[computed.code] : '';
    }, [data.map?.summary_polyline]);
    const [direction, setDirection] = useState(initialDirection);
    const startPoint = useMemo(() => polylineStart(data.map?.summary_polyline), [data.map?.summary_polyline]);
    // An id-like name (COURSE_440063455, Morning Ride…) is replaced by one built from the track.
    const [suggestedName] = useState(() =>
        suggestTraceName(data.name, { distanceKm: data.distance / 1000, direction: initialDirection }),
    );
    const nameWasReplaced = suggestedName !== data.name.trim();
    const [editedName, setEditedName] = useState(suggestedName);
    const [surface, setSurface] = useState('Road');
    const [rating, setRating] = useState('⭐⭐⭐');

    // New editable fields
    // metres → km, rounded to 0.1 km (a GPX sum has 13 decimals: 104.5015948720771)
    const [editedDistance, setEditedDistance] = useState(Math.round(data.distance / 100) / 10);
    const [editedElevation, setEditedElevation] = useState(data.total_elevation_gain);
    const [description, setDescription] = useState('');

    // Check if elevation data is missing (0 or very low)
    const elevationMissing = data.total_elevation_gain === 0;

    const handleImportClick = () => {
        onImport({
            name: editedName,
            direction,
            surface,
            rating,
            distance: editedDistance,
            elevation: editedElevation,
            description
        });
    };

    return (
        <div className="py-6 px-4 sm:px-6 lg:px-8">
            {/* Map Preview Section - Full Width similar to AddTraceForm */}
            <div className="mb-8 rounded-lg overflow-hidden border border-line dark:border-night-line bg-paper-2 dark:bg-night-2">
                <div className="h-64 sm:h-80 w-full">
                    {data.map?.summary_polyline ? (
                        <MapPreview summaryPolyline={data.map.summary_polyline} />
                    ) : (
                        <div className="h-full w-full flex items-center justify-center text-ink-3 dark:text-snow-3">
                            Pas de données cartographiques
                        </div>
                    )}
                </div>
                {/* Stats Overlay similar to AddTraceForm */}
                <div className="bg-paper-2 dark:bg-night-3 px-4 py-3 border-t border-line dark:border-night-line flex gap-6 text-sm">
                    <div>
                        <span className="text-ink-3 dark:text-snow-3 font-medium mr-2">Distance:</span>
                        <span className="font-bold tabular-nums text-ink dark:text-snow">{editedDistance.toFixed(1)} km</span>
                    </div>
                    <div>
                        <span className="text-ink-3 dark:text-snow-3 font-medium mr-2">Dénivelé:</span>
                        <span className="font-bold tabular-nums text-ink dark:text-snow">{editedElevation} m</span>
                    </div>
                </div>
            </div>

            <div className="space-y-8 max-w-4xl mx-auto">
                {/* Same name, or same departure and length, already in the catalogue: say so before importing. */}
                <SimilarTracesWarning candidate={{ name: editedName, distanceKm: editedDistance, start: startPoint }} />

                {/* SECTION: GENERAL */}
                <div>
                    <h3 className="text-lg font-bold text-ink dark:text-white mb-4">Informations Générales</h3>
                    <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-6">
                        {/* Name */}
                        <div className="sm:col-span-4">
                            <label htmlFor="trace-import-name" className="block text-sm font-medium text-ink dark:text-white">Nom du Parcours</label>
                            <input
                                id="trace-import-name"
                                type="text"
                                aria-describedby={nameWasReplaced ? 'trace-import-name-hint' : undefined}
                                value={editedName}
                                onChange={(e) => setEditedName(e.target.value)}
                                className="mt-1 block w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-3 text-ink dark:text-white shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm p-2 transition-colors duration-150"
                            />
                            {nameWasReplaced && (
                                <p id="trace-import-name-hint" className="mt-1 text-xs text-ink-3 dark:text-snow-3">
                                    Nom proposé : l’original («&nbsp;{data.name.trim() || 'sans nom'}&nbsp;») ne décrit pas le parcours. Modifiez-le si besoin.
                                </p>
                            )}
                        </div>

                        {/* Rating */}
                        <div className="sm:col-span-2">
                            <label className="block text-sm font-medium text-ink dark:text-white">Difficulté (Rating)</label>
                            <Select
                                value={rating}
                                onChange={(e) => setRating(e.target.value)}
                                className="mt-1 block w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-3 text-ink dark:text-white shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm p-2 transition-colors duration-150"
                            >
                                <option value="⭐">⭐ (Facile)</option>
                                <option value="⭐⭐">⭐⭐</option>
                                <option value="⭐⭐⭐">⭐⭐⭐ (Moyen)</option>
                                <option value="⭐⭐⭐⭐">⭐⭐⭐⭐ (Difficile)</option>
                                <option value="⭐⭐⭐⭐⭐">⭐⭐⭐⭐⭐ (Expert)</option>
                            </Select>
                        </div>

                        {/* Direction */}
                        <div className="sm:col-span-3">
                            <label className="block text-sm font-medium text-ink dark:text-white">Direction</label>
                            <Select
                                value={direction}
                                onChange={(e) => setDirection(e.target.value)}
                                className="mt-1 block w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-3 text-ink dark:text-white shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm p-2 transition-colors duration-150"
                            >
                                <option value="">Automatique / Non précisé</option>
                                <option value="North">↑ Nord</option>
                                <option value="South">↓ Sud</option>
                                <option value="East">→ Est</option>
                                <option value="West">← Ouest</option>
                                <option value="North-East">↗ Nord-Est</option>
                                <option value="North-West">↖ Nord-Ouest</option>
                                <option value="South-East">↘ Sud-Est</option>
                                <option value="South-West">↙ Sud-Ouest</option>
                            </Select>
                        </div>

                        {/* Surface */}
                        <div className="sm:col-span-3">
                            <label className="block text-sm font-medium text-ink dark:text-white">Type de vélo</label>
                            <Select
                                value={surface}
                                onChange={(e) => setSurface(e.target.value)}
                                className="mt-1 block w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-3 text-ink dark:text-white shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm p-2 transition-colors duration-150"
                            >
                                <option value="Road">Route</option>
                                <option value="Gravel">Gravel</option>
                                <option value="Mixed">Mixte</option>
                                <option value="MTB">VTT</option>
                                <option value="Path">Chemin</option>
                            </Select>
                        </div>

                        {/* Additional Stats Section */}
                        <div className="sm:col-span-6 pt-4 border-t border-line dark:border-night-line mt-2">
                            <h4 className="text-sm font-semibold text-ink dark:text-white mb-3">Statistiques (Modifiables)</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-ink dark:text-white">Distance (km)</label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={editedDistance}
                                        onChange={(e) => setEditedDistance(parseFloat(e.target.value) || 0)}
                                        className="mt-1 block w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-3 text-ink dark:text-white shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm p-2 transition-colors duration-150"
                                    />
                                    <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">Format: xx.x km</p>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-ink dark:text-white">
                                        Dénivelé (m)
                                        {elevationMissing && (
                                            <span className="ml-2 text-ambre-ink dark:text-ambre font-normal text-xs inline-flex items-center">
                                                <ExclamationTriangleIcon className="h-3 w-3 mr-1" />
                                                À vérifier
                                            </span>
                                        )}
                                    </label>
                                    <input
                                        type="number"
                                        value={editedElevation}
                                        onChange={(e) => setEditedElevation(parseInt(e.target.value) || 0)}
                                        className={`mt-1 block w-full rounded-md shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm p-2 border transition-colors duration-150 ${elevationMissing ? 'border-ambre bg-ambre/60 dark:bg-ambre-ink/30 dark:border-ambre/40 dark:text-ambre' : 'border-line dark:border-night-line bg-white dark:bg-night-3 text-ink dark:text-white'}`}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Description */}
                        <div className="sm:col-span-6">
                            <label className="block text-sm font-medium text-ink dark:text-white">Description / Note</label>
                            <div className="mt-1">
                                <textarea
                                    rows={4}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Ajoutez une description, état des routes, points d'intérêt..."
                                    className="block w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-3 text-ink dark:text-white shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm p-2 placeholder:text-ink-3 dark:placeholder:text-snow-3 transition-colors duration-150"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Actions */}
                <div className="pt-5 border-t border-line dark:border-night-line">
                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={handleImportClick}
                            disabled={isLoading}
                            className="ml-3 inline-flex items-center justify-center rounded-md border border-transparent bg-brand min-h-[44px] py-2 px-5 text-sm font-semibold text-white shadow-xs hover:bg-brand-strong focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
                        >
                            {isLoading ? 'Création en cours...' : 'Créer le parcours'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}