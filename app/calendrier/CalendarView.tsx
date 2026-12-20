'use client';

import { useState, useMemo, useEffect, useCallback, type ReactElement } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarEvent, EventReview } from '../types';
import type { EventAlbums } from '../lib/event-albums';
import type { RideRoute } from './ride-routes';
import CalendarDrawer, { isEventDone } from './CalendarDrawer';
import { parseDateInfo } from '../lib/carreVert';
import { orderAgendaEvents } from '../lib/agendaOrder';
import type { CalendarAttendee } from '../lib/poll-attendance';
import { hasRideTrace } from '../lib/ride-traces';
import { useAuth } from '../context/AuthContext';
import { useIsMounted } from '../utils/useIsMounted';
import AgendaItem from './AgendaItem';
import CalendarToolbar from './CalendarToolbar';
import MonthGrid from './MonthGrid';
import MonthAgenda from './MonthAgenda';
import SearchResults, { type SearchGroup } from './SearchResults';
import SeasonRibbon from './SeasonRibbon';
import { seasonRibbon } from './season-ribbon';
import {
  MONTH_NAMES,
  eventMatchesQuery,
  localIso,
  normalizeText,
  passesFilter,
  type FilterType,
  type ViewMode,
} from './calendar-helpers';

type AttendeeInfo = CalendarAttendee;

/**
 * /calendrier: the toolbar (month, search, view, filters), then the season-wide search
 * results, the month grid or the month agenda, and the ride sheet (drawer).
 */
export default function CalendarView({
  events,
  attendanceMap = {},
  initialReviewsMap = {},
  albums = { linked: {}, candidates: {} },
  routes = {},
}: {
  events: CalendarEvent[];
  attendanceMap?: Record<string, AttendeeInfo[]>;
  initialReviewsMap?: Record<string, EventReview[]>;
  /** Gallery albums of each ride: linked ones, and same-day candidates for admins. */
  albums?: EventAlbums;
  /** Catalogue route of each ride, by trace id, drawn in the ride sheet for members. */
  routes?: Record<string, RideRoute>;
}): ReactElement {
  const { isAdmin } = useAuth();
  const mounted = useIsMounted();
  const searchParams = useSearchParams();

  const paramDate = searchParams?.get('date');
  const paramEventId = searchParams?.get('event') || searchParams?.get('eventId');

  const initialSelection = useMemo(() => {
    let targetEvent: CalendarEvent | null = null;
    let initialDate = new Date();

    if (paramEventId) {
      targetEvent = events.find((e) => e.id === paramEventId) || null;
    }
    if (!targetEvent && paramDate) {
      const dateInfo = parseDateInfo(paramDate);
      const targetIso = dateInfo ? dateInfo.isoDate : paramDate;
      targetEvent = events.find((e) => e.isoDate === targetIso) || null;
    }

    if (targetEvent) {
      const dateInfo = parseDateInfo(targetEvent.isoDate);
      if (dateInfo) {
        initialDate = new Date(dateInfo.year, dateInfo.month - 1, dateInfo.day);
      }
    } else if (paramDate) {
      const dateInfo = parseDateInfo(paramDate);
      if (dateInfo) {
        initialDate = new Date(dateInfo.year, dateInfo.month - 1, dateInfo.day);
      }
    }

    return { initialDate, targetEvent };
  }, [paramDate, paramEventId, events]);

  const [currentDate, setCurrentDate] = useState<Date>(() => initialSelection.initialDate);
  const [viewMode, setViewMode] = useState<ViewMode>('agenda');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(() => initialSelection.targetEvent);
  const [reviewsMap, setReviewsMap] = useState<Record<string, EventReview[]>>(initialReviewsMap);

  const [prevParamKey, setPrevParamKey] = useState(`${paramDate || ''}:${paramEventId || ''}`);
  const currentParamKey = `${paramDate || ''}:${paramEventId || ''}`;

  if (currentParamKey !== prevParamKey) {
    setPrevParamKey(currentParamKey);
    if (initialSelection.targetEvent) {
      setSelectedEvent(initialSelection.targetEvent);
      setCurrentDate(initialSelection.initialDate);
    } else if (paramDate) {
      setCurrentDate(initialSelection.initialDate);
    }
  }

  const handleReviewsUpdated = useCallback((eventId: string, newReviews: EventReview[]) => {
    setReviewsMap((prev) => ({
      ...prev,
      [eventId]: newReviews,
    }));
  }, []);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const today = new Date();
  const todayStr = localIso(today);

  const isSearching = Boolean(searchQuery.trim());

  // Global search across ALL months and years (past & future) with diacritic normalization
  const searchedEvents = useMemo(() => {
    if (!isSearching) return [];
    const query = normalizeText(searchQuery);
    const matches = events.filter(
      (e) => Boolean(e.isoDate) && passesFilter(e, filterType, hasRideTrace) && eventMatchesQuery(e, query)
    );
    return orderAgendaEvents(matches, (e) => isEventDone(e.isoDate, e.departure));
  }, [events, searchQuery, filterType, isSearching]);

  // Month Events (for standard month-by-month navigation)
  const monthEvents = useMemo(() => {
    const inMonth = events.filter((e) => {
      if (!e.isoDate) return false;
      const dateInfo = parseDateInfo(e.isoDate);
      if (!dateInfo || dateInfo.year !== year || dateInfo.month - 1 !== month) return false;
      return passesFilter(e, filterType, hasRideTrace);
    });
    // Agenda order (next ride on top); the grid places events by date so it is unaffected
    return orderAgendaEvents(inMonth, (e) => isEventDone(e.isoDate, e.departure));
  }, [events, year, month, filterType]);

  // Next immediate scheduled event for highlighting (never a ride that has already finished).
  const nextScheduledEventId = useMemo(() => {
    const future = events
      .filter((e) => e.isoDate >= todayStr && !isEventDone(e.isoDate, e.departure))
      .sort((a, b) => a.isoDate.localeCompare(b.isoDate));
    return future.length > 0 ? future[0].id : null;
  }, [events, todayStr]);

  // Season ribbon of the shown year: one tick per ride, unfiltered.
  const ribbon = useMemo(
    () => seasonRibbon(events, year, (e) => isEventDone(e.isoDate, e.departure), nextScheduledEventId),
    [events, year, nextScheduledEventId]
  );

  // Group searched events by month for clear scanability
  const groupedSearchedEvents = useMemo(() => {
    if (!isSearching) return [];
    const groups: SearchGroup[] = [];
    searchedEvents.forEach((ev) => {
      const [y, m] = ev.isoDate.split('-').map(Number);
      const monthLabel = `${MONTH_NAMES[m - 1]} ${y}`;
      // Only merge with the previous group: a month can appear twice (upcoming, then past)
      let grp = groups[groups.length - 1];
      if (!grp || grp.monthLabel !== monthLabel) {
        grp = { monthKey: `${y}-${m}-${groups.length}`, monthLabel, events: [] };
        groups.push(grp);
      }
      grp.events.push(ev);
    });
    return groups;
  }, [searchedEvents, isSearching]);

  // Base events for count badges (month or search, unfiltered by category)
  const baseEventsForCounts = useMemo(() => {
    if (isSearching) {
      const query = normalizeText(searchQuery);
      return events.filter((e) => Boolean(e.isoDate) && eventMatchesQuery(e, query));
    }

    return events.filter((e) => {
      if (!e.isoDate) return false;
      const dateInfo = parseDateInfo(e.isoDate);
      return dateInfo?.year === year && dateInfo?.month - 1 === month;
    });
  }, [events, isSearching, searchQuery, year, month]);

  const filterCounts = useMemo(() => {
    let saturday = 0;
    let sunday = 0;
    let gpx = 0;

    baseEventsForCounts.forEach((e) => {
      const dateInfo = parseDateInfo(e.isoDate);
      if (dateInfo?.dayOfWeek === 6) saturday++;
      if (dateInfo?.dayOfWeek === 0) sunday++;
      if (hasRideTrace(e)) gpx++;
    });

    return {
      all: baseEventsForCounts.length,
      saturday,
      sunday,
      gpx,
    };
  }, [baseEventsForCounts]);

  // Navigation handlers
  const goToPreviousMonth = useCallback(() => setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)), []);
  const goToNextMonth = useCallback(() => setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)), []);
  const goToToday = useCallback(() => setCurrentDate(new Date()), []);

  const handleRibbonJump = (m: number): void => {
    setCurrentDate(new Date(year, m, 1));
    setSearchQuery('');
  };

  const handleJumpToMonth = (isoDate: string): void => {
    const [y, m] = isoDate.split('-').map(Number);
    setCurrentDate(new Date(y, m - 1, 1));
    setSearchQuery('');
  };

  // Keyboard navigation for previous/next months when not typing in inputs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') return;

      if (e.key === 'ArrowLeft') {
        goToPreviousMonth();
      } else if (e.key === 'ArrowRight') {
        goToNextMonth();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToPreviousMonth, goToNextMonth]);

  const renderRide = (event: CalendarEvent): ReactElement => (
    <AgendaItem
      key={event.id}
      event={event}
      attendees={attendanceMap[event.id] || []}
      reviews={reviewsMap[event.id] || []}
      isNextRide={event.id === nextScheduledEventId}
      isToday={event.isoDate === todayStr}
      isPast={isEventDone(event.isoDate, event.departure)}
      onSelectEvent={setSelectedEvent}
      isAdmin={isAdmin}
      mounted={mounted}
    />
  );

  return (
    <div className="space-y-6">
      {/* ──── Season ribbon: one tick per ride, a click shows the month ──── */}
      <SeasonRibbon data={ribbon} currentMonth={isSearching ? null : month} onJump={handleRibbonJump} />

      {/* ──── Month, search, view and filters ──── */}
      <CalendarToolbar
        year={year}
        month={month}
        onPrevMonth={goToPreviousMonth}
        onToday={goToToday}
        onNextMonth={goToNextMonth}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        filterType={filterType}
        onFilterChange={setFilterType}
        filterCounts={filterCounts}
      />

      {/* ──── Active Search Mode: Global Results Across All Months ──── */}
      {isSearching ? (
        <SearchResults
          searchQuery={searchQuery}
          resultCount={searchedEvents.length}
          groups={groupedSearchedEvents}
          onClear={() => setSearchQuery('')}
          onJumpToMonth={handleJumpToMonth}
          renderRide={renderRide}
        />
      ) : (
        /* ──── Regular Month View (Grid or Agenda) ──── */
        <>
          {viewMode === 'grid' && (
            <MonthGrid
              year={year}
              month={month}
              monthEvents={monthEvents}
              todayStr={todayStr}
              attendanceMap={attendanceMap}
              onSelectEvent={setSelectedEvent}
            />
          )}

          {viewMode === 'agenda' && (
            <MonthAgenda
              year={year}
              month={month}
              monthEvents={monthEvents}
              filterType={filterType}
              onShowAll={() => setFilterType('all')}
              onToday={goToToday}
              renderRide={renderRide}
            />
          )}
        </>
      )}

      {/* ──── Slide-out Detail Drawer ──── */}
      <CalendarDrawer
        event={selectedEvent}
        open={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
        attendees={selectedEvent ? attendanceMap[selectedEvent.id] || [] : []}
        reviews={selectedEvent ? reviewsMap[selectedEvent.id] || [] : []}
        albums={selectedEvent ? albums.linked[selectedEvent.id] : undefined}
        albumCandidates={selectedEvent ? albums.candidates[selectedEvent.id] : undefined}
        route={selectedEvent?.traceId ? routes[selectedEvent.traceId] : undefined}
        onReviewsUpdated={(newReviews) => {
          if (selectedEvent) {
            handleReviewsUpdated(selectedEvent.id, newReviews);
          }
        }}
      />
    </div>
  );
}
