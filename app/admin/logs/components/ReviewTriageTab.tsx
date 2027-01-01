'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { foldSearchText } from '@/app/lib/search-fold';
import {
  MagnifyingGlassIcon,
  FunnelIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  FlagIcon,
  ClockIcon,
  InformationCircleIcon,
  UserCircleIcon,
  GlobeAltIcon,
  CheckIcon,
} from '@heroicons/react/24/outline';
import {
  ActivityLog,
  LogCategory,
  LogSeverity,
  ReviewStatus,
  UserSegment,
} from '@/app/types/logging';
import LogDetailModal from './LogDetailModal';
import LoadMoreLogs from './LoadMoreLogs';
import JournalFiguresStatus from './JournalFiguresStatus';
import type { JournalQuery } from './useJournalLogs';
import { formatNumber, pluralize } from '@/app/utils/format';
import FilterChips from '../../components/FilterChips';
import AdminSection from '@/app/admin/components/AdminSection';
import { logCategoryLabel, logSeverityLabel } from '../labels';
import { useTableSort } from '../../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../components/SortableTable';
import type { SortColumns, SortState } from '../../components/table-sort';
import { Select } from '@/app/components/ui/Select';

type TriageSortKey = 'date' | 'moderation' | 'categorie' | 'evenement' | 'utilisateur';

/** Moderation queue order: still to review, flagged, done. */
const REVIEW_RANK: Record<ReviewStatus, number> = { unreviewed: 0, flagged: 1, reviewed: 2 };

const TRIAGE_SORT_COLUMNS: SortColumns<ActivityLog, TriageSortKey> = {
  date: { label: 'Horodatage', value: (l) => l.timestampMs },
  moderation: {
    label: 'Statut Modération',
    value: (l) => [REVIEW_RANK[l.review?.status ?? 'unreviewed'], -l.timestampMs],
  },
  categorie: { label: 'Catégorie', value: (l) => [logCategoryLabel(l.category), -l.timestampMs] },
  evenement: { label: 'Événement & Contexte', value: (l) => [l.title, -l.timestampMs] },
  // Anonymous visitors (no name) go last.
  utilisateur: { label: 'Utilisateur', value: (l) => [l.user.userName, -l.timestampMs] },
};

/** Periods of the list; the journal keeps 90 days. */
const PERIOD_DAYS = { '24h': 1, '7d': 7, '30d': 30, '90d': 90 } as const;

/** Newest first, the order the journal loads in. */
const TRIAGE_DEFAULT_SORT: SortState<TriageSortKey> = { key: 'date', direction: 'desc' };

interface Props {
  /** The loaded rows, already filtered by the server for the last query sent. */
  logs: ActivityLog[];
  /** Matching events of the period, loaded or not. */
  total?: number;
  /** Matching events per review status. */
  counts?: Record<ReviewStatus, number>;
  /** The journal could not be read. */
  failed?: boolean;
  onQueryChange?: (query: JournalQuery) => void;
  onLoadMore?: () => Promise<void>;
  isLoading: boolean;
  isLive: boolean;
  onToggleLive: () => void;
  onRefresh: () => void;
  onUpdateReview: (logId: string, status: ReviewStatus, notes?: string) => Promise<void>;
  onBatchReview: (logIds: string[], status: ReviewStatus, notes?: string) => Promise<void>;
}

export default function ReviewTriageTab({
  logs,
  total,
  counts,
  failed = false,
  onQueryChange,
  onLoadMore,
  isLoading,
  isLive,
  onToggleLive,
  onRefresh,
  onUpdateReview,
  onBatchReview,
}: Props): React.ReactElement {
  const [selectedLog, setSelectedLog] = useState<ActivityLog | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);

  // Filters state
  const [reviewFilter, setReviewFilter] = useState<ReviewStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<LogCategory | 'all'>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<LogSeverity | 'all'>('all');
  const [selectedUserSegment, setSelectedUserSegment] = useState<UserSegment | 'all'>('all');
  const [timeFilter, setTimeFilter] = useState<keyof typeof PERIOD_DAYS>('7d');

  // The server filters the whole period; typing waits a little so it is not asked at each letter.
  useEffect(() => {
    const timer = setTimeout(
      () =>
        onQueryChange?.({
          days: PERIOD_DAYS[timeFilter],
          reviewStatus: reviewFilter,
          category: selectedCategory,
          severity: selectedSeverity,
          userType: selectedUserSegment,
          q: searchQuery.trim(),
        }),
      searchQuery ? 300 : 0
    );
    return () => clearTimeout(timer);
  }, [onQueryChange, timeFilter, reviewFilter, selectedCategory, selectedSeverity, selectedUserSegment, searchQuery]);

  // Counts of the whole period when the server gave them, else of the rows received
  const reviewCounts = useMemo(() => {
    if (counts) {
      return { ...counts, all: counts.unreviewed + counts.reviewed + counts.flagged };
    }
    let unreviewed = 0;
    let reviewed = 0;
    let flagged = 0;

    for (const log of logs) {
      const st = log.review?.status || 'unreviewed';
      if (st === 'reviewed') reviewed++;
      else if (st === 'flagged') flagged++;
      else unreviewed++;
    }

    return {
      all: logs.length,
      unreviewed,
      reviewed,
      flagged,
    };
  }, [logs, counts]);

  // The same filters on the rows received: an event just reviewed leaves the « À examiner » list at once
  const filteredLogs = useMemo(() => {
    let result = [...logs];

    // Review status filter
    if (reviewFilter !== 'all') {
      result = result.filter((l) => {
        const st = l.review?.status || 'unreviewed';
        return st === reviewFilter;
      });
    }

    // Category filter
    if (selectedCategory !== 'all') {
      result = result.filter((l) => l.category === selectedCategory);
    }

    // Severity filter
    if (selectedSeverity !== 'all') {
      result = result.filter((l) => l.severity === selectedSeverity);
    }

    // User Segment filter
    if (selectedUserSegment !== 'all') {
      if (selectedUserSegment === 'anonymous') {
        result = result.filter((l) => !l.user.isAuthenticated);
      } else if (selectedUserSegment === 'admin') {
        result = result.filter(
          (l) =>
            l.user.isAuthenticated &&
            (l.user.role?.includes('Admin') || l.user.role?.includes('President'))
        );
      } else if (selectedUserSegment === 'member') {
        result = result.filter((l) => l.user.isAuthenticated);
      }
    }

    // Search query
    if (searchQuery.trim()) {
      // Accent-insensitive: "sebastien" finds "Sébastien".
      const q = foldSearchText(searchQuery).trim();
      result = result.filter((l) => {
        return (
          foldSearchText(l.title).includes(q) ||
          foldSearchText(l.action).includes(q) ||
          foldSearchText(l.user.userName).includes(q) ||
          foldSearchText(l.user.userEmail).includes(q) ||
          foldSearchText(l.context.path).includes(q) ||
          foldSearchText(l.context.ip).includes(q) ||
          foldSearchText(l.review?.notes).includes(q)
        );
      });
    }

    return result;
  }, [
    logs,
    reviewFilter,
    selectedCategory,
    selectedSeverity,
    selectedUserSegment,
    searchQuery,
  ]);

  const table = useTableSort({
    rows: filteredLogs,
    columns: TRIAGE_SORT_COLUMNS,
    defaultSort: TRIAGE_DEFAULT_SORT,
  });

  // Bulk selection handlers
  const handleSelectAll = () => {
    if (selectedIds.size === filteredLogs.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredLogs.map((l) => l.id)));
    }
  };

  const handleToggleRow = (id: string, e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchStatus = async (status: ReviewStatus) => {
    if (selectedIds.size === 0) return;
    setIsBatchProcessing(true);
    try {
      await onBatchReview(Array.from(selectedIds), status);
      setSelectedIds(new Set());
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const getCategoryInkClass = (cat: LogCategory) => {
    switch (cat) {
      case 'auth':
      case 'participation':
        return 'text-vert-strong dark:text-vert-vif bg-vert/10 border-vert/25';
      case 'admin':
        return 'text-ambre-ink dark:text-ambre bg-ambre/10 border-ambre/25';
      case 'security':
        return 'text-brand-strong dark:text-brand-soft bg-brand/10 border-brand/25';
      case 'technical':
        return 'text-bistre-ink dark:text-bistre-soft bg-bistre/10 border-bistre/25';
      case 'navigation':
      default:
        return 'text-hydro dark:text-hydro-soft bg-paper dark:bg-hydro/8 border-hydro/25';
    }
  };

  const getSeverityBadgeClass = (severity: LogSeverity) => {
    switch (severity) {
      case 'security':
        return 'bg-brand/10 text-brand-strong dark:text-brand-soft border-brand/30';
      case 'error':
        return 'bg-brand-vif/10 text-brand-strong dark:text-brand-soft border-brand-vif/30';
      case 'warn':
        return 'bg-ambre/10 text-ambre-ink dark:text-ambre border-ambre/30';
      default:
        return 'bg-vert/10 text-vert-strong dark:text-vert-vif border-vert/30';
    }
  };

  const getReviewStatusBadge = (status?: ReviewStatus) => {
    const st = status || 'unreviewed';
    if (st === 'reviewed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-micro font-narrow font-extrabold uppercase tracking-wider bg-vert/15 border border-vert/35 text-vert-strong dark:text-vert-vif">
          <CheckCircleIcon className="w-3 h-3" />
          Examiné
        </span>
      );
    }
    if (st === 'flagged') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-micro font-narrow font-extrabold uppercase tracking-wider bg-brand/15 border border-brand/35 text-brand-strong dark:text-brand-soft">
          <FlagIcon className="w-3 h-3" />
          Signalé
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-micro font-narrow font-bold uppercase tracking-wider bg-paper-2 dark:bg-night-2 border border-line dark:border-night-line text-ink-3 dark:text-snow-3">
        <ClockIcon className="w-3 h-3" />À examiner
      </span>
    );
  };

  return (
    <>
      {/* One band: status chips under the heading, the live controls in its corner, filters and the table below. */}
      <AdminSection
        tone="band"
        flush
        title="File de tri"
        aside={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLive}
              aria-pressed={isLive}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-narrow font-bold uppercase tracking-wider border transition-colors ${
                isLive
                  ? 'bg-vert/10 border-vert/30 text-vert-strong dark:text-vert-vif'
                  : 'bg-paper dark:bg-night border-line dark:border-night-line text-ink-3'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isLive
                    ? 'bg-vert animate-pulse motion-reduce:animate-none'
                    : 'bg-ink-3 dark:bg-snow-3'
                }`}
              />
              {isLive ? 'Flux Direct (8s)' : 'Direct Désactivé'}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="p-1.5 rounded-md border border-line dark:border-night-line text-ink-3 hover:text-ink dark:hover:text-white bg-paper dark:bg-night hover:bg-paper-2 dark:hover:bg-night-2 transition-colors disabled:opacity-50"
              title="Rafraîchir"
              aria-label="Rafraîchir la liste"
            >
              <ArrowPathIcon
                className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        }
      >
        <div className="border-b border-line px-5 py-3 dark:border-night-line">
          <FilterChips<ReviewStatus | 'all'>
            label="Filtrer par état d’examen"
            value={reviewFilter}
            onChange={setReviewFilter}
            options={[
              { value: 'all', label: 'Tous', count: reviewCounts.all },
              {
                value: 'unreviewed',
                label: 'À examiner',
                count: reviewCounts.unreviewed,
                icon: ClockIcon,
              },
              {
                value: 'reviewed',
                label: 'Examinés',
                count: reviewCounts.reviewed,
                icon: CheckCircleIcon,
              },
              { value: 'flagged', label: 'Signalés', count: reviewCounts.flagged, icon: FlagIcon },
            ]}
          />
        </div>

        {/* Bulk Action Bar (when rows selected) */}
        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/30 bg-brand-tint px-5 py-2.5 dark:bg-brand/15">
            <div className="flex items-center gap-2">
              <span className="text-xs font-narrow font-bold uppercase tracking-wider text-brand-strong dark:text-brand-soft">
                {pluralize(selectedIds.size, 'événement sélectionné', 'événements sélectionnés')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBatchStatus('reviewed')}
                disabled={isBatchProcessing}
                className="px-3 py-1 rounded-md bg-vert hover:bg-vert/90 text-white text-xs font-narrow font-bold uppercase tracking-wider transition-colors disabled:opacity-50 flex items-center gap-1"
              >
                <CheckCircleIcon className="w-3.5 h-3.5" />
                Marquer examinés
              </button>
              <button
                type="button"
                onClick={() => handleBatchStatus('flagged')}
                disabled={isBatchProcessing}
                className="px-3 py-1 rounded-md bg-brand hover:bg-brand-vif text-white text-xs font-narrow font-bold uppercase tracking-wider transition-colors disabled:opacity-50 flex items-center gap-1"
              >
                <FlagIcon className="w-3.5 h-3.5" />
                Signaler
              </button>
              <button
                type="button"
                onClick={() => handleBatchStatus('unreviewed')}
                disabled={isBatchProcessing}
                className="px-3 py-1 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night text-ink-3 hover:text-ink text-xs font-narrow font-bold uppercase tracking-wider transition-colors"
              >
                Remettre en attente
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs font-sans text-ink-3 hover:underline ml-2"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        {/* Filter toolbar */}
        <div className="space-y-3 border-b border-line px-5 py-3 dark:border-night-line">
          <div className="flex flex-col md:flex-row gap-3">
            {/* Search Bar */}
            <div className="relative flex-1">
              <MagnifyingGlassIcon
                className="absolute left-3 top-2.5 h-4 w-4 text-ink-3 dark:text-snow-3"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Rechercher dans la file de modération"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par titre, action, utilisateur, IP ou note..."
                className="w-full pl-9 pr-4 py-2 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night text-xs font-sans text-ink dark:text-snow placeholder:text-ink-3 focus:outline-hidden focus:border-brand"
              />
            </div>

            {/* Quick time window */}
            <FilterChips
              label="Période"
              value={timeFilter}
              onChange={setTimeFilter}
              options={[
                { value: '24h', label: '24 h' },
                { value: '7d', label: '7 j' },
                { value: '30d', label: '30 j' },
                { value: '90d', label: '90 j' },
              ]}
            />
          </div>

          {/* Detailed Dropdowns */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line/60 dark:border-night-line/60 text-xs">
            <FunnelIcon
              className="h-3.5 w-3.5 text-ink-3 dark:text-snow-3 mr-1"
              aria-hidden="true"
            />

            {/* Category Dropdown */}
            <Select
              aria-label="Filtrer par catégorie"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as LogCategory | 'all')}
              className="px-2.5 py-1 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night text-ink dark:text-snow text-xs font-narrow font-semibold focus:outline-hidden"
            >
              <option value="all">Toutes catégories</option>
              <option value="auth">Authentification</option>
              <option value="navigation">Navigation &amp; GPX</option>
              <option value="participation">Sorties &amp; Votes</option>
              <option value="admin">Administration</option>
              <option value="security">Sécurité</option>
              <option value="technical">Technique</option>
            </Select>

            {/* Severity Dropdown */}
            <Select
              aria-label="Filtrer par gravité"
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value as LogSeverity | 'all')}
              className="px-2.5 py-1 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night text-ink dark:text-snow text-xs font-narrow font-semibold focus:outline-hidden"
            >
              <option value="all">Toutes gravités</option>
              <option value="info">Info</option>
              <option value="warn">Avertissement</option>
              <option value="error">Erreur</option>
              <option value="security">Alerte Sécurité</option>
            </Select>

            {/* User Segment Dropdown */}
            <Select
              aria-label="Filtrer par profil utilisateur"
              value={selectedUserSegment}
              onChange={(e) => setSelectedUserSegment(e.target.value as UserSegment | 'all')}
              className="px-2.5 py-1 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night text-ink dark:text-snow text-xs font-narrow font-semibold focus:outline-hidden"
            >
              <option value="all">Tous profils</option>
              <option value="anonymous">Visiteurs anonymes</option>
              <option value="member">Membres du club</option>
              <option value="admin">Administrateurs</option>
            </Select>

            <span className="text-legend font-sans text-ink-3 dark:text-snow-3 ml-auto tabular-nums">
              {formatNumber(filteredLogs.length)} sur {formatNumber(total ?? logs.length)} affichés
            </span>
          </div>
        </div>

        {failed && logs.length === 0 && (
          <div className="px-5 py-4">
            <JournalFiguresStatus failed onRetry={onRefresh} />
          </div>
        )}

        {/* Main Triage Table */}
        <div className="overflow-x-auto table-stack">
          <TableSortPicker table={table} />
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-line dark:border-night-line bg-paper-2 dark:bg-night font-narrow font-bold uppercase tracking-wider text-legend text-ink-3 dark:text-snow-3">
                <th className="py-2.5 px-3 w-8 text-center">
                  <input
                    type="checkbox"
                    checked={filteredLogs.length > 0 && selectedIds.size === filteredLogs.length}
                    onChange={handleSelectAll}
                    className="rounded-xs border-line dark:border-night-line accent-brand"
                    aria-label="Sélectionner tout"
                  />
                </th>
                <SortableTh table={table} column="date" className="py-2.5 px-3 w-28" />
                <SortableTh table={table} column="moderation" className="py-2.5 px-3 w-28" />
                <SortableTh table={table} column="categorie" className="py-2.5 px-3 w-24" />
                <SortableTh table={table} column="evenement" className="py-2.5 px-3" />
                <SortableTh table={table} column="utilisateur" className="py-2.5 px-3 w-40" />
                <th scope="col" className="py-2.5 px-3 w-24 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60 dark:divide-night-line/60">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-3 dark:text-snow-3">
                    <InformationCircleIcon className="h-6 w-6 mx-auto mb-2 opacity-50" />
                    <p className="font-narrow font-bold uppercase tracking-wider">
                      Aucun événement correspondant aux critères de tri
                    </p>
                    <p className="text-legend mt-1 text-ink-3">
                      Modifiez les filtres de file d&apos;attente ou la recherche.
                    </p>
                  </td>
                </tr>
              ) : (
                table.rows.map((log) => {
                  const isSelected = selectedIds.has(log.id);
                  const isReviewed = log.review?.status === 'reviewed';
                  const isFlagged = log.review?.status === 'flagged';

                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className={`hover:bg-paper-2/80 dark:hover:bg-night-2/80 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-brand/5 dark:bg-brand/10'
                          : isFlagged
                            ? 'bg-brand/5'
                            : isReviewed
                              ? 'bg-paper-2/60 dark:bg-night/60'
                              : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td
                        data-label="Sélection"
                        className="py-2 px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          aria-label={`Sélectionner ${log.title}`}
                          onChange={(e) => handleToggleRow(log.id, e)}
                          className="rounded-xs border-line dark:border-night-line accent-brand"
                        />
                      </td>

                      {/* Timestamp */}
                      <td
                        data-label="Horodatage"
                        className="py-2 px-3 font-narrow text-legend text-ink-3 dark:text-snow-3 tabular-nums whitespace-nowrap"
                      >
                        {new Date(log.timestamp).toLocaleDateString('fr-BE', {
                          day: '2-digit',
                          month: '2-digit',
                        })}{' '}
                        <span className="font-semibold text-ink dark:text-snow">
                          {new Date(log.timestamp).toLocaleTimeString('fr-BE', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </td>

                      {/* Review Status Badge */}
                      <td data-label="Statut Modération" className="py-2 px-3 whitespace-nowrap">
                        {getReviewStatusBadge(log.review?.status)}
                      </td>

                      {/* Category */}
                      <td data-label="Catégorie" className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded-xs text-micro font-narrow font-bold uppercase tracking-wider border ${getCategoryInkClass(
                            log.category
                          )}`}
                        >
                          {logCategoryLabel(log.category)}
                        </span>
                      </td>

                      {/* Event Details */}
                      <td data-label="Événement &amp; Contexte" className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-block px-1 py-0.2 rounded-xs text-micro font-narrow font-bold uppercase border ${getSeverityBadgeClass(
                              log.severity
                            )}`}
                          >
                            {logSeverityLabel(log.severity)}
                          </span>
                          <span className="font-semibold text-ink dark:text-snow line-clamp-1">
                            {log.title}
                          </span>
                        </div>
                        <div className="text-micro text-ink-3 dark:text-snow-3 font-narrow tabular-nums mt-0.5 line-clamp-1 flex items-center gap-2">
                          <span>{log.action}</span>
                          {log.context.path && (
                            <span className="text-ink-3 dark:text-snow-3">
                              · {log.context.path}
                            </span>
                          )}
                          {log.review?.notes && (
                            <span className="text-bistre dark:text-ambre font-sans font-semibold">
                              « {log.review.notes} »
                            </span>
                          )}
                        </div>
                      </td>

                      {/* User */}
                      <td data-label="Utilisateur" className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {log.user.isAuthenticated ? (
                            <UserCircleIcon className="h-4 w-4 text-vert shrink-0" />
                          ) : (
                            <GlobeAltIcon className="h-4 w-4 text-ink-3 dark:text-snow-3 shrink-0" />
                          )}
                          <span className="truncate max-w-[120px] font-medium text-ink dark:text-snow">
                            {log.user.userName || 'Anonyme'}
                          </span>
                        </div>
                        <div className="text-micro font-narrow tabular-nums text-ink-3 dark:text-snow-3 mt-0.5">
                          {log.context.ip || '—'}
                        </div>
                      </td>

                      {/* Quick Row Actions */}
                      <td
                        data-label="Actions"
                        className="py-2 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onUpdateReview(log.id, 'reviewed')}
                            title="Marquer comme examiné"
                            aria-label={`Marquer « ${log.title} » comme examiné`}
                            className="p-1 rounded-md text-ink-3 hover:text-vert hover:bg-vert/10 transition-colors"
                          >
                            <CheckIcon className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateReview(log.id, 'flagged')}
                            title="Signaler pour enquête"
                            aria-label={`Signaler « ${log.title} » pour enquête`}
                            className="p-1 rounded-md text-ink-3 hover:text-brand hover:bg-brand/10 transition-colors"
                          >
                            <FlagIcon className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          <TableSortStatus table={table} />
        </div>
        <LoadMoreLogs loaded={logs.length} total={total} onLoadMore={onLoadMore} />
      </AdminSection>

      {/* Log Detail Modal with Moderation */}
      <LogDetailModal
        log={selectedLog}
        onClose={() => setSelectedLog(null)}
        onUpdateReview={async (logId, status, notes) => {
          await onUpdateReview(logId, status, notes);
          setSelectedLog((prev) =>
            prev && prev.id === logId
              ? {
                  ...prev,
                  review: {
                    status,
                    notes: notes || null,
                    reviewedBy: 'Moi',
                    reviewedAt: new Date().toISOString(),
                  },
                }
              : prev
          );
        }}
      />
    </>
  );
}
