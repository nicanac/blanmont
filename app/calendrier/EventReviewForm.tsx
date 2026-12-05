'use client';

import React, { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { TrashIcon } from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/20/solid';
import type { EventReview, RideEffortLevel, RidePaceLevel, RoadCondition, RideWeatherFeedback } from '../types';
import { WeatherGlyph } from '../components/carte/WeatherGlyph';
import { submitEventReviewAction } from '../actions';

/**
 * The member's debrief of a ride (rating, effort, pace, road, felt weather, story, Strava
 * link), shown in the « Débrief » tab of the ride sheet.
 */

const RATING_LABELS: Record<number, string> = {
  1: 'Sortie galère / éprouvante',
  2: 'Difficile / météo rude',
  3: 'Bonne sortie d’entraînement',
  4: 'Très belle sortie / peloton soudé',
  5: 'Sortie d’anthologie, mémorable',
};

const EFFORT_OPTIONS: { id: RideEffortLevel; label: string; icon: string }[] = [
  { id: 'tranquille', label: 'Tranquille', icon: '☕' },
  { id: 'modere', label: 'Modéré', icon: '🚴' },
  { id: 'soutenu', label: 'Soutenu', icon: '⚡' },
  { id: 'intense', label: 'Intense', icon: '🌪️' },
  { id: 'epique', label: 'Épique', icon: '💥' },
];

const PACE_OPTIONS: { id: RidePaceLevel; label: string }[] = [
  { id: 'trop-lent', label: 'Trop lent' },
  { id: 'parfait', label: 'Rythme parfait' },
  { id: 'trop-rapide', label: 'Bordures / Rapide' },
  { id: 'irregulier', label: 'Accordéon' },
];

const ROAD_OPTIONS: { id: RoadCondition; label: string }[] = [
  { id: 'impeccable', label: 'Bitume impeccable' },
  { id: 'bonne', label: 'Bon état général' },
  { id: 'degradee', label: 'Gravillons / Nids de poule' },
  { id: 'piegeuse', label: 'Tracé piégeux' },
];

/** Felt weather, drawn with the sheet's sky glyphs (WMO code) instead of emoji; wind has its own mark. */
const WEATHER_OPTIONS: { id: RideWeatherFeedback; label: string; sky: number | 'wind' }[] = [
  { id: 'soleil', label: 'Soleil', sky: 0 },
  { id: 'vent', label: 'Vent de face', sky: 'wind' },
  { id: 'pluvieux', label: 'Pluie / Humide', sky: 61 },
  { id: 'froid', label: 'Froid', sky: 71 },
  { id: 'ideal', label: 'Idéal', sky: 1 },
];

/** Three wind strokes in the WeatherGlyph line weight. */
function WindGlyph({ className }: { className?: string }): React.ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5M3 12h16a2.5 2.5 0 1 1-2.5 2.5M3 16h8" />
    </svg>
  );
}

interface EventReviewFormProps {
  eventId: string;
  existingReview: EventReview | null;
  userName?: string;
  onCancel: () => void;
  onSubmitSuccess: (review: EventReview) => void;
  onDelete: (memberId: string) => void;
}

export default function EventReviewForm({
  eventId,
  existingReview,
  userName,
  onCancel,
  onSubmitSuccess,
  onDelete,
}: EventReviewFormProps): React.ReactElement {
  const [isSubmitting, startTransition] = useTransition();
  const [rating, setRating] = useState<number>(existingReview?.rating ?? 5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [effort, setEffort] = useState<RideEffortLevel | undefined>(existingReview?.effort ?? 'modere');
  const [pace, setPace] = useState<RidePaceLevel | undefined>(existingReview?.pace ?? 'parfait');
  const [roadCondition, setRoadCondition] = useState<RoadCondition | undefined>(existingReview?.roadCondition ?? 'bonne');
  const [weatherEncountered, setWeatherEncountered] = useState<RideWeatherFeedback | undefined>(
    existingReview?.weatherEncountered ?? 'soleil'
  );
  const [comment, setComment] = useState<string>(existingReview?.comment ?? '');
  const [stravaUrl, setStravaUrl] = useState<string>(existingReview?.stravaActivityUrl ?? '');

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!comment.trim()) {
      toast.error('Veuillez écrire quelques mots pour résumer votre sortie.');
      return;
    }

    startTransition(async () => {
      try {
        const res = await submitEventReviewAction({
          eventId,
          rating,
          comment: comment.trim(),
          effort,
          pace,
          roadCondition,
          weatherEncountered,
          stravaActivityUrl: stravaUrl.trim() || undefined,
        });

        if (res.success && res.review) {
          toast.success(existingReview ? 'Votre débrief a été mis à jour.' : 'Merci pour votre débrief de sortie.');
          onSubmitSuccess(res.review);
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Erreur lors de la publication.');
      }
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-4 sm:p-6 space-y-4 sm:space-y-5 animate-in fade-in duration-200"
    >
      <div className="flex items-center justify-between border-b border-line dark:border-night-line pb-3">
        <div>
          <h4 className="text-sm font-bold text-ink dark:text-white">
            {existingReview ? 'Modifier votre débrief de sortie' : 'Partager votre débrief de sortie'}
          </h4>
          <span className="text-xs text-ink-3 dark:text-snow-3">
            Publié au nom de <strong className="text-ink dark:text-white">{userName}</strong>
          </span>
        </div>

        {existingReview && (
          <button
            type="button"
            onClick={() => onDelete(existingReview.memberId)}
            className="min-h-[44px] inline-flex items-center gap-1 text-xs text-brand hover:text-brand font-semibold"
            title="Supprimer définitivement mon débrief"
          >
            <TrashIcon className="h-4 w-4" />
            <span>Supprimer</span>
          </button>
        )}
      </div>

      {/* 1. Overall Star Rating */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
          Note globale de la sortie
        </label>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              onMouseEnter={() => setHoverRating(star)}
              onMouseLeave={() => setHoverRating(null)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center p-1 hover:scale-110 transition-transform focus:outline-hidden"
              aria-label={`${star} étoile${star > 1 ? 's' : ''} sur 5`}
            >
              <StarIcon
                className={`h-7 w-7 md:h-7 md:w-7 transition-colors ${
                  star <= (hoverRating ?? rating)
                    ? 'text-ambre'
                    : 'text-line dark:text-night-line'
                }`}
              />
            </button>
          ))}
          <span className="ml-2 text-xs font-bold text-ink dark:text-white tabular-nums">
            {rating} / 5
          </span>
        </div>
        <p className="text-xs font-medium text-brand">
          {RATING_LABELS[hoverRating ?? rating]}
        </p>
      </div>

      {/* 2. Effort Ressenti (RPE) */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
          Effort physique ressenti (RPE)
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {EFFORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setEffort(opt.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center p-2 rounded-md border text-xs font-semibold transition-all last:col-span-2 sm:last:col-span-1 ${
                effort === opt.id
                  ? 'border-brand bg-brand/10 text-brand dark:text-snow font-bold'
                  : 'border-line dark:border-night-line bg-paper dark:bg-night-2 text-ink-3 dark:text-snow-3 hover:border-ink/30 dark:hover:border-white/30'
              }`}
            >
              <span className="text-base leading-none mb-1">{opt.icon}</span>
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Allure & Peloton */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
          Allure & Cohésion du peloton
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PACE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPace(opt.id)}
              className={`min-h-[44px] flex items-center justify-center px-3 py-2 rounded-md border text-xs font-semibold text-center transition-all ${
                pace === opt.id
                  ? 'border-brand bg-brand/10 text-brand dark:text-snow font-bold'
                  : 'border-line dark:border-night-line bg-paper dark:bg-night-2 text-ink-3 dark:text-snow-3 hover:border-ink/30 dark:hover:border-white/30'
              }`}
            >
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Routes & Revêtement */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
          Qualité du tracé & de la chaussée
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {ROAD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRoadCondition(opt.id)}
              className={`min-h-[44px] flex items-center justify-center px-3 py-2 rounded-md border text-xs font-semibold text-center transition-all ${
                roadCondition === opt.id
                  ? 'border-brand bg-brand/10 text-brand dark:text-snow font-bold'
                  : 'border-line dark:border-night-line bg-paper dark:bg-night-2 text-ink-3 dark:text-snow-3 hover:border-ink/30 dark:hover:border-white/30'
              }`}
            >
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 5. Météo Rencontrée */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
          Météo vécue sur le vélo
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {WEATHER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setWeatherEncountered(opt.id)}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border text-xs font-semibold transition-all last:col-span-2 sm:last:col-span-1 ${
                weatherEncountered === opt.id
                  ? 'border-brand bg-brand/10 text-brand dark:text-snow font-bold'
                  : 'border-line dark:border-night-line bg-paper dark:bg-night-2 text-ink-3 dark:text-snow-3 hover:border-ink/30 dark:hover:border-white/30'
              }`}
            >
              {opt.sky === 'wind' ? (
                <WindGlyph className="size-4 shrink-0" />
              ) : (
                <WeatherGlyph code={opt.sky} className="size-4" />
              )}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 6. Comment Textarea */}
      <div className="space-y-1.5">
        <label
          htmlFor="debrief-comment"
          className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white"
        >
          Récit de la sortie, anecdotes & ambiance
        </label>
        <textarea
          id="debrief-comment"
          rows={3}
          required
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Racontez vos sensations sur le vélo, l’ambiance dans le peloton, les faits marquants ou difficultés du parcours..."
          className="w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 p-3 text-xs text-ink dark:text-white placeholder-ink-3 focus:outline-hidden focus:ring-2 focus:ring-brand focus:border-transparent caret-brand"
        />
      </div>

      {/* 7. Optional Strava URL */}
      <div className="space-y-1.5">
        <label
          htmlFor="strava-url"
          className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white"
        >
          Lien activité Strava ou Garmin Connect (optionnel)
        </label>
        <input
          id="strava-url"
          type="url"
          value={stravaUrl}
          onChange={(e) => setStravaUrl(e.target.value)}
          placeholder="https://www.strava.com/activities/... ou https://connect.garmin.com/..."
          className="w-full min-h-[44px] rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 px-3 py-2 text-xs text-ink dark:text-white placeholder-ink-3 focus:outline-hidden focus:ring-2 focus:ring-brand focus:border-transparent caret-brand"
        />
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-md border border-line dark:border-night-line px-4 py-2 text-xs font-semibold text-ink-3 dark:text-snow-3 hover:bg-paper dark:hover:bg-night-line cursor-pointer"
        >
          Annuler
        </button>

        <button
          type="submit"
          disabled={isSubmitting}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong text-white px-5 py-2 text-xs font-bold uppercase tracking-[0.06em] shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting
            ? 'Enregistrement en cours...'
            : existingReview
              ? 'Mettre à jour mon débrief'
              : 'Publier mon débrief'}
        </button>
      </div>
    </form>
  );
}
