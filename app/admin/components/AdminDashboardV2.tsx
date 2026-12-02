import React from 'react';
import Link from 'next/link';
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  CalendarDaysIcon,
  CameraIcon,
  ChartBarIcon,
  ChatBubbleBottomCenterTextIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  ClockIcon,
  Cog6ToothIcon,
  MapIcon,
  MapPinIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  TagIcon,
  UserCircleIcon,
  UserPlusIcon,
  UsersIcon,
  WindowIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon, TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import { GeodeticMark } from '@/app/components/carte/GeodeticMark';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import GroupName from '@/app/components/shared/GroupName';
import { PACE_GROUPS, type PaceGroupCode } from '@/app/constants/cycling';
import { cn } from '@/app/utils/cn';
import AdminOnboardingChecklist from './AdminOnboardingChecklist';
import PelotonBriefingAction from './PelotonBriefingAction';
import DashboardTutorialButton from './DashboardTutorialButton';
import {
  formatDashboardDate,
  type AdminDashboardV2Data,
} from '../lib/dashboard-data';

const GROUP_CODES: readonly PaceGroupCode[] = ['A', 'B', 'BC', 'C', 'VTT'];

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-BE', {
      timeZone: 'Europe/Brussels',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function AdminDashboardV2({
  data,
}: {
  data: AdminDashboardV2Data;
}): React.ReactElement {
  const {
    saturdayDeparture,
    sundayDeparture,
    totalMembers,
    totalBlogPosts,
    activePoll,
    nextAvailablePoll,
    nextPollHref,
    activeAttendees,
    upcomingEvents,
    hasUpcomingEvents,
    upcomingEventsCount,
    nextRide,
    nextRideTraces,
    groupCounts,
    dayCounts,
    pendingTrials,
    pendingTrialsCount,
    unreadContactsCount = 0,
    recentPosts,
    briefingGroups,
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
    actionableCount,
  } = data;

  const paceOf = (code: PaceGroupCode): string =>
    PACE_GROUPS.find((g) => g.id === code)?.speed ?? '';

  const maxGroupCount = Math.max(
    ...GROUP_CODES.map((code) => groupCounts[`Groupe ${code}`] || 0),
    1
  );

  const missingNextRideGpx = Boolean(nextRide && nextRideTraces.length === 0);
  const showPriorityCallout =
    pendingTrialsCount > 0 ||
    unreadContactsCount > 0 ||
    pendingOrdersCount > 0 ||
    unmatchedBankCount > 0 ||
    openReportsCount > 0 ||
    missingNextRideGpx;

  const pollStatusBadge = activePoll ? (
    <Badge variant="success" size="sm">
      Sondage ouvert
    </Badge>
  ) : nextAvailablePoll ? (
    <Badge variant="warning" size="sm">
      Brouillon
    </Badge>
  ) : (
    <Badge variant="paper" size="sm">
      Aucun sondage
    </Badge>
  );

  return (
    <div className="space-y-5">
      {/* Compact Carte IGN Command Bar */}
      <header className="border-t-2 border-ink dark:border-snow-2 border-x border-b border-x-line border-b-line dark:border-x-night-line dark:border-b-night-line bg-white dark:bg-night-2 px-4 py-3 sm:px-5 sm:py-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <GeodeticMark className="h-4 w-4 text-brand shrink-0" />
            <h1 className="font-wide text-lg sm:text-xl font-extrabold uppercase tracking-tight text-ink dark:text-snow">
              Quartier Général
            </h1>
            <Badge variant="paper" size="sm">
              V2 · Carte IGN
            </Badge>
            <Link
              href="/admin/settings#settings-dashboard-section"
              className="font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
            >
              Changer de version
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DashboardTutorialButton />
            <Link
              href={nextPollHref}
              className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
            >
              <ChatBubbleLeftRightIcon className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Prochain sondage</span>
            </Link>
            <Link
              href="/admin/events/new"
              className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
            >
              <CalendarDaysIcon className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Nouvelle sortie</span>
            </Link>
            <Link
              href="/admin/add-trace"
              className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
            >
              <MapIcon className="h-4 w-4 text-hydro" aria-hidden="true" />
              <span>Ajouter une trace</span>
            </Link>
            <Link
              href="/admin/blog/new"
              className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>Nouvel article</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-line dark:border-night-line pt-2.5 text-xs">
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <div className="flex items-baseline gap-1.5">
              <dt className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Membres
              </dt>
              <dd className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">
                {totalMembers}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Sondage
              </dt>
              <dd className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">
                {activePoll ? `${activeAttendees} inscrits` : 'Aucun actif'}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                À traiter
              </dt>
              <dd
                className={cn(
                  'font-semiwide font-bold tabular-nums',
                  actionableCount > 0
                    ? 'text-ambre-ink dark:text-ambre'
                    : 'text-vert-strong dark:text-vert-vif'
                )}
              >
                {actionableCount > 0 ? `${actionableCount} en attente` : 'À jour'}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Parcours
              </dt>
              <dd className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">
                {traceCount} traces
                <span className="font-normal text-ink-3 dark:text-snow-3">
                  {' '}
                  · {upcomingEvents} sous 7 j
                </span>
              </dd>
            </div>
          </dl>

          <span className="hidden xl:inline font-narrow text-xs uppercase tracking-wider text-ink-3 dark:text-snow-3 tabular-nums">
            Feuille · Quartier Général · 50°37′23″ N · 4°38′32″ E
          </span>
        </div>
      </header>

      {/* Admin Onboarding Checklist (Preserved & Collapsible) */}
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

      {/* Priority Attention Callout */}
      {showPriorityCallout && (
        <section
          aria-labelledby="priority-attention-heading"
          className="corner-ticks rounded-md border border-ambre/40 dark:border-ambre/30 bg-paper dark:bg-night-2 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line dark:border-night-line pb-3">
            <div className="flex items-center gap-2.5">
              <UserPlusIcon
                className="h-5 w-5 text-ambre-ink dark:text-ambre shrink-0"
                aria-hidden="true"
              />
              <h2
                id="priority-attention-heading"
                className="font-semiwide text-base font-bold uppercase tracking-tight text-ink dark:text-snow"
              >
                Points d&apos;attention prioritaires
              </h2>
            </div>
            <Badge variant="warning" size="sm">
              Actions requises
            </Badge>
          </div>

          <ul className="divide-y divide-line dark:divide-night-line text-xs">
            {pendingTrialsCount > 0 && (
              <li className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-ink dark:text-snow">
                  <strong className="tabular-nums font-bold">{pendingTrialsCount}</strong>{' '}
                  {pendingTrialsCount > 1
                    ? 'candidatures de sortie d’essai en attente de parrainage'
                    : 'candidature de sortie d’essai en attente de parrainage'}
                </div>
                <Link
                  href="/admin/prospects"
                  className="inline-flex items-center gap-1 font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Gérer les candidatures</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            )}

            {unreadContactsCount > 0 && (
              <li className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-ink dark:text-snow">
                  <strong className="tabular-nums font-bold">{unreadContactsCount}</strong>{' '}
                  {unreadContactsCount > 1
                    ? 'nouveaux messages de contact à traiter'
                    : 'nouveau message de contact à traiter'}
                </div>
                <Link
                  href="/admin/contacts"
                  className="inline-flex items-center gap-1 font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Ouvrir les messages</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            )}

            {pendingOrdersCount > 0 && (
              <li className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-ink dark:text-snow">
                  <strong className="tabular-nums font-bold">{pendingOrdersCount}</strong>{' '}
                  {pendingOrdersCount > 1
                    ? 'commandes d’équipement en attente de paiement'
                    : 'commande d’équipement en attente de paiement'}
                </div>
                <Link
                  href="/admin/commandes"
                  className="inline-flex items-center gap-1 font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Voir les commandes</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            )}

            {unmatchedBankCount > 0 && (
              <li className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-ink dark:text-snow">
                  <strong className="tabular-nums font-bold">{unmatchedBankCount}</strong>{' '}
                  {unmatchedBankCount > 1
                    ? 'virements CODA non rapprochés'
                    : 'virement CODA non rapproché'}
                </div>
                <Link
                  href="/admin/commandes/banque"
                  className="inline-flex items-center gap-1 font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Rapprocher en banque</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            )}

            {openReportsCount > 0 && (
              <li className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-ink dark:text-snow">
                  <strong className="tabular-nums font-bold">{openReportsCount}</strong>{' '}
                  {openReportsCount > 1
                    ? 'retours visuels ouverts à traiter'
                    : 'retour visuel ouvert à traiter'}
                </div>
                <Link
                  href="/admin/retours"
                  className="inline-flex items-center gap-1 font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Ouvrir les retours</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            )}

            {missingNextRideGpx && nextRide && (
              <li className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-ink dark:text-snow">
                  La prochaine sortie ({nextRide.location || 'Blanmont'} ·{' '}
                  {formatDashboardDate(nextRide.isoDate)}) n&apos;a pas encore de trace GPX liée.
                </div>
                <Link
                  href="/admin/traces"
                  className="inline-flex items-center gap-1 font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Lier une trace</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            )}
          </ul>

          {pendingTrialsCount > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line dark:border-night-line">
              {pendingTrials.slice(0, 2).map((trial) => (
                <div
                  key={trial.id}
                  className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink dark:text-snow">{trial.name}</span>
                    <Badge variant="paper" size="sm">
                      <GroupName code={trial.preferredGroup || 'B'} variant="full" />
                    </Badge>
                  </div>
                  <p className="text-ink-3 dark:text-snow-3">
                    {trial.experienceLevel || 'Intermédiaire'} · Vélo {trial.bikeType || 'Route'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 font-narrow tabular-nums text-ink-3 dark:text-snow-3">
                    <a
                      href={`mailto:${trial.email}`}
                      className="text-brand-strong hover:underline dark:text-brand-soft"
                    >
                      {trial.email}
                    </a>
                    {trial.phone && <span>· {trial.phone}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Asymmetric 12-column Topographic Sheet Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Operational Column (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Band A — Peloton du week-end */}
          <section
            aria-labelledby="peloton-v2-heading"
            className="border-t-2 border-ink dark:border-snow-2 border-x border-b border-x-line border-b-line dark:border-x-night-line dark:border-b-night-line bg-white dark:bg-night-2 p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line dark:border-night-line pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2
                  id="peloton-v2-heading"
                  className="font-wide text-lg sm:text-xl font-extrabold uppercase tracking-tight text-ink dark:text-snow"
                >
                  {activePoll
                    ? activePoll.title
                    : nextRide
                      ? nextRide.location
                      : 'Peloton du week-end'}
                </h2>
                {pollStatusBadge}
              </div>

              <PelotonBriefingAction
                pollTitle={activePoll?.title}
                dateStr={
                  nextRide
                    ? formatDashboardDate(nextRide.isoDate)
                    : activePoll?.weekendIsoDate
                      ? formatDashboardDate(activePoll.weekendIsoDate)
                      : undefined
                }
                attendeesCount={activeAttendees}
                groups={briefingGroups}
                departureLocation={nextRide?.location}
                departureTime={nextRide?.departure}
                distance={nextRide?.distances}
                traces={nextRideTraces}
              />
            </div>

            {/* Ride Logistics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3.5 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPinIcon className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                    Lieu de départ
                  </span>
                  <span className="block font-semibold text-ink dark:text-snow truncate">
                    {nextRide?.location || 'Place de la Féchère, Blanmont'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 min-w-0">
                <ClockIcon className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                    Rendez-vous
                  </span>
                  <span className="block font-semibold text-ink dark:text-snow tabular-nums">
                    {nextRide?.departure || saturdayDeparture}
                    {nextRide?.isoDate && ` · ${formatDashboardDate(nextRide.isoDate)}`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 min-w-0">
                <ArrowDownTrayIcon className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                    Parcours &amp; GPX
                  </span>
                  {nextRideTraces.length > 0 ? (
                    <span className="flex flex-wrap gap-x-3">
                      {nextRideTraces.map((trace) => (
                        <a
                          key={trace.index}
                          href={trace.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-brand-strong hover:underline dark:text-brand-soft truncate"
                        >
                          <span>{trace.title || nextRide?.distances || 'Télécharger la trace'}</span>
                          <span aria-hidden="true">↗</span>
                        </a>
                      ))}
                    </span>
                  ) : (
                    <span className="text-ink-3 dark:text-snow-3 italic">
                      {nextRide?.distances ? `${nextRide.distances} (GPX à venir)` : 'À définir'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Group Breakdown Ledger Rows */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Composition des groupes ({activeAttendees} cycliste
                  {activeAttendees > 1 ? 's' : ''})
                </h3>
                {activePoll && (
                  <div className="flex items-center gap-3 font-narrow text-xs text-ink-3 dark:text-snow-3">
                    <span>
                      Samedi :{' '}
                      <strong className="tabular-nums text-ink dark:text-snow">
                        {dayCounts.samedi}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Dimanche :{' '}
                      <strong className="tabular-nums text-ink dark:text-snow">
                        {dayCounts.dimanche}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <ul className="divide-y divide-line dark:divide-night-line border-t border-b border-line dark:border-night-line">
                {GROUP_CODES.map((code) => {
                  const count = groupCounts[`Groupe ${code}`] || 0;
                  const pct = maxGroupCount > 0 ? Math.round((count / maxGroupCount) * 100) : 0;
                  return (
                    <li
                      key={code}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_9rem_5.5rem_1fr_3rem] items-center gap-3 py-2.5"
                    >
                      <RoadSwatch group={code} />
                      <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow truncate">
                        <GroupName code={code} variant="full" />
                      </span>
                      <span className="hidden sm:inline font-narrow text-xs text-ink-3 dark:text-snow-3 tabular-nums">
                        {paceOf(code)}
                      </span>
                      <span
                        className="hidden sm:block relative h-2.5 border border-ink/70 bg-paper dark:border-snow-3 dark:bg-night"
                        aria-hidden="true"
                      >
                        <span
                          className={cn(
                            'absolute inset-y-0 left-0 w-(--w)',
                            code === 'A' ? 'bg-brand' : 'bg-ink dark:bg-snow-2'
                          )}
                          style={{ '--w': `${pct}%` } as React.CSSProperties}
                        />
                      </span>
                      <span className="text-right font-narrow text-base font-extrabold tabular-nums text-ink dark:text-snow">
                        {count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Footer Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 font-narrow text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href={nextPollHref}
                  className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Prochain sondage</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/admin/groupes"
                  className="font-semibold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
                >
                  Groupes &amp; pelotons
                </Link>
                <Link
                  href="/admin/events"
                  className="font-semibold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
                >
                  Calendrier
                </Link>
              </div>

              <Link
                href="/admin/pointage-express"
                className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-ink hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft transition-colors"
              >
                <ClipboardDocumentCheckIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Pointage Express</span>
              </Link>
            </div>
          </section>

          {/* Band B — Feuille de route : Prochaines sorties & couverture GPX */}
          <section
            aria-labelledby="upcoming-rides-v2-heading"
            className="border-t-2 border-ink dark:border-snow-2 border-x border-b border-x-line border-b-line dark:border-x-night-line dark:border-b-night-line bg-white dark:bg-night-2 p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line dark:border-night-line pb-3">
              <div>
                <h2
                  id="upcoming-rides-v2-heading"
                  className="font-wide text-base font-extrabold uppercase tracking-tight text-ink dark:text-snow"
                >
                  Feuille de route : Prochaines sorties
                </h2>
                <p className="text-xs text-ink-3 dark:text-snow-3 mt-0.5">
                  Rendez-vous programmés et couverture des traces GPX
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 font-narrow text-xs font-bold uppercase tracking-wider">
                <Link
                  href="/admin/events"
                  className="text-brand-strong hover:underline dark:text-brand-soft"
                >
                  Calendrier
                </Link>
                <Link
                  href="/admin/events/import"
                  className="text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
                >
                  Importer PDF
                </Link>
                <Link
                  href="/admin/traces"
                  className="text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
                >
                  Traces &amp; GPX
                </Link>
              </div>
            </div>

            {upcomingRides.length === 0 ? (
              <p className="text-xs text-ink-3 dark:text-snow-3 py-4">
                Aucune sortie programmée à venir.{' '}
                <Link
                  href="/admin/events/new"
                  className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                >
                  Planifier une sortie
                </Link>
                .
              </p>
            ) : (
              <ol className="divide-y divide-line dark:divide-night-line">
                {upcomingRides.map(({ event, traceCount: rideTracesCount }) => (
                  <li
                    key={event.id}
                    className="grid grid-cols-1 sm:grid-cols-[8rem_minmax(0,1fr)_auto_auto] items-center gap-2 sm:gap-4 py-3 text-xs"
                  >
                    <span className="font-narrow font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2 tabular-nums">
                      {formatDashboardDate(event.isoDate)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-ink dark:text-snow truncate">
                        {event.location || 'Place de la Féchère, Blanmont'}
                      </p>
                      <p className="text-ink-3 dark:text-snow-3 truncate">
                        Départ {event.departure || saturdayDeparture}
                        {event.distances ? ` · ${event.distances}` : ''}
                      </p>
                    </div>
                    <div>
                      {rideTracesCount > 0 ? (
                        <Badge variant="success" size="sm">
                          {rideTracesCount} trace{rideTracesCount > 1 ? 's' : ''}
                        </Badge>
                      ) : (
                        <Link href="/admin/traces">
                          <Badge variant="warning" size="sm">
                            À lier
                          </Badge>
                        </Link>
                      )}
                    </div>
                    <Link
                      href={`/admin/events/${event.id}/edit`}
                      className="font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft sm:text-right"
                    >
                      Modifier
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Band C — Publications & Journal d'activité */}
          <div className="space-y-6">
            {/* Derniers articles & médias */}
            <section
              aria-labelledby="recent-posts-v2-heading"
              className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 overflow-hidden"
            >
              <div className="border-b border-line dark:border-night-line px-5 py-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="recent-posts-v2-heading"
                    className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow"
                  >
                    Derniers articles &amp; médias
                  </h2>
                  <p className="text-xs text-ink-3 dark:text-snow-3 mt-0.5">
                    Carnet de route, galeries photos et bannière d&apos;accueil
                  </p>
                </div>
                <Link
                  href="/admin/blog"
                  className="inline-flex items-center gap-1 font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Voir tout le blog</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="overflow-x-auto table-stack">
                <table className="min-w-full divide-y divide-line dark:divide-night-line">
                  <caption className="sr-only">
                    Derniers articles publiés ou en brouillon
                  </caption>
                  <thead className="bg-paper-2 dark:bg-night">
                    <tr>
                      <th
                        scope="col"
                        className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                      >
                        Titre
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                      >
                        Auteur
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                      >
                        Date
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                      >
                        Statut
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-2.5 text-right font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                      >
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line dark:divide-night-line bg-paper dark:bg-night-2 text-xs">
                    {recentPosts.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-5 py-8 text-center text-ink-3 dark:text-snow-3"
                        >
                          Aucun article publié pour le moment.{' '}
                          <Link
                            href="/admin/blog/new"
                            className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                          >
                            Créer un premier article
                          </Link>
                        </td>
                      </tr>
                    ) : (
                      recentPosts.map((post) => (
                        <tr
                          key={post.id}
                          className="hover:bg-paper-2 dark:hover:bg-night-3 transition-colors"
                        >
                          <td className="px-5 py-3.5">
                            <div>
                              <p className="font-bold text-ink dark:text-snow truncate max-w-sm">
                                {post.title}
                              </p>
                              <p className="font-narrow text-xs uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                {post.category || 'Actualité'}
                              </p>
                            </div>
                          </td>
                          <td
                            data-label="Auteur"
                            className="whitespace-nowrap px-5 py-3.5 font-medium text-ink-2 dark:text-snow-2"
                          >
                            {post.author}
                          </td>
                          <td
                            data-label="Date"
                            className="whitespace-nowrap px-5 py-3.5 text-ink-3 dark:text-snow-3 tabular-nums"
                          >
                            {formatDashboardDate(post.publishedAt)}
                          </td>
                          <td data-label="Statut" className="whitespace-nowrap px-5 py-3.5">
                            <Badge variant={post.isPublished ? 'success' : 'warning'} size="sm">
                              {post.isPublished ? 'En ligne' : 'Brouillon'}
                            </Badge>
                          </td>
                          <td
                            data-label="Action"
                            className="whitespace-nowrap px-5 py-3.5 text-right font-narrow"
                          >
                            <Link
                              href={`/admin/blog/${post.id}/edit`}
                              className="font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                            >
                              Modifier
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-line dark:border-night-line bg-paper-2 dark:bg-night px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <Link
                  href="/admin/galerie"
                  className="inline-flex items-center gap-2 font-semibold text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                >
                  <CameraIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                  <span>
                    Galeries photos ({albumCount} albums · {photoTotal} photos)
                  </span>
                </Link>
                <Link
                  href="/admin/hero"
                  className="inline-flex items-center gap-1.5 font-narrow font-bold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
                >
                  <WindowIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Bannière accueil</span>
                </Link>
              </div>
            </section>

            {/* Journal d'activité récent */}
            <section
              aria-labelledby="recent-logs-v2-heading"
              className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line dark:border-night-line pb-3">
                <div className="flex items-center gap-2">
                  <ClipboardDocumentListIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                  <h2
                    id="recent-logs-v2-heading"
                    className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow"
                  >
                    Journal d&apos;activité récent
                  </h2>
                </div>
                <Link
                  href="/admin/logs"
                  className="inline-flex items-center gap-1 font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>Journal complet</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {recentLogs.length === 0 ? (
                <p className="text-xs text-ink-3 dark:text-snow-3 py-2">
                  Aucune entrée récente ce mois-ci dans le journal d&apos;audit.
                </p>
              ) : (
                <ul className="divide-y divide-line dark:divide-night-line text-xs">
                  {recentLogs.map((log) => (
                    <li
                      key={log.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink dark:text-snow truncate">{log.title}</p>
                        <p className="text-ink-3 dark:text-snow-3 tabular-nums">
                          {formatShortTime(log.timestamp)} ·{' '}
                          {log.user?.userName || 'Système'}
                        </p>
                      </div>
                      <Badge
                        variant={
                          log.severity === 'security' || log.severity === 'error'
                            ? 'danger'
                            : log.severity === 'warn'
                              ? 'warning'
                              : 'paper'
                        }
                        size="sm"
                      >
                        {log.category}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        {/* Side Column (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Bloc 1 — Équipements, Campagnes & Banque CODA */}
          <section
            aria-labelledby="equipment-v2-heading"
            className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line dark:border-night-line pb-3">
              <div className="flex items-center gap-2">
                <JerseyIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                <h2
                  id="equipment-v2-heading"
                  className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow"
                >
                  Équipements &amp; Banque
                </h2>
              </div>
              <Badge variant={openCampaign ? 'success' : 'paper'} size="sm">
                {openCampaign ? 'Campagne ouverte' : 'Stock club'}
              </Badge>
            </div>

            <div className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3 text-xs space-y-1">
              <span className="block font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Commande groupée Gobik
              </span>
              {openCampaign ? (
                <p className="font-semibold text-ink dark:text-snow">
                  {openCampaign.title} · clôture le {formatDashboardDate(openCampaign.closesAt)}
                </p>
              ) : (
                <p className="text-ink-3 dark:text-snow-3">Aucune campagne ouverte actuellement.</p>
              )}
            </div>

            <dl className="divide-y divide-line dark:divide-night-line text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-ink-2 dark:text-snow-2">Commandes en attente</dt>
                <dd className="font-narrow text-sm font-extrabold tabular-nums text-ink dark:text-snow">
                  {pendingOrdersCount}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-ink-2 dark:text-snow-2">Payées à remettre</dt>
                <dd className="font-narrow text-sm font-extrabold tabular-nums text-vert-strong dark:text-vert-vif">
                  {paidOrdersCount}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-ink-2 dark:text-snow-2">Virements CODA à rapprocher</dt>
                <dd
                  className={cn(
                    'font-narrow text-sm font-extrabold tabular-nums',
                    unmatchedBankCount > 0
                      ? 'text-ambre-ink dark:text-ambre'
                      : 'text-ink dark:text-snow'
                  )}
                >
                  {unmatchedBankCount}
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-2 gap-2 pt-1 font-narrow text-xs font-bold uppercase tracking-wider">
              <Link
                href="/admin/commandes"
                className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2 text-center text-ink dark:text-snow hover:border-brand/40 transition-colors"
              >
                Commandes
              </Link>
              <Link
                href="/admin/commandes/campagnes"
                className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2 text-center text-ink dark:text-snow hover:border-brand/40 transition-colors"
              >
                Campagnes
              </Link>
              <Link
                href="/admin/commandes/banque"
                className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2 text-center text-ink dark:text-snow hover:border-brand/40 transition-colors"
              >
                Banque CODA
              </Link>
              <Link
                href="/admin/equipements"
                className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2 text-center text-ink dark:text-snow hover:border-brand/40 transition-colors"
              >
                Catalogue
              </Link>
            </div>
          </section>

          {/* Bloc 2 — Saison, Carré Vert & Statistiques */}
          <section
            aria-labelledby="season-v2-heading"
            className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line dark:border-night-line pb-3">
              <div className="flex items-center gap-2">
                <TrophySquareIcon className="h-4 w-4 text-vert" aria-hidden="true" />
                <h2
                  id="season-v2-heading"
                  className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow"
                >
                  Saison {currentYear} &amp; Carré Vert
                </h2>
              </div>
              <Badge variant="success" size="sm">
                <span className="tabular-nums">{possibleCarres} validées</span>
              </Badge>
            </div>

            <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              <strong className="tabular-nums font-bold text-ink dark:text-snow">
                {possibleCarres}
              </strong>{' '}
              sorties comptabilisées pour le challenge annuel sur{' '}
              <strong className="tabular-nums font-bold text-ink dark:text-snow">
                {seasonEventsCount}
              </strong>{' '}
              programmées cette saison.
            </p>

            <div className="space-y-2 text-xs">
              <Link
                href="/admin/pointage-express"
                className="flex items-center justify-between rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2.5 font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow hover:border-brand/40 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <ClipboardDocumentCheckIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                  <span>Pointage Express</span>
                </span>
                <ArrowRightIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
              </Link>
              <Link
                href="/admin/carre-vert"
                className="flex items-center justify-between rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2.5 font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow hover:border-brand/40 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <TrophySquareIcon className="h-4 w-4 text-vert" aria-hidden="true" />
                  <span>Pointage Carré Vert</span>
                </span>
                <ArrowRightIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
              </Link>
              <Link
                href="/admin/statistics"
                className="flex items-center justify-between rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2.5 font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow hover:border-brand/40 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <ChartBarIcon className="h-4 w-4 text-hydro" aria-hidden="true" />
                  <span>Statistiques &amp; rapports</span>
                </span>
                <ArrowRightIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
              </Link>
            </div>
          </section>

          {/* Bloc 3 — Index du Back-Office */}
          <section
            aria-labelledby="backoffice-index-heading"
            className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 space-y-4"
          >
            <h2
              id="backoffice-index-heading"
              className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow border-b border-line dark:border-night-line pb-3"
            >
              Index du Back-Office
            </h2>

            <div className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <h3 className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                  Rituels &amp; Sorties
                </h3>
                <ul className="divide-y divide-line/70 dark:divide-night-line">
                  <li>
                    <Link
                      href="/admin/sondages"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ChatBubbleLeftRightIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Sondages week-end</span>
                      </span>
                      <span className="tabular-nums text-ink-3 dark:text-snow-3">
                        {activePoll ? `${activeAttendees} inscrits` : 'Historique'}
                      </span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/traces"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <MapIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Traces &amp; parcours GPX</span>
                      </span>
                      <span className="tabular-nums text-ink-3 dark:text-snow-3">
                        {traceCount}
                      </span>
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                  Club &amp; Membres
                </h3>
                <ul className="divide-y divide-line/70 dark:divide-night-line">
                  <li>
                    <Link
                      href="/admin/members"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <UsersIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Annuaire des membres</span>
                      </span>
                      <span className="tabular-nums text-ink-3 dark:text-snow-3">
                        {totalMembers}
                      </span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/members/photos"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <UserCircleIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Portraits &amp; cadrage</span>
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/groupes"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <TagIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Groupes &amp; pelotons</span>
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/acces"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheckIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Accès &amp; rôles</span>
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                  Contenu &amp; Qualité
                </h3>
                <ul className="divide-y divide-line/70 dark:divide-night-line">
                  <li>
                    <Link
                      href="/admin/retours"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ChatBubbleBottomCenterTextIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Retours visuels</span>
                      </span>
                      <span className="tabular-nums text-ink-3 dark:text-snow-3">
                        {openReportsCount} ouvert(s)
                      </span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/commandes"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShoppingBagIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Commandes équipement</span>
                      </span>
                      <span className="tabular-nums text-ink-3 dark:text-snow-3">
                        {pendingOrdersCount} en attente
                      </span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/settings"
                      className="flex items-center justify-between py-2 text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Cog6ToothIcon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>Paramètres du site</span>
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* Bloc 4 — Repère géodésique */}
          <div className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night p-4 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <GeodeticMark className="h-4 w-4 text-brand" />
              <span className="font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow">
                Place de la Féchère · 50°37′23″ N · 4°38′32″ E
              </span>
            </div>
            <p className="text-ink-3 dark:text-snow-3 leading-relaxed">
              Point de rassemblement fédéral du CC Saint-Martin Blanmont. Départs de saison : samedi{' '}
              {saturdayDeparture}, dimanche {sundayDeparture}.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
