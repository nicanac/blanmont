'use client';

import React, { useEffect, useState, useMemo, useRef, useTransition } from 'react';
import Link from 'next/link';
import { CalendarEvent, EventReview } from '../types';
import { useAuth } from '../context/AuthContext';
import { useIsMounted } from '../utils/useIsMounted';
import type { CalendarAttendee } from '../lib/poll-attendance';
import type { EventAlbum } from '../lib/event-albums';
import type { RideRoute } from './ride-routes';
import { deleteEventReviewAction } from '../actions';
import { hasAnsweredPollForRideAction } from '../actions/polls';
import { toast } from 'sonner';
import { parseDateInfo } from '../lib/carreVert';
import { MapIcon, PencilSquareIcon, ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';
import { isEventDone } from './ride-status';
import DrawerCover from './DrawerCover';
import DrawerDetails from './DrawerDetails';
import DrawerDebrief from './DrawerDebrief';

// The view and its tests read the ride status from here.
export { isEventDone } from './ride-status';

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
  /** Catalogue route the ride follows, drawn for members. */
  route?: RideRoute;
  onReviewsUpdated?: (reviews: EventReview[]) => void;
}

export default function CalendarDrawer({
  event,
  open,
  onClose,
  attendees = [],
  reviews = [],
  albums,
  albumCandidates,
  route,
  onReviewsUpdated,
}: CalendarDrawerProps): React.ReactElement | null {
  const { user, isAuthenticated, isAdmin } = useAuth();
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

  const eventDone = isEventDone(event.isoDate, event.departure);
  const canDebrief = eventDone || isAdmin;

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
          <DrawerCover
            event={event}
            dateStr={dateStr}
            isWeekend={isWeekend}
            eventDone={eventDone}
            attendeeCount={attendees.length}
            canEdit={mounted && isAdmin}
            onClose={onClose}
          />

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
              <DrawerDetails
                event={event}
                attendees={attendees}
                albums={albums}
                albumCandidates={albumCandidates}
                route={route}
                eventDone={eventDone}
                hasVoted={hasVoted}
                isAuthenticated={isAuthenticated}
                isAdmin={mounted && isAdmin}
              />
            )}

            {/* TAB 2: DEBRIEF & AVIS DU PELOTON */}
            {activeTab === 'debrief' && (
              <DrawerDebrief
                event={event}
                reviews={reviews}
                existingReview={existingReview}
                userId={user?.id}
                userName={user?.name}
                canDebrief={canDebrief}
                isAuthenticated={isAuthenticated}
                isAdmin={mounted && isAdmin}
                showForm={showForm}
                onToggleForm={() => setShowForm(!showForm)}
                onCloseForm={() => setShowForm(false)}
                onReviewsUpdated={onReviewsUpdated}
                onDeleteReview={handleDeleteReview}
              />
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
