import React from 'react';
import AdminPageHeader from './AdminPageHeader';
import AdminOnboardingChecklist from './AdminOnboardingChecklist';
import DashboardQuickActions from './dashboard/DashboardQuickActions';
import DashboardCustomizer from './dashboard/DashboardCustomizer';
import DashboardSections from './dashboard/DashboardSections';
import { DashboardLayoutProvider } from './dashboard/DashboardLayoutContext';
import PrioritySection from './dashboard/sections/PrioritySection';
import BlockedAccessSection from './dashboard/sections/BlockedAccessSection';
import MailHealthSection from './dashboard/sections/MailHealthSection';
import PelotonSection from './dashboard/sections/PelotonSection';
import UpcomingRidesSection from './dashboard/sections/UpcomingRidesSection';
import { RecentLogsSection, RecentPostsSection } from './dashboard/sections/RecentActivitySections';
import {
  BackofficeIndexSection,
  EquipmentSection,
  GeodeticSection,
  SeasonSection,
} from './dashboard/sections/SidebarSections';
import type { AdminDashboardData } from '../lib/dashboard-data';
import type { DashboardLayout, DashboardSectionId } from '../lib/dashboard-layout';

export default function AdminDashboard({
  data,
  layout = null,
  invite,
}: {
  data: AdminDashboardData;
  /** The admin's own layout (buttons, order, hidden sections); null = this device's copy or the default. */
  layout?: DashboardLayout | null;
  /** « Le Brevet du comité », under the header. */
  invite?: React.ReactNode;
}): React.ReactElement {
  const {
    saturdayDeparture,
    sundayDeparture,
    totalMembers,
    totalBlogPosts,
    activePoll,
    nextPollHref,
    activeAttendees,
    upcomingEvents,
    hasUpcomingEvents,
    upcomingEventsCount,
    nextRide,
    pendingTrials,
    pendingTrialsCount,
    recentPosts,
    pendingOrdersCount,
    paidOrdersCount,
    unmatchedBankCount,
    openCampaign,
    traceCount,
    upcomingRides,
    openReportsCount,
    albumCount,
    photoTotal,
    currentYear,
    seasonEventsCount,
    possibleCarres,
    recentLogs,
    blockedMembers,
    mailHealth,
    actionableCount,
    todoLedger,
  } = data;

  const nextRideEditHref = nextRide ? `/admin/events/${nextRide.id}/edit` : null;
  const showPriorityCallout = todoLedger.length > 0;
  // The age of the oldest waiting item, beside the count in the sheet legend.
  const oldestTodo = todoLedger.find((row) => row.key !== 'gpx' && row.ageLabel);

  // Each block of the sheet, keyed by its id: DashboardSections lays them out in the admin's order.
  const sections: Record<DashboardSectionId, React.ReactNode> = {
    onboarding: (
      <AdminOnboardingChecklist
        hasActivePoll={Boolean(activePoll)}
        activePollTitle={activePoll?.title}
        hasUpcomingEvents={hasUpcomingEvents}
        upcomingEventsCount={upcomingEventsCount}
        hasMembers={totalMembers > 0}
        totalMembers={totalMembers}
        hasBlogPosts={totalBlogPosts > 0}
        totalBlogPosts={totalBlogPosts}
      />
    ),
    priority: showPriorityCallout ? (
      <PrioritySection
        todoLedger={todoLedger}
        pendingTrials={pendingTrials}
        pendingTrialsCount={pendingTrialsCount}
      />
    ) : null,
    'blocked-access': blockedMembers.length > 0 ? <BlockedAccessSection members={blockedMembers} /> : null,
    'mail-health': mailHealth ? <MailHealthSection health={mailHealth} /> : null,
    peloton: <PelotonSection data={data} />,
    'upcoming-rides': (
      <UpcomingRidesSection
        upcomingRides={upcomingRides}
        saturdayDeparture={saturdayDeparture}
      />
    ),
    'recent-posts': (
      <RecentPostsSection
        recentPosts={recentPosts}
        albumCount={albumCount}
        photoTotal={photoTotal}
      />
    ),
    'recent-logs': <RecentLogsSection recentLogs={recentLogs} />,
    season: (
      <SeasonSection
        currentYear={currentYear}
        possibleCarres={possibleCarres}
        seasonEventsCount={seasonEventsCount}
      />
    ),
    equipment: (
      <EquipmentSection
        openCampaign={openCampaign}
        pendingOrdersCount={pendingOrdersCount}
        paidOrdersCount={paidOrdersCount}
        unmatchedBankCount={unmatchedBankCount}
      />
    ),
    'backoffice-index': (
      <BackofficeIndexSection
        activePoll={activePoll}
        activeAttendees={activeAttendees}
        traceCount={traceCount}
        totalMembers={totalMembers}
        openReportsCount={openReportsCount}
        pendingOrdersCount={pendingOrdersCount}
      />
    ),
    geodetic: (
      <GeodeticSection
        saturdayDeparture={saturdayDeparture}
        sundayDeparture={sundayDeparture}
      />
    ),
  };

  return (
    <DashboardLayoutProvider
      initialLayout={layout}
      actionContext={{ nextPollHref, nextRideEditHref }}
    >
      <div className="space-y-5">
        <AdminPageHeader
          sheet="Quartier Général"
          title="Quartier Général"
          legend={[
            { term: 'Membres', value: totalMembers },
            { term: 'Sondage', value: activePoll ? `${activeAttendees} inscrits` : 'Aucun actif' },
            {
              term: 'À traiter',
              value: (
                <span
                  className={
                    actionableCount > 0
                      ? 'text-ambre-ink dark:text-ambre'
                      : 'text-vert-strong dark:text-vert-vif'
                  }
                >
                  {actionableCount > 0 ? `${actionableCount} en attente` : 'À jour'}
                </span>
              ),
              ...(oldestTodo ? { hint: `plus ancien ${oldestTodo.ageLabel}` } : {}),
            },
            { term: 'Parcours', value: `${traceCount} ${traceCount > 1 ? 'traces' : 'trace'}`, hint: `${upcomingEvents} sous 7 j` },
          ]}
          actionsSlot={<DashboardQuickActions />}
        />

        {invite}

        <DashboardCustomizer />

        <DashboardSections sections={sections} />
      </div>
    </DashboardLayoutProvider>
  );
}
