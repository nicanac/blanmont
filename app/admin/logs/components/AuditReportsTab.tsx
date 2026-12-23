'use client';

import React, { useState, useMemo } from 'react';
import { toast } from 'sonner';
import {
  DocumentTextIcon,
  ClipboardDocumentCheckIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import {
  auditPeriodStart,
  type AuditPeriod,
  type AuditReport,
} from '@/app/lib/logging/activity-report';
import { csvCell } from '@/app/lib/csv';
import { getBrusselsTodayIso } from '@/app/utils/date';
import JournalFiguresStatus from './JournalFiguresStatus';
import { useJournalFigures } from './useJournalFigures';

const DAY_MS = 24 * 60 * 60 * 1000;

const longDate = (value: number | string): string =>
  new Date(value).toLocaleDateString('fr-BE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Brussels',
  });

export default function AuditReportsTab(): React.ReactElement {
  const [period, setPeriod] = useState<AuditPeriod>('30d');
  const [copiedMd, setCopiedMd] = useState(false);
  const [now] = useState(() => Date.now());

  // Computed on the server over every event of the period, never from the rows of the page.
  const {
    data: report,
    failed,
    retry,
  } = useJournalFigures<AuditReport>(`/api/logs?report=${period}`, 'report');

  // The journal may be younger than the period: the report then says from which day it counts.
  const partialSince =
    report?.oldestEvent &&
    new Date(report.oldestEvent).getTime() - auditPeriodStart(period, now) > DAY_MS
      ? longDate(report.oldestEvent)
      : null;

  const periodLabel = useMemo(() => {
    switch (period) {
      case '7d':
        return '7 derniers jours';
      case '30d':
        return '30 derniers jours';
      case 'month':
        return 'Mois en cours';
      case 'quarter':
        return 'Trimestre (90 jours)';
    }
  }, [period]);

  // Generate French narrative summary for committee
  const narrativeSummary = useMemo(() => {
    if (!report) return '';
    const todayStr = longDate(now);

    return `### 📋 Synthèse du Comité — Journal d'Activité & Audit
**Période examinée :** ${periodLabel} (Arrêté au ${todayStr})${
      partialSince ? `, événements disponibles depuis le ${partialSince}` : ''
    }  
**Établi pour :** Comité de Direction & Assemblée Générale du Club de Blanmont

#### 1. Fréquentation et Audience Numérique
Sur la période de référence, la plateforme du club a enregistré **${report.totalLogs} événements** de navigation et d'interaction.
- **Audience générale :** **${report.uniqueVisitors} visiteurs uniques anonymes** ont parcouru les pages publiques.
- **Mobilisation des membres :** **${report.activeMembers} cyclos licenciés** se sont connectés à leur espace membre pour consulter les traces et participer à la vie du club.

#### 2. Intérêt Sportif et Téléchargements de Parcours
- **Téléchargements de fichiers GPX :** **${report.gpxDownloads} traces téléchargées** par les membres et visiteurs extérieurs, témoignant de la forte attractivité du répertoire cartographique de Blanmont.
- **Participations et Sondages :** **${report.rideParticipations} interactions** relatives aux sondages de weekend, pointages de présence ou retours d'itinéraires.

#### 3. Gestion Administrative et Sécurité
- **Interventions administratives :** **${report.adminMutations} modifications** enregistrées (gestion du calendrier, pointages, mises à jour des fiches coureurs).
- **Incidents & Alertes :** **${report.securityAlerts} alertes ou accès non autorisés** relevés. ${
      report.securityAlerts === 0
        ? 'Aucune tentative d’intrusion ou anomalie critique à signaler. Système nominal.'
        : 'Ces événements sont à examiner par les administrateurs dans le journal d’activité.'
    }
- **Modération interne :** **${report.reviewedCount} logs audités** (${report.moderationRate}% de couverture de revue), dont **${report.flaggedCount} événement(s) sous surveillance**.

---
*Document certifié conforme à la politique de confidentialité RGPD du CC Blanmont (anonymisation des adresses IP et purge automatique à 90 jours).*`;
  }, [periodLabel, report, partialSince, now]);

  const handleCopyMarkdown = () => {
    navigator.clipboard.writeText(narrativeSummary).then(() => {
      setCopiedMd(true);
      toast.success('Synthèse Markdown copiée dans le presse-papiers !');
      setTimeout(() => setCopiedMd(false), 2500);
    });
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportSummaryCsv = () => {
    if (!report) return;
    const csvContent = [
      ['Indicateur', 'Valeur', 'Période'],
      ['Total des événements', report.totalLogs, periodLabel],
      ['Visiteurs uniques', report.uniqueVisitors, periodLabel],
      ['Membres actifs connectés', report.activeMembers, periodLabel],
      ['Téléchargements GPX', report.gpxDownloads, periodLabel],
      ['Interactions sorties & sondages', report.rideParticipations, periodLabel],
      ['Mutations administratives', report.adminMutations, periodLabel],
      ['Alertes sécurité', report.securityAlerts, periodLabel],
      ['Événements examinés', report.reviewedCount, periodLabel],
      ['Événements signalés', report.flaggedCount, periodLabel],
      ['Taux de modération (%)', `${report.moderationRate}%`, periodLabel],
    ]
      .map((row) => row.map((v) => csvCell(v)).join(','))
      .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cc_blanmont_synthese_audit_${period}_${getBrusselsTodayIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Bilan CSV téléchargé avec succès.');
  };

  return (
    <div className="space-y-6">
      {/* Period Selection & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-paper-2 dark:bg-night-2 border border-line dark:border-night-line">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 mr-1">
            Fenêtre d&apos;Audit :
          </span>
          {(
            [
              { id: '7d', label: '7 jours' },
              { id: '30d', label: '30 jours' },
              { id: 'month', label: 'Mois en cours' },
              { id: 'quarter', label: 'Trimestre (90j)' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-narrow font-bold uppercase tracking-wider border transition-colors ${
                period === p.id
                  ? 'bg-paper dark:bg-night border-line-strong dark:border-night-line-strong text-ink dark:text-snow shadow-xs font-extrabold'
                  : 'border-transparent text-ink-3 hover:text-ink dark:hover:text-snow'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Export Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyMarkdown}
            disabled={!report}
            className="disabled:opacity-50 flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line dark:border-night-line text-xs font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow bg-paper dark:bg-night hover:bg-paper-2 dark:hover:bg-night-2 transition-colors"
          >
            {copiedMd ? (
              <>
                <ClipboardDocumentCheckIcon className="w-4 h-4 text-vert" />
                <span>Copié !</span>
              </>
            ) : (
              <>
                <DocumentTextIcon className="w-4 h-4 text-brand" />
                <span>Copier Markdown</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={!report}
            className="disabled:opacity-50 flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line dark:border-night-line text-xs font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow bg-paper dark:bg-night hover:bg-paper-2 dark:hover:bg-night-2 transition-colors"
          >
            <PrinterIcon className="w-4 h-4 text-ink-3" />
            <span>Imprimer</span>
          </button>

          <button
            type="button"
            onClick={handleExportSummaryCsv}
            disabled={!report}
            className="disabled:opacity-50 flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line dark:border-night-line text-xs font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow bg-paper dark:bg-night hover:bg-paper-2 dark:hover:bg-night-2 transition-colors"
          >
            <ArrowDownTrayIcon className="w-4 h-4 text-hydro" />
            <span>Bilan CSV</span>
          </button>
        </div>
      </div>

      {!report && <JournalFiguresStatus failed={failed} onRetry={retry} />}

      {report && (
        <>
          {partialSince && (
            <p className="text-xs text-ink-2 dark:text-snow-2">
              Le journal ne contient aucun événement de cette période avant le {partialSince}.
            </p>
          )}

          {/* KPI Cards Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-1">
              <span className="text-micro font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Événements
              </span>
              <p className="font-narrow tabular-nums text-xl font-bold text-ink dark:text-snow">
                {report.totalLogs}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-1">
              <span className="text-micro font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Visiteurs
              </span>
              <p className="font-narrow tabular-nums text-xl font-bold text-hydro dark:text-hydro-soft">
                {report.uniqueVisitors}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-1">
              <span className="text-micro font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Membres Actifs
              </span>
              <p className="font-narrow tabular-nums text-xl font-bold text-vert-strong dark:text-vert-vif">
                {report.activeMembers}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-1">
              <span className="text-micro font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Téléchargements GPX
              </span>
              <p className="font-narrow tabular-nums text-xl font-bold text-bistre">
                {report.gpxDownloads}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-1">
              <span className="text-micro font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Mutations Admin
              </span>
              <p className="font-narrow tabular-nums text-xl font-bold text-ambre-ink dark:text-ambre">
                {report.adminMutations}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-1">
              <span className="text-micro font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Alertes Sécurité
              </span>
              <p
                className={`font-narrow tabular-nums text-xl font-bold ${
                  report.securityAlerts > 0
                    ? 'text-brand-strong dark:text-brand-soft'
                    : 'text-ink dark:text-snow'
                }`}
              >
                {report.securityAlerts}
              </p>
            </div>
          </div>

          {/* Moderation Health Bar */}
          <div className="p-4 rounded-lg bg-paper-2 dark:bg-night-2 border border-line dark:border-night-line flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="w-4 h-4 text-vert" />
                <span className="text-xs font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow">
                  Couverture de Modération du Journal
                </span>
              </div>
              <p className="text-legend font-sans text-ink-3 dark:text-snow-3">
                {report.reviewedCount} événements examinés sur {report.totalLogs} (
                {report.moderationRate}%). {report.flaggedCount} événement(s) signalé(s).
              </p>
            </div>
            <div className="w-full sm:w-48 h-3 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden shrink-0">
              <div
                className="h-full bg-vert rounded-full transition-all duration-500"
                style={{ width: `${report.moderationRate}%` }}
              />
            </div>
          </div>

          {/* Generated Report Narrative Card */}
          <div className="p-6 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-line dark:border-night-line">
              <div className="flex items-center gap-2">
                <DocumentTextIcon className="w-5 h-5 text-brand" />
                <h3 className="font-wide font-extrabold uppercase text-sm text-ink dark:text-snow">
                  Compte-Rendu d&apos;Audit Officiel
                </h3>
              </div>
              <span className="text-xs font-narrow tabular-nums text-ink-3 dark:text-snow-3">
                Prêt pour inclusion au PV de réunion
              </span>
            </div>

            {/* Narrative Prose Display */}
            <div className="prose dark:prose-invert max-w-none text-xs text-ink dark:text-snow leading-relaxed whitespace-pre-wrap font-sans">
              {narrativeSummary}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
