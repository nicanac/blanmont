'use client';

import React, { useEffect, useState, useMemo, useRef, useTransition } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  CalendarEvent,
  EventReview,
  RideEffortLevel,
  RidePaceLevel,
  RoadCondition,
  RideWeatherFeedback,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { useGroupLabels } from '../context/GroupLabelsContext';
import { useIsMounted } from '../utils/useIsMounted';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import { PHOTO_WIDTH } from '../lib/cloudinary-url';
import type { CalendarAttendee } from '../lib/poll-attendance';
import { formatDistances, formatRating } from '../utils/format';
import RideWeatherBadge from '../components/ui/RideWeatherBadge';
import { WeatherGlyph } from '../components/carte/WeatherGlyph';
import RideOutfitGuide from '../components/outfit/RideOutfitGuide';
import EventPhotos from './EventPhotos';
import type { EventAlbum } from '../lib/event-albums';
import { rideHoursFromDistances } from '../lib/ride-outfit';
import { submitEventReviewAction, deleteEventReviewAction } from '../actions';
import { hasAnsweredPollForRideAction } from '../actions/polls';
import { toast } from 'sonner';
import { parseDateInfo } from '../lib/carreVert';
import { rideTraceLinks, traceDownloadLabel } from '../lib/ride-traces';
import {
  XMarkIcon,
  MapPinIcon,
  ClockIcon,
  MapIcon,
  UserGroupIcon,
  InformationCircleIcon,
  PencilSquareIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ChatBubbleLeftRightIcon,
  TrashIcon,
  CalendarDaysIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/20/solid';

type AttendeeInfo = CalendarAttendee;

interface CalendarDrawerProps {
  event: CalendarEvent | null;
  open: boolean;
  onClose: () => void;
  attendees?: AttendeeInfo[];
  reviews?: EventReview[];
  /** Gallery albums linked to the ride. */
  albums?: EventAlbum[];
  /** Unlinked albums taken on the ride's day, offered to admins. */
  albumCandidates?: EventAlbum[];
  onReviewsUpdated?: (reviews: EventReview[]) => void;
}

function getInitials(name: string): string {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Checks if a calendar ride has completed
 */
export function isEventDone(isoDate: string, departure: string): boolean {
  if (!isoDate) return false;
  const dateInfo = parseDateInfo(isoDate);
  if (!dateInfo) return false;

  const now = new Date();
  const eventDate = new Date(Date.UTC(dateInfo.year, dateInfo.month - 1, dateInfo.day));
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

  if (eventDate < today) return true;
  if (eventDate > today) return false;

  // Same day: check if past departure + 3 hours
  try {
    const match = departure.match(/(\d{1,2})[h:](\d{0,2})/i);
    if (match) {
      const depHour = parseInt(match[1], 10);
      const depMin = match[2] ? parseInt(match[2], 10) : 0;
      const endTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), depHour + 3, depMin);
      return now >= endTime;
    }
  } catch {
    return now.getHours() >= 13;
  }
  return false;
}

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

function EventReviewForm({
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

export default function CalendarDrawer({
  event,
  open,
  onClose,
  attendees = [],
  reviews = [],
  albums,
  albumCandidates,
  onReviewsUpdated,
}: CalendarDrawerProps): React.ReactElement | null {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const { fullName: groupFullName, compare: compareGroups, key: groupBucket } = useGroupLabels();
  const mounted = useIsMounted();
  const [activeTab, setActiveTab] = useState<'details' | 'debrief'>('details');
  const [showForm, setShowForm] = useState<boolean>(false);
  const [, startTransition] = useTransition();
  // The sheet scrolls as one (cover, figures, tabs, content) so the content gets the whole
  // phone screen once the cover has scrolled away; only the tab bar stays pinned.
  const scrollRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);

  const switchTab = (tab: 'details' | 'debrief'): void => {
    setActiveTab(tab);
    // Scrolled past the cover: start the other tab at its top, right under the pinned tabs.
    const scroller = scrollRef.current;
    const tabs = tabsRef.current;
    if (scroller && tabs && scroller.scrollTop > tabs.offsetTop) scroller.scrollTop = tabs.offsetTop;
  };

  // Find user's existing review if any
  const existingReview = useMemo(() => {
    if (!user?.id || !reviews.length) return null;
    return reviews.find((r) => r.memberId === user.id) || null;
  }, [user, reviews]);

  // Has this member already answered the weekend poll of the ride? Per-member, so it is read
  // when the sheet opens (the calendar page itself is cached). Keyed so a stale answer for
  // another ride or member is never shown.
  const pollKey = open && user?.id && event?.isoDate ? `${user.id}:${event.isoDate}` : null;
  const [pollAnswer, setPollAnswer] = useState<{ key: string; answered: boolean } | null>(null);
  useEffect(() => {
    if (!pollKey || !event?.isoDate) return;
    let cancelled = false;
    hasAnsweredPollForRideAction(event.isoDate)
      .then((answered) => {
        if (!cancelled) setPollAnswer({ key: pollKey, answered });
      })
      .catch(() => {
        // Keep the default "Gérer ma présence" link when the check fails.
      });
    return () => {
      cancelled = true;
    };
  }, [pollKey, event?.isoDate]);
  const hasVoted = pollKey !== null && pollAnswer?.key === pollKey && pollAnswer.answered;

  // Handle Escape key and lock body scroll
  useEffect(() => {
    if (!open) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!event || !open) return null;

  // Format Date in French
  const dateInfo = parseDateInfo(event.isoDate);
  const isWeekend = dateInfo?.isWeekend ?? false;
  let dateStr = event.isoDate;
  if (dateInfo) {
    const utcDate = new Date(Date.UTC(dateInfo.year, dateInfo.month - 1, dateInfo.day));
    dateStr = utcDate.toLocaleDateString('fr-FR', {
      timeZone: 'UTC',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${event.location} ${event.address || ''}`
  )}`;

  const eventDone = isEventDone(event.isoDate, event.departure);
  const canDebrief = eventDone || isAdmin;

  // Aggregate stats
  const averageValue = reviews.length ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length : null;
  const averageRating = averageValue === null ? null : formatRating(averageValue);

  // Attendees grouped by cycling group
  const groupedAttendees = attendees.reduce<Record<string, AttendeeInfo[]>>((acc, curr) => {
    // Merged codes (A, A-) share one heading.
    const grp = groupBucket(curr.group) || 'Sans groupe';
    if (!acc[grp]) acc[grp] = [];
    acc[grp].push(curr);
    return acc;
  }, {});

  const handleDeleteReview = (reviewMemberId: string): void => {
    if (!window.confirm('Voulez-vous vraiment supprimer ce débrief ?')) return;

    startTransition(async () => {
      try {
        const res = await deleteEventReviewAction(event.id, reviewMemberId);
        if (res.success) {
          toast.success('Débrief supprimé.');
          if (onReviewsUpdated) {
            onReviewsUpdated(reviews.filter((r) => r.memberId !== reviewMemberId));
          }
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      className="fixed inset-0 z-50 overflow-hidden"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 flex max-w-full pl-0 sm:pl-10">
        <div className="w-screen max-w-full sm:max-w-xl lg:max-w-2xl bg-white dark:bg-night-2 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 sm:border-l border-line dark:border-night-line">
          <div
            ref={scrollRef}
            data-drawer-scroll=""
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:rgba(156,163,175,0.3)_transparent] pb-[env(safe-area-inset-bottom)] sm:pb-0"
          >
          {/* ──── Header: Editorial Peloton Cover ──── */}
          <div className="relative bg-ink text-white px-4 py-3 sm:p-6 border-b border-night-line overflow-hidden">
            {/* Ambient Watermark */}
            <div className="absolute right-3 -bottom-4 sm:right-4 sm:-bottom-6 pointer-events-none select-none opacity-[0.04] text-5xl sm:text-7xl lg:text-8xl font-black uppercase tracking-tighter text-white">
              PELOTON
            </div>

            <div className="relative z-10 flex items-start justify-between gap-2 sm:gap-4">
              <div className="space-y-1 sm:space-y-2 min-w-0 flex-1">
                {/* Status Badges */}
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/20 text-brand-soft border border-brand/30 px-2 sm:px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.06em]">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                    <span>{isWeekend ? 'Sortie club' : 'Événement'}</span>
                    <span className="hidden sm:inline">{isWeekend ? 'officielle' : 'officiel'}</span>
                  </span>

                  {eventDone ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-vert/20 text-vert-vif border border-vert/30 px-2 sm:px-2.5 py-0.5 text-xs font-semibold">
                      <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>Terminée</span>
                      <span className="hidden sm:inline">· Débriefings ouverts</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 text-white/80 border border-white/10 px-2 sm:px-2.5 py-0.5 text-xs font-medium">
                      <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>À venir</span>
                    </span>
                  )}
                </div>

                {/* Location Title */}
                <h2
                  id="drawer-title"
                  className="text-lg sm:text-2xl lg:text-3xl font-extrabold uppercase tracking-tight text-white font-display break-words line-clamp-2"
                >
                  {event.location}
                </h2>

                {/* French Date Display */}
                <div className="flex items-center gap-1.5 text-xs font-semibold text-snow-3 capitalize">
                  <CalendarDaysIcon className="h-3.5 w-3.5 text-brand shrink-0" />
                  <span className="truncate">{dateStr}</span>
                </div>
              </div>

              <div className="flex items-center shrink-0">
                {/* Phones have no footer: the admin edit link sits by the close button. */}
                {mounted && isAdmin && (
                  <Link
                    href={`/admin/events/${event.id}/edit`}
                    className="sm:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md p-2 text-snow-3 hover:text-white hover:bg-white/10 transition-colors"
                    aria-label="Modifier la sortie dans l'admin"
                    title="Modifier dans l'admin"
                  >
                    <PencilSquareIcon className="h-5 w-5" />
                  </Link>
                )}

                {/* Close Button */}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md p-2 text-snow-3 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                  aria-label="Fermer la fiche de la sortie"
                  title="Fermer la fiche"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>
            </div>
          </div>

          {/* ──── Key Telemetry Stat Strip (Hairline Divided) — one row of four on every screen ──── */}
          <dl className="bg-paper dark:bg-night-2 border-b border-line dark:border-night-line grid grid-cols-4 divide-x divide-line dark:divide-night-line text-center">
            {/* 1. Départ */}
            <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
              <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
                <span className="hidden sm:inline">Heure de départ</span>
                <span className="sm:hidden">Départ</span>
              </dt>
              <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white tabular-nums truncate mt-0.5">
                {event.departure}
              </dd>
            </div>

            {/* 2. Distance */}
            <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
              <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
                <span className="hidden sm:inline">Distance prévue</span>
                <span className="sm:hidden">Distance</span>
              </dt>
              <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white tabular-nums truncate mt-0.5">
                {formatDistances(event.distances) ?? '—'}
              </dd>
            </div>

            {/* 3. Peloton */}
            <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
              <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
                <span className="hidden sm:inline">Groupe / Peloton</span>
                <span className="sm:hidden">Peloton</span>
              </dt>
              <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white truncate mt-0.5">
                {event.group || 'Club'}
              </dd>
            </div>

            {/* 4. Inscrits */}
            <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
              <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
                <span className="hidden sm:inline">Inscrits au départ</span>
                <span className="sm:hidden">Inscrits</span>
              </dt>
              <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white tabular-nums truncate mt-0.5">
                {attendees.length}{' '}
                <span className="hidden sm:inline text-xs font-normal text-ink-3 dark:text-snow-3">
                  {attendees.length === 1 ? 'cycliste' : 'cyclistes'}
                </span>
              </dd>
            </div>
          </dl>

          {/* ──── Segmented View Tabs ──── */}
          <div
            ref={tabsRef}
            className="sticky top-0 z-10 flex border-b border-line dark:border-night-line bg-white dark:bg-night-2 px-3 sm:px-6"
          >
            <button
              type="button"
              onClick={() => switchTab('details')}
              className={`min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
                activeTab === 'details'
                  ? 'border-brand text-brand'
                  : 'border-transparent text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-white'
              }`}
            >
              <MapIcon className="h-4 w-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Programme & Parcours</span>
                <span className="sm:hidden">Parcours</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('debrief')}
              className={`min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
                activeTab === 'debrief'
                  ? 'border-brand text-brand'
                  : 'border-transparent text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-white'
              }`}
            >
              <ChatBubbleLeftRightIcon className="h-4 w-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Débrief du Peloton</span>
                <span className="sm:hidden">Débriefs</span>
              </span>
              {reviews.length > 0 && (
                <span className="rounded-full bg-brand/10 text-brand dark:bg-brand/20 dark:text-brand-soft px-1.5 py-0.5 text-xs font-extrabold tabular-nums">
                  {reviews.length}
                </span>
              )}
            </button>
          </div>

          {/* ──── Scrollable Content Area ──── */}
          <div className="p-3 sm:p-6 space-y-3 sm:space-y-6">
            {/* TAB 1: DETAILS & PARCOURS */}
            {activeTab === 'details' && (
              <div className="space-y-3 sm:space-y-6 animate-in fade-in duration-200">
                {/* Weather forecast, then the outfit it calls for (folded: one line until opened). */}
                <div className="space-y-2">
                  <RideWeatherBadge isoDate={event.isoDate} departure={event.departure} />
                  <RideOutfitGuide
                    isoDate={event.isoDate}
                    departure={event.departure}
                    hours={rideHoursFromDistances(event.distances)}
                  />
                </div>

                {/* Primary Route Action Bar */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
                  {/* One button per trace when the ride has one per group or distance (FFBC rides). */}
                  {rideTraceLinks(event).map((trace) => (
                    <a
                      key={trace.index}
                      href={trace.href}
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong text-white px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em] shadow-xs transition-colors text-center"
                      title="Télécharger ou ouvrir l'itinéraire officiel"
                    >
                      <ArrowDownTrayIcon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{traceDownloadLabel(trace.title)}</span>
                    </a>
                  ))}

                  <a
                    href={mapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-3 hover:border-ink/30 dark:hover:border-white/30 text-ink dark:text-white px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] transition-colors"
                    title="Localiser le point de départ dans Google Maps"
                  >
                    <MapPinIcon className="h-4 w-4 text-brand shrink-0" />
                    <span>Point GPS Maps</span>
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 text-ink-3 dark:text-snow-3 shrink-0" />
                  </a>
                </div>

                {/* Gallery albums of the ride; admins link same-day albums or add one. */}
                <EventPhotos
                  key={event.id}
                  eventId={event.id}
                  isoDate={event.isoDate}
                  albums={albums}
                  candidates={albumCandidates}
                  isAdmin={mounted && isAdmin}
                  eventDone={eventDone}
                />

                {/* Meeting Point Card */}
                <div className="rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-3 p-3 sm:p-5 space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 md:h-8 md:w-8 items-center justify-center rounded-md bg-white dark:bg-night-2 border border-line dark:border-night-line text-brand shadow-2xs shrink-0">
                      <MapPinIcon className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
                      Point de Rassemblement &amp; Départ
                    </span>
                  </div>

                  <div className="space-y-1 text-xs sm:pl-10.5">
                    <div className="font-bold text-ink dark:text-white text-sm">
                      {event.location}
                    </div>
                    {event.address ? (
                      <div className="text-ink-3 dark:text-snow-3 leading-relaxed">
                        {event.address}
                      </div>
                    ) : (
                      <div className="text-ink-3 dark:text-snow-3 italic">
                        Rendez-vous habituel sur la Place de Blanmont ou selon les consignes du capitaine de route.
                      </div>
                    )}
                  </div>
                </div>

                {/* Remarks & Alternatives */}
                {(event.remarks || event.alternative) && (
                  <div className="space-y-2.5 sm:space-y-3">
                    {event.remarks && (
                      <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-4 sm:p-5 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-ink dark:text-white uppercase tracking-wider">
                          <InformationCircleIcon className="h-4 w-4 text-brand shrink-0" />
                          <span>Consignes &amp; Remarques du club</span>
                        </div>
                        <p className="text-xs text-ink-2 dark:text-snow-3 leading-relaxed sm:pl-6">
                          {event.remarks}
                        </p>
                      </div>
                    )}

                    {event.alternative && (
                      <div className="rounded-lg border border-ambre/40 dark:border-ambre/40 bg-ambre/50 dark:bg-ambre-ink/20 p-4 sm:p-5 space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-ambre-ink dark:text-ambre flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-ambre shrink-0" />
                          <span>Option Alternative / Raccourci proposé</span>
                        </div>
                        <p className="text-xs text-ink-2 dark:text-ambre/80 leading-relaxed sm:pl-4">
                          {event.alternative}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Attendees Roster */}
                <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-3 sm:p-5 space-y-3 sm:space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line dark:border-night-line pb-2 sm:pb-3">
                    <div className="flex items-center gap-2">
                      <UserGroupIcon className="h-4 w-4 text-ink dark:text-white shrink-0" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
                        Peloton au Départ ({attendees.length})
                      </h3>
                    </div>

                    <Link
                      href="/sondage"
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
                    >
                      <CheckCircleIcon className="h-4 w-4 shrink-0" />
                      <span>
                        {eventDone ? 'Consulter le sondage' : hasVoted ? "J'ai déjà voté" : 'Gérer ma présence'}
                      </span>
                    </Link>
                  </div>

                  {attendees.length > 0 ? (
                    <div className="space-y-3 sm:space-y-4">
                      {Object.entries(groupedAttendees)
                        .sort(([a], [b]) => compareGroups(a, b))
                        .map(([groupName, members]) => (
                        <div key={groupName} className="space-y-1.5 sm:space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                            <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                              {groupName === 'Sans groupe' ? groupName : groupFullName(groupName)} ({members.length})
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                            {members
                              .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
                              .map((att, idx) => (
                                <div
                                  key={idx}
                                  className="flex min-w-0 items-center gap-2 sm:gap-2.5 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 px-2 py-1.5 sm:px-3 sm:py-2 text-xs text-ink dark:text-white shadow-2xs"
                                >
                                  <MemberAvatar
                                    name={att.name}
                                    // shortcut: hides photos from visitors on screen only; the URLs stay in the public cached page. Load them after sign-in if that matters.
                                    photoUrl={isAuthenticated ? att.photoUrl : undefined}
                                    width={PHOTO_WIDTH.avatar}
                                    sizes="24px"
                                    className="size-6 rounded-full text-xs"
                                  />
                                  <span className="font-semibold truncate" title={att.name}>{att.name}</span>
                                </div>
                              ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-ink-3 dark:text-snow-3 italic py-2">
                      Aucun membre n&apos;a encore confirmé sa participation pour cette sortie. Rendez-vous sur le sondage hebdomadaire pour vous inscrire !
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: DEBRIEF & AVIS DU PELOTON */}
            {activeTab === 'debrief' && (
              <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
                {/* Summary Scorecard */}
                <div className="rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-3 p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                        Évaluation générale du peloton
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-3xl font-extrabold text-ink dark:text-white tabular-nums tracking-tight">
                          {averageRating ? `${averageRating}/5` : '—'}
                        </span>
                        {averageRating && (
                          <div className="flex items-center text-ambre">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <StarIcon
                                key={star}
                                className={`h-5 w-5 ${
                                  star <= Math.round(averageValue ?? 0)
                                    ? 'text-ambre'
                                    : 'text-line dark:text-night-line'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-ink-3 dark:text-snow-3">
                        Basé sur {reviews.length} {reviews.length === 1 ? 'débriefing de membre' : 'débriefings de membres'}.
                      </p>
                    </div>

                    {/* Action Button to Open / Close Form */}
                    {canDebrief && isAuthenticated && (
                      <button
                        type="button"
                        onClick={() => setShowForm(!showForm)}
                        className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-md bg-ink dark:bg-white text-white dark:text-ink hover:bg-night-2 dark:hover:bg-night-3 px-4 py-2 text-xs font-bold uppercase tracking-[0.06em] shadow-xs transition-colors shrink-0 cursor-pointer"
                      >
                        <PencilSquareIcon className="h-4 w-4" />
                        <span>{existingReview ? 'Modifier mon débrief' : 'Partager mon débrief de sortie'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* If Not Completed yet */}
                {!canDebrief && (
                  <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-6 text-center space-y-2">
                    <ClockIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-ink-3 dark:text-snow-3" />
                    <h4 className="text-sm font-bold text-ink dark:text-white">
                      Sortie non encore effectuée
                    </h4>
                    <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
                      Le formulaire d&apos;évaluation et les débriefings du peloton s&apos;ouvriront automatiquement dès le départ de cette sortie.
                    </p>
                  </div>
                )}

                {/* Login Prompt if not logged in and event is done */}
                {canDebrief && !isAuthenticated && (
                  <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-6 text-center space-y-3">
                    <ChatBubbleLeftRightIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-brand" />
                    <h4 className="text-sm font-bold text-ink dark:text-white">
                      Vous avez roulé dans le peloton ?
                    </h4>
                    <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
                      Connectez-vous avec votre compte membre du club pour raconter votre sortie, noter l&apos;allure et associer votre activité Strava ou Garmin.
                    </p>
                    <Link
                      href="/login"
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong text-white px-6 py-2.5 text-xs font-bold uppercase tracking-[0.06em] shadow-xs transition-colors"
                    >
                      <span>Se connecter pour débriefer</span>
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}

                {/* Evaluation Form Subcomponent */}
                {canDebrief && isAuthenticated && (showForm || (!existingReview && reviews.length === 0)) && (
                  <EventReviewForm
                    key={`${event.id}-${existingReview?.id ?? 'new'}`}
                    eventId={event.id}
                    existingReview={existingReview}
                    userName={user?.name}
                    onCancel={() => setShowForm(false)}
                    onSubmitSuccess={(updatedReview) => {
                      setShowForm(false);
                      if (onReviewsUpdated) {
                        const updated = existingReview
                          ? reviews.map((r) => (r.id === updatedReview.id ? updatedReview : r))
                          : [updatedReview, ...reviews.filter((r) => r.id !== updatedReview.id)];
                        onReviewsUpdated(updated);
                      }
                    }}
                    onDelete={handleDeleteReview}
                  />
                )}

                {/* Reviews Stream */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-line dark:border-night-line pb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
                      Récits &amp; Débriefings des Coureurs ({reviews.length})
                    </h3>
                  </div>

                  {reviews.length > 0 ? (
                    <div className="space-y-4">
                      {reviews.map((rev) => {
                        const revDate = rev.createdAt
                          ? (() => {
                              const info = parseDateInfo(rev.createdAt);
                              if (!info) return '';
                              const utcDate = new Date(Date.UTC(info.year, info.month - 1, info.day));
                              return utcDate.toLocaleDateString('fr-FR', {
                                timeZone: 'UTC',
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              });
                            })()
                          : '';

                        const isAuthor = user?.id === rev.memberId;

                        return (
                          <div
                            key={rev.id}
                            className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-4 sm:p-5 space-y-3 shadow-2xs"
                          >
                            {/* Author Row */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                {rev.memberPhotoUrl ? (
                                  <div className="relative h-9 w-9 sm:h-10 sm:w-10 shrink-0 overflow-hidden rounded-full border border-line dark:border-night-line">
                                    <Image
                                      src={rev.memberPhotoUrl}
                                      alt={rev.memberName}
                                      fill
                                      unoptimized
                                      sizes="40px"
                                      className="object-cover"
                                    />
                                  </div>
                                ) : (
                                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-night-2 dark:bg-night-line text-xs font-bold text-white shrink-0 select-none">
                                    {getInitials(rev.memberName)}
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-ink dark:text-white truncate">
                                      {rev.memberName}
                                    </span>
                                    {rev.memberGroup && (
                                      <span className="rounded-xs border border-line dark:border-night-line bg-paper dark:bg-night-2 px-1.5 py-0.5 text-xs font-bold uppercase text-ink-3 dark:text-snow-3 shrink-0">
                                        {groupFullName(rev.memberGroup)}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs text-ink-3 dark:text-snow-3">
                                    {revDate}
                                  </span>
                                </div>
                              </div>

                              {/* Star Rating Display */}
                              <div className="flex items-center gap-1 shrink-0 self-start sm:self-auto pt-0.5 sm:pt-0">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <StarIcon
                                    key={star}
                                    className={`h-4 w-4 ${
                                      star <= rev.rating
                                        ? 'text-ambre'
                                        : 'text-line dark:text-night-line'
                                    }`}
                                  />
                                ))}
                                <span className="ml-1 text-xs font-bold text-ink dark:text-white tabular-nums">
                                  {rev.rating}/5
                                </span>
                              </div>
                            </div>

                            {/* Evaluation Tags Strip */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {rev.effort && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
                                  <span>Effort :</span>
                                  <span className="capitalize">{rev.effort}</span>
                                </span>
                              )}

                              {rev.pace && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
                                  <span>Allure :</span>
                                  <span className="capitalize">{rev.pace.replace('-', ' ')}</span>
                                </span>
                              )}

                              {rev.roadCondition && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
                                  <span>Route :</span>
                                  <span className="capitalize">{rev.roadCondition}</span>
                                </span>
                              )}

                              {rev.weatherEncountered && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
                                  <span>Météo :</span>
                                  <span className="capitalize">{rev.weatherEncountered}</span>
                                </span>
                              )}
                            </div>

                            {/* Comment text */}
                            <p className="text-xs text-ink-2 dark:text-snow-2 leading-relaxed whitespace-pre-line">
                              {rev.comment}
                            </p>

                            {/* Footer of Review: Strava link + Moderation */}
                            <div className="flex items-center justify-between pt-2 border-t border-line dark:border-night-line text-xs">
                              {rev.stravaActivityUrl ? (
                                <a
                                  href={rev.stravaActivityUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-2 dark:text-snow-2 underline decoration-strava decoration-2 underline-offset-2 hover:text-ink dark:hover:text-snow"
                                >
                                  <span>Activité Strava du coureur</span>
                                  <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                                </a>
                              ) : (
                                <span />
                              )}

                              {mounted && (isAuthor || isAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReview(rev.memberId)}
                                  className="min-h-[44px] inline-flex items-center text-xs font-semibold text-ink-3 dark:text-snow-3 hover:text-brand transition-colors cursor-pointer"
                                >
                                  Supprimer
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-3 p-8 text-center space-y-2">
                      <ChatBubbleLeftRightIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-ink-3 dark:text-snow-3" />
                      <h4 className="text-xs font-bold text-ink dark:text-white uppercase tracking-wider">
                        Aucun débriefing enregistré pour le moment
                      </h4>
                      <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
                        Soyez le premier membre du club à raconter la sortie, partager vos sensations et évaluer le rythme du peloton !
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          </div>

          {/* ──── Footer (tablet and desktop; phones use the header's close and edit buttons) ──── */}
          <div className="hidden sm:flex p-4 border-t border-line dark:border-night-line items-center justify-between gap-3 bg-paper dark:bg-night-2 shrink-0">
            {mounted && isAdmin ? (
              <Link
                href={`/admin/events/${event.id}/edit`}
                className="min-h-[44px] inline-flex items-center justify-center rounded-md bg-ink dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-ink hover:bg-night-2 dark:hover:bg-night-3 transition-colors"
              >
                <PencilSquareIcon className="h-4 w-4 mr-1.5 shrink-0" />
                <span>Modifier dans l&apos;admin</span>
              </Link>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] inline-flex items-center justify-center rounded-md border border-line dark:border-night-line bg-white dark:bg-night-3 px-6 py-2 text-xs font-semibold text-ink dark:text-white hover:bg-paper dark:hover:bg-night-line hover:border-ink/30 dark:hover:border-white/30 transition-colors cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
