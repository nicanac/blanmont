'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
  ShieldCheckIcon,
  ChartBarIcon,
  UserGroupIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';
import LogsHeader from './components/LogsHeader';
import FilterChips from '../components/FilterChips';
import { buttonVariants } from '@/app/components/ui/Button';
import ReviewTriageTab from './components/ReviewTriageTab';
import ReviewAnalyticsTab from './components/ReviewAnalyticsTab';
import UserJourneyExplorerTab from './components/UserJourneyExplorerTab';
import AuditReportsTab from './components/AuditReportsTab';
import { useJournalLogs, type JournalQuery } from './components/useJournalLogs';
import { ActivityReview, ActivityStats, ReviewStatus } from '@/app/types/logging';
import { pluralize } from '@/app/utils/format';
import { csvCell } from '@/app/lib/csv';
import { getBrusselsTodayIso } from '@/app/utils/date';

export type LogReviewTab = 'triage' | 'analytics' | 'journeys' | 'reports';

/** What the page opens on: the last seven days, no filter. */
const DEFAULT_QUERY: JournalQuery = { days: 7 };
/** Reviews sent per request (ActivityBatchReviewSchema). */
const BATCH_SIZE = 200;

const ownReview = (status: ReviewStatus, notes?: string): ActivityReview => ({
  status,
  notes,
  reviewedBy: 'Moi',
  reviewedAt: new Date().toISOString(),
});

export default function AdminLogsPage(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<LogReviewTab>('triage');
  const [stats, setStats] = useState<ActivityStats | null>(null);
  const [isLive, setIsLive] = useState(true);
  const [isPurging, setIsPurging] = useState(false);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);

  // The session view reads the latest events of the week, whatever the filters of the review list.
  const [triageQuery, setTriageQuery] = useState<JournalQuery>(DEFAULT_QUERY);
  const journal = useJournalLogs(activeTab === 'journeys' ? DEFAULT_QUERY : triageQuery);
  const { logs, refresh, fetchAll, applyReview } = journal;

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/logs?stats=true');
      if (res.ok) setStats((await res.json()).stats || null);
    } catch (err) {
      console.error('Error fetching log stats:', err);
    }
  }, []);

  const fetchData = useCallback(async () => {
    await Promise.all([refresh(), fetchStats()]);
  }, [refresh, fetchStats]);

  // Initial load (the hook loads the events itself)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount
    fetchStats();
  }, [fetchStats]);

  // Live polling (every 8 seconds when active)
  useEffect(() => {
    if (!isLive) return;

    const interval = setInterval(() => {
      fetchData();
    }, 8000);

    return () => clearInterval(interval);
  }, [isLive, fetchData]);

  // Single review update handler
  const handleUpdateReview = useCallback(
    async (logId: string, status: ReviewStatus, notes?: string) => {
      // Optimistic update
      applyReview(new Set([logId]), ownReview(status, notes));

      try {
        const res = await fetch('/api/logs', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            logId,
            status,
            notes: notes || null,
          }),
        });

        if (res.ok) {
          toast.success(
            status === 'flagged'
              ? 'Événement signalé pour enquête.'
              : status === 'reviewed'
                ? 'Événement marqué comme examiné.'
                : 'Événement remis en attente.'
          );
          fetchData();
        } else {
          toast.error('Erreur lors de la mise à jour du statut.');
          fetchData(); // Rollback on failure
        }
      } catch (err) {
        console.error('Failed to patch review status:', err);
        toast.error('Erreur réseau lors de la mise à jour.');
        fetchData();
      }
    },
    [fetchData, applyReview]
  );

  // Batch review update handler
  const handleBatchReview = useCallback(
    async (logIds: string[], status: ReviewStatus, notes?: string) => {
      if (logIds.length === 0) return;

      // Optimistic update
      applyReview(new Set(logIds), ownReview(status, notes));

      try {
        // The server takes 200 events at a time.
        let ok = true;
        for (let i = 0; ok && i < logIds.length; i += BATCH_SIZE) {
          const res = await fetch('/api/logs', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              logIds: logIds.slice(i, i + BATCH_SIZE),
              status,
              notes: notes || null,
            }),
          });
          ok = res.ok;
        }

        if (ok) {
          toast.success(`${pluralize(logIds.length, 'événement')} mis à jour.`);
          fetchData();
        } else {
          toast.error('Erreur lors de la mise à jour par lot.');
          fetchData();
        }
      } catch (err) {
        console.error('Failed to batch patch review status:', err);
        toast.error('Erreur réseau lors de la mise à jour.');
        fetchData();
      }
    },
    [fetchData, applyReview]
  );

  // Export CSV handler
  const handleExportCsv = useCallback(async () => {
    try {
      const exported = await fetchAll();
      if (exported.length === 0) {
        toast.info('Aucun événement à exporter.');
        return;
      }
      const headers = [
        'ID',
        'Horodatage (ISO)',
        'Catégorie',
        'Action',
        'Titre',
        'Gravité',
        'Statut Modération',
        'Note Audit',
        'Examiné Par',
        'Est Connecté',
        'ID Utilisateur',
        'Nom Utilisateur',
        'Email Utilisateur',
        'Rôles',
        'IP Masquée',
        'Chemin URL',
        'Appareil',
      ];

      const rows = exported.map((l) => [
        csvCell(l.id),
        csvCell(l.timestamp),
        csvCell(l.category),
        csvCell(l.action),
        csvCell(l.title || ''),
        csvCell(l.severity),
        csvCell(l.review?.status || 'unreviewed'),
        csvCell(l.review?.notes || ''),
        csvCell(l.review?.reviewedBy || ''),
        csvCell(l.user.isAuthenticated ? 'Oui' : 'Non'),
        csvCell(l.user.userId || ''),
        csvCell(l.user.userName || ''),
        csvCell(l.user.userEmail || ''),
        csvCell((l.user.role || []).join(';')),
        csvCell(l.context.ip || ''),
        csvCell(l.context.path || ''),
        csvCell(l.context.deviceType || ''),
      ]);

      const csvContent = [headers.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `cc_blanmont_journal_activite_${getBrusselsTodayIso()}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success('Journal exporté au format CSV avec succès !');
    } catch (err) {
      console.error('Failed to export CSV:', err);
      toast.error('Erreur lors de la génération du fichier CSV.');
    }
  }, [fetchAll]);

  // Purge handler
  const handleConfirmPurge = async () => {
    setIsPurging(true);
    setPurgeConfirmOpen(false);

    try {
      const res = await fetch('/api/logs?days=90', { method: 'DELETE' });
      const data = await res.json();

      if (res.ok) {
        toast.success(data.message || 'Purge des anciens logs effectuée.');
        fetchData();
      } else {
        toast.error(data.error || 'Erreur lors de la purge.');
      }
    } catch {
      toast.error('Impossible de contacter le serveur pour purger les logs.');
    } finally {
      setIsPurging(false);
    }
  };

  // Compute unreviewed count for triage badge
  const unreviewedCount = stats?.byReviewStatus?.unreviewed ?? 0;

  const tabs: {
    id: LogReviewTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'triage',
      label: 'Tri & Modération',
      icon: ShieldCheckIcon,
      badge: unreviewedCount > 0 ? unreviewedCount : undefined,
    },
    {
      id: 'analytics',
      label: 'Analyse & Chronologie',
      icon: ChartBarIcon,
    },
    {
      id: 'journeys',
      label: 'Parcours de Session',
      icon: UserGroupIcon,
    },
    {
      id: 'reports',
      label: 'Rapports Comité',
      icon: DocumentTextIcon,
    },
  ];

  return (
    <div className="space-y-6">
      <LogsHeader
        stats={stats}
        onExportCsv={handleExportCsv}
        onOpenPurge={() => setPurgeConfirmOpen(true)}
        isPurging={isPurging}
      />

      {/* The four views of the journal: the shared filter row, the triage count on its chip. */}
      <FilterChips
        label="Vues du journal"
        value={activeTab}
        onChange={setActiveTab}
        options={tabs.map((tab) => ({
          value: tab.id,
          label: tab.label,
          icon: tab.icon,
          count: tab.badge,
        }))}
      />

      {/* Tab Panels */}
      {activeTab === 'triage' && (
        <ReviewTriageTab
          logs={logs}
          total={journal.total}
          counts={journal.counts}
          failed={journal.failed}
          onQueryChange={setTriageQuery}
          onLoadMore={journal.loadMore}
          isLoading={journal.isLoading}
          isLive={isLive}
          onToggleLive={() => setIsLive((prev) => !prev)}
          onRefresh={fetchData}
          onUpdateReview={handleUpdateReview}
          onBatchReview={handleBatchReview}
        />
      )}

      {activeTab === 'analytics' && <ReviewAnalyticsTab />}

      {activeTab === 'journeys' && (
        <UserJourneyExplorerTab
          logs={logs}
          total={journal.total}
          onLoadMore={journal.loadMore}
          onUpdateReview={handleUpdateReview}
        />
      )}

      {activeTab === 'reports' && <AuditReportsTab />}

      {/* Confirmation Modal for Purge */}
      {purgeConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logs-purge-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in"
        >
          <div className="w-full max-w-md bg-paper dark:bg-night border border-line dark:border-night-line rounded-lg p-6 shadow-2xl space-y-4">
            <h3
              id="logs-purge-title"
              className="text-base font-wide font-extrabold uppercase text-ink dark:text-snow"
            >
              Confirmer la purge des logs
            </h3>
            <p className="text-xs font-sans text-ink-2 dark:text-snow-2 leading-relaxed">
              Êtes-vous sûr de vouloir supprimer définitivement tous les événements de
              journalisation plus anciens que <strong>90 jours</strong> ? Cette opération est
              irréversible.
            </p>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-line dark:border-night-line">
              <button
                type="button"
                onClick={() => setPurgeConfirmOpen(false)}
                className={buttonVariants({ variant: 'admin-secondary' })}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmPurge}
                className={buttonVariants({ variant: 'admin-primary' })}
              >
                Confirmer la purge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
