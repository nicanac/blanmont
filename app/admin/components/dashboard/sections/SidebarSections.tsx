import React from 'react';
import Link from 'next/link';
import {
  ArrowRightIcon,
  ChartBarIcon,
  ChatBubbleBottomCenterTextIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon,
  Cog6ToothIcon,
  MapIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  TagIcon,
  UserCircleIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon, TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import { GeodeticMark } from '@/app/components/carte/GeodeticMark';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import { formatDashboardDate, type AdminDashboardData } from '../../../lib/dashboard-data';
import { pluralize } from '@/app/utils/format';

export function SeasonSection({
  currentYear,
  possibleCarres,
  seasonEventsCount,
}: Pick<AdminDashboardData, 'currentYear' | 'possibleCarres' | 'seasonEventsCount'>): React.ReactElement {
  return (
    <section
      aria-labelledby="season-heading"
      className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line dark:border-night-line pb-3">
        <div className="flex items-center gap-2">
          <TrophySquareIcon className="h-4 w-4 text-vert" aria-hidden="true" />
          <h2
            id="season-heading"
            className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow"
          >
            Saison {currentYear} &amp; Carré Vert
          </h2>
        </div>
        <Badge variant="success" size="sm">
          <span className="tabular-nums">{pluralize(possibleCarres, 'carré possible', 'carrés possibles')}</span>
        </Badge>
      </div>

      <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
        <strong className="tabular-nums font-bold text-ink dark:text-snow">{possibleCarres}</strong>{' '}
        {possibleCarres > 1 ? 'carrés possibles' : 'carré possible'} à ce jour (1 par week-end, 1 par jour férié), pour{' '}
        <strong className="tabular-nums font-bold text-ink dark:text-snow">{seasonEventsCount}</strong>{' '}
        {seasonEventsCount > 1 ? 'sorties programmées' : 'sortie programmée'} cette saison.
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
  );
}

export function EquipmentSection({
  openCampaign,
  pendingOrdersCount,
  paidOrdersCount,
  unmatchedBankCount,
}: Pick<
  AdminDashboardData,
  'openCampaign' | 'pendingOrdersCount' | 'paidOrdersCount' | 'unmatchedBankCount'
>): React.ReactElement {
  return (
    <section
      aria-labelledby="equipment-heading"
      className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line dark:border-night-line pb-3">
        <div className="flex items-center gap-2">
          <JerseyIcon className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2
            id="equipment-heading"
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
  );
}

export function BackofficeIndexSection({
  activePoll,
  activeAttendees,
  traceCount,
  totalMembers,
  openReportsCount,
  pendingOrdersCount,
}: Pick<
  AdminDashboardData,
  'activePoll' | 'activeAttendees' | 'traceCount' | 'totalMembers' | 'openReportsCount' | 'pendingOrdersCount'
>): React.ReactElement {
  return (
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
                <span className="tabular-nums text-ink-3 dark:text-snow-3">{traceCount}</span>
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
                <span className="tabular-nums text-ink-3 dark:text-snow-3">{totalMembers}</span>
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
                  {pluralize(openReportsCount, 'ouvert')}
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
  );
}

export function GeodeticSection({
  saturdayDeparture,
  sundayDeparture,
}: Pick<AdminDashboardData, 'saturdayDeparture' | 'sundayDeparture'>): React.ReactElement {
  return (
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
  );
}
