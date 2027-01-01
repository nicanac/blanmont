import { getBlogPosts } from '@/app/lib/firebase/blog';
import { getMembers } from '@/app/lib/firebase/members';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import {
  getActiveWeekendPoll,
  getAllWeekendPolls,
  getPollResponses,
} from '@/app/lib/firebase/polls';
import { getTrialRequests } from '@/app/lib/firebase/trial-requests';
import { getContactRequests } from '@/app/lib/firebase/contact-requests';
import { getCachedGroupSettings } from '@/app/lib/firebase/group-settings';
import { getEquipmentOrders } from '@/app/lib/firebase/equipment-orders';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { listBankTransactions } from '@/app/lib/firebase/bank-transactions';
import { getTraceCatalogue } from '@/app/lib/firebase/traces';
import { getPhotoAlbums } from '@/app/lib/firebase/galleries';
import { getActivityLogs, getActivityLogsSince } from '@/app/lib/logging/activityLogger';
import { MAIL_HEALTH_DAYS, readMailHealth, type LostMail, type MailHealth } from '@/app/lib/mail/journal';
import { BLOCKED_ACCESS_DAYS, findBlockedMembers, type BlockedMember } from '@/app/lib/auth/blocked-access';
import { listReports } from '@/app/lib/feedback/reports';
import { getAffiliationRequests } from '@/app/lib/firebase/affiliation';
import { getPossibleCarresCount, parseDateInfo } from '@/app/lib/carreVert';
import { groupFullName } from '@/app/lib/groupLabels';
import { isAbsent, ridesSaturday, ridesSunday, tallySlots } from '@/app/lib/poll-slots';
import {
  addDaysIso,
  brusselsTodayIso,
  nextPollAdminHref,
  pickNextAvailablePoll,
} from '@/app/lib/poll-selection';
import { rideTraceLinks, type RideTraceLink } from '@/app/lib/ride-traces';
import { loadRideRoute } from '@/app/lib/ride-route';
import type { RouteWithProfile } from '@/app/lib/trace-route';
import { buildTodoLedger, type TodoRow } from './todo-ledger';
import { weekendSchedule, weekendTimes } from '@/app/lib/weekendSchedule';
import { CYCLING_GROUPS } from '@/app/constants/cycling';
import type { GroupSettings } from '@/app/constants/groups';
import type {
  ActivityLog,
  BlogPost,
  CalendarEvent,
  ContactRequest,
  PollSlot,
  TrialRideRequest,
  WeekendPoll,
} from '@/app/types';
import type { EquipmentCampaign } from '@/app/types/equipment';

export function formatDashboardDate(dateString: string): string {
  const info = parseDateInfo(dateString);
  if (!info) return dateString;
  try {
    const utcDate = new Date(Date.UTC(info.year, info.month - 1, info.day));
    return utcDate.toLocaleDateString('fr-BE', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return info.displayDate;
  }
}

/** Figures shared by every block of the dashboard: members, poll, rides, candidates. */
interface DashboardCoreData {
  todayIso: string;
  saturdayDeparture: string;
  sundayDeparture: string;
  totalMembers: number;
  totalBlogPosts: number;
  activePoll: WeekendPoll | null;
  nextAvailablePoll: WeekendPoll | null;
  nextPollHref: string;
  activeAttendees: number;
  upcomingEvents: number;
  hasUpcomingEvents: boolean;
  upcomingEventsCount: number;
  nextRide: CalendarEvent | null;
  nextRideTraces: RideTraceLink[];
  groupSettings: GroupSettings;
  groupCounts: Record<string, number>;
  otherGroupCount: number;
  dayCounts: { samedi: number; dimanche: number };
  /** Riders per poll slot of the active poll (a rider may choose several), or null without one. */
  slotCounts: Record<PollSlot, number> | null;
  pendingTrials: TrialRideRequest[];
  pendingTrialsCount: number;
  unreadContacts?: ContactRequest[];
  unreadContactsCount?: number;
  recentPosts: BlogPost[];
  briefingGroups: { name: string; count: number }[];
}

export interface UpcomingRideSummary {
  event: CalendarEvent;
  traceCount: number;
}

/** The e-mails that did not leave, each with the member it was for when it is a password link. */
export interface DashboardMailHealth extends Omit<MailHealth, 'lost'> {
  lost: (LostMail & { member?: { id: string; name: string } })[];
}

export interface AdminDashboardData extends DashboardCoreData {
  pendingOrdersCount: number;
  paidOrdersCount: number;
  unmatchedBankCount: number;
  openCampaign: EquipmentCampaign | null;
  traceCount: number;
  upcomingRides: UpcomingRideSummary[];
  openReportsCount: number;
  albumCount: number;
  photoTotal: number;
  currentYear: number;
  seasonEventsCount: number;
  possibleCarres: number;
  recentLogs: ActivityLog[];
  /** Members who asked for access or tried to sign in over the last weeks, and never got in. */
  blockedMembers: BlockedMember[];
  /** Null when every e-mail left and the day's limit is far: nothing to say. */
  mailHealth: DashboardMailHealth | null;
  actionableCount: number;
  /** "À traiter": count, age of the oldest item and link per kind, the oldest first. */
  todoLedger: TodoRow[];
  /** The next ride's route and elevation line, when its first trace can be drawn. */
  nextRideRoute: RouteWithProfile | null;
}

async function loadDashboardCoreData(): Promise<DashboardCoreData> {
  const todayIso = brusselsTodayIso();
  const nextWeekIso = addDaysIso(todayIso, 7);
  const { saturdayDeparture, sundayDeparture } = weekendTimes(weekendSchedule(new Date()));

  const [blogPosts, members, events, activePoll, allPolls, trialRequests, contactRequests, groupSettings] =
    await Promise.all([
      getBlogPosts(),
      getMembers(),
      getCalendarEvents(),
      getActiveWeekendPoll(),
      getAllWeekendPolls(),
      getTrialRequests(),
      getContactRequests().catch(() => [] as ContactRequest[]),
      getCachedGroupSettings(),
    ]);

  const nextAvailablePoll = activePoll ?? pickNextAvailablePoll(allPolls, todayIso);
  const nextPollHref = nextPollAdminHref(nextAvailablePoll);

  const pollResponses = activePoll ? await getPollResponses(activePoll.id) : [];
  const attendingResponses = pollResponses.filter((r) => !isAbsent(r));
  const activeAttendees = attendingResponses.length;

  const pendingTrials = trialRequests.filter((t) => t.status === 'pending');
  const pendingTrialsCount = pendingTrials.length;
  const unreadContacts = contactRequests.filter((c) => c.status === 'new');
  const unreadContactsCount = unreadContacts.length;

  const totalMembers = members.length;
  const totalBlogPosts = blogPosts.length;

  const sortedUpcomingEvents = [...events]
    .filter((e) => e.isoDate >= todayIso)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  const upcomingEvents = sortedUpcomingEvents.filter((e) => e.isoDate <= nextWeekIso).length;
  const nextRide = sortedUpcomingEvents[0] || null;
  const nextRideTraces = rideTraceLinks(nextRide);

  const groupCounts: Record<string, number> = {
    'Groupe A': 0,
    'Groupe B': 0,
    'Groupe BC': 0,
    'Groupe C': 0,
    'Groupe VTT': 0,
    'Groupe Gravel': 0,
  };
  let otherGroupCount = 0;

  attendingResponses.forEach((r) => {
    if (r.groupChoice && groupCounts[r.groupChoice] !== undefined) {
      groupCounts[r.groupChoice] += 1;
    } else {
      otherGroupCount += 1;
    }
  });

  const dayCounts = {
    samedi: attendingResponses.filter(ridesSaturday).length,
    dimanche: attendingResponses.filter(ridesSunday).length,
  };

  const slotCounts = activePoll ? tallySlots(pollResponses).bySlot : null;

  const recentPosts = blogPosts.slice(0, 5);
  const briefingGroups = [
    ...CYCLING_GROUPS.map((code) => ({
      name: groupFullName(code, groupSettings),
      count: groupCounts[`Groupe ${code}`],
    })),
    ...(otherGroupCount > 0 ? [{ name: 'Autre', count: otherGroupCount }] : []),
  ];

  return {
    todayIso,
    saturdayDeparture,
    sundayDeparture,
    totalMembers,
    totalBlogPosts,
    activePoll,
    nextAvailablePoll,
    nextPollHref,
    activeAttendees,
    upcomingEvents,
    hasUpcomingEvents: sortedUpcomingEvents.length > 0,
    upcomingEventsCount: sortedUpcomingEvents.length,
    nextRide,
    nextRideTraces,
    groupSettings,
    groupCounts,
    otherGroupCount,
    dayCounts,
    slotCounts,
    pendingTrials,
    pendingTrialsCount,
    unreadContacts,
    unreadContactsCount,
    recentPosts,
    briefingGroups,
  };
}

/** The two blocks read from the activity journal: members who cannot get in, e-mails that did not leave. */
async function loadJournalBlocks(): Promise<{ blockedMembers: BlockedMember[]; mailHealth: DashboardMailHealth | null }> {
  const now = Date.now();
  const [logs, members] = await Promise.all([
    getActivityLogsSince(now - Math.max(BLOCKED_ACCESS_DAYS, MAIL_HEALTH_DAYS) * 86_400_000),
    getMembers(),
  ]);
  const health = readMailHealth(logs.filter((log) => log.timestampMs >= now - MAIL_HEALTH_DAYS * 86_400_000), now);
  const quiet = health.lost.length === 0 && health.rescued === 0 && !health.nearLimit;
  const byEmail = new Map(members.map((m) => [m.email?.trim().toLowerCase() ?? '', m]));
  return {
    blockedMembers: findBlockedMembers(logs, members),
    mailHealth: quiet
      ? null
      : {
          ...health,
          lost: health.lost.map((mail) => {
            const member = mail.kind === 'password' && mail.ref.trim() ? byEmail.get(mail.ref.trim().toLowerCase()) : undefined;
            return { ...mail, ...(member ? { member: { id: member.id, name: member.name } } : {}) };
          }),
        },
  };
}

export async function loadAdminDashboardData(): Promise<AdminDashboardData> {
  const [
    { data: core, route: nextRideRoute },
    events,
    orders,
    openCampaign,
    unmatchedBank,
    catalogue,
    albums,
    recentLogs,
    reports,
    affiliationRequests,
    { blockedMembers, mailHealth },
  ] = await Promise.all([
    // The route plate needs the next ride, so it is resolved right behind the core data.
    loadDashboardCoreData().then(async (data) => ({ data, route: await loadRideRoute(data.nextRide) })),
    getCalendarEvents().catch(() => [] as CalendarEvent[]),
    getEquipmentOrders().catch(() => []),
    getOpenCampaign().catch(() => null),
    listBankTransactions('unmatched').catch(() => []),
    getTraceCatalogue().catch(() => ({ traces: [] })),
    getPhotoAlbums().catch(() => []),
    getActivityLogs({ limit: 5 }).catch(() => []),
    listReports().catch(() => []),
    getAffiliationRequests().catch(() => []),
    loadJournalBlocks().catch((error: unknown) => {
      console.error('[dashboard] blocked members and mail health unavailable:', error);
      return { blockedMembers: [] as BlockedMember[], mailHealth: null };
    }),
  ]);

  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;

  const paidOrdersCount = orders.filter(
    (o) => o.status === 'paid' || o.status === 'confirmed'
  ).length;
  const unmatchedBankCount = unmatchedBank.length;

  const sortedUpcoming = [...events]
    .filter((e) => e.isoDate >= core.todayIso)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  const upcomingRides: UpcomingRideSummary[] = sortedUpcoming.slice(0, 4).map((event) => ({
    event,
    traceCount: rideTraceLinks(event).length,
  }));

  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const albumCount = albums.length;
  const photoTotal = albums.reduce((sum, album) => sum + (album.photoCount || 0), 0);

  const currentYear = Number(core.todayIso.slice(0, 4)) || new Date().getFullYear();
  const seasonEventsCount = events.filter((e) =>
    e.isoDate?.startsWith(String(currentYear))
  ).length;
  const possibleCarres = getPossibleCarresCount(events, currentYear, { maxIsoDate: core.todayIso });

  // New bulletins wait for the treasurer's total, paid ones for their members to be created.
  const pendingAffiliations = affiliationRequests.filter((r) => r.status === 'new' || r.status === 'paid');

  const actionableCount =
    core.pendingTrialsCount +
    pendingAffiliations.length +
    (core.unreadContactsCount ?? 0) +
    pendingOrdersCount +
    unmatchedBankCount +
    openReportsCount;

  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const todoLedger = buildTodoLedger(
    {
      trials: { dates: core.pendingTrials.map((t) => t.createdAt) },
      affiliations: { dates: pendingAffiliations.map((r) => (r.status === 'paid' ? r.paidAt : null) ?? r.createdAt) },
      contacts: { dates: (core.unreadContacts ?? []).map((c) => c.createdAt) },
      orders: { dates: pendingOrders.map((o) => o.createdAt) },
      bank: { dates: unmatchedBank.map((b) => b.valueDate || b.importedAt) },
      reports: { dates: reports.filter((r) => r.status === 'open').map((r) => r.createdAt) },
      rideWithoutGpx:
        core.nextRide && core.nextRideTraces.length === 0
          ? { isoDate: core.nextRide.isoDate, location: core.nextRide.location }
          : null,
      todayIso: core.todayIso,
    },
    new Date()
  );

  return {
    ...core,
    pendingOrdersCount,
    paidOrdersCount,
    unmatchedBankCount,
    openCampaign,
    traceCount: catalogue.traces.length,
    upcomingRides,
    openReportsCount,
    albumCount,
    photoTotal,
    currentYear,
    seasonEventsCount,
    possibleCarres,
    recentLogs: recentLogs.slice(0, 5),
    blockedMembers,
    mailHealth,
    actionableCount,
    todoLedger,
    nextRideRoute,
  };
}
