import React from 'react';
import { notFound } from 'next/navigation';
import { getWeekendPollById, getPollResponses } from '@/app/lib/firebase';
import Badge from '@/app/components/ui/Badge';
import AdminSubpageHeader from '../../components/AdminSubpageHeader';
import PollWhatsAppExport from './components/PollWhatsAppExport';
import { humanizePollTitle } from '@/app/components/home/homeData';
import { formatDateShort, formatDateTimeShort } from '@/app/utils/format';
import GroupName from '@/app/components/shared/GroupName';
import AdminDeletePollButton from './components/AdminDeletePollButton';
import PollResponsesTable from './components/PollResponsesTable';
import { POLL_SLOTS, offeredPollSlots, responseSlots, tallySlots } from '@/app/lib/poll-slots';
import SlotGroupHeatGrid from '@/app/features/sondage/components/SlotGroupHeatGrid';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import { CYCLING_GROUPS, PACE_GROUPS, type PaceGroupCode } from '@/app/constants/cycling';
import { cn } from '@/app/utils/cn';
import AdminSection from '../../components/AdminSection';
import { adminEyebrowClass, adminInsetClass, adminLedgerClass } from '../../components/admin-ui';

export const metadata = { title: 'Résultats du sondage · Admin' };

/** The weekend groups in the dashboard order. */
const GROUP_CODES: readonly PaceGroupCode[] = CYCLING_GROUPS;

export const dynamic = 'force-dynamic';

interface AdminPollDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminPollDetailPage({ params }: AdminPollDetailPageProps): Promise<React.ReactElement> {
  const { id } = await params;
  const [poll, responses] = await Promise.all([
    getWeekendPollById(id),
    getPollResponses(id),
  ]);

  if (!poll) {
    notFound();
  }

  const tally = tallySlots(responses);
  const activeAttendees = responses.filter((r) => responseSlots(r).length > 0);

  const groupCounts: Record<string, number> = {
    'Groupe A': 0,
    'Groupe B': 0,
    'Groupe BC': 0,
    'Groupe C': 0,
    'Groupe VTT': 0,
    'Groupe Gravel': 0,
    'Autre': 0,
  };

  activeAttendees.forEach((r) => {
    if (r.groupChoice && groupCounts[r.groupChoice] !== undefined) {
      groupCounts[r.groupChoice]++;
    } else {
      groupCounts['Autre']++;
    }
  });

  const maxGroupCount = Math.max(...GROUP_CODES.map((code) => groupCounts[`Groupe ${code}`] || 0), 1);
  const tallyRows = [
    ...POLL_SLOTS.map((slot) => ({ key: slot.id, label: slot.label, value: tally.bySlot[slot.id], tone: 'text-ink dark:text-snow' })),
    { key: 'present', label: 'Total présents', value: activeAttendees.length, tone: 'text-vert-strong dark:text-vert-vif' },
    { key: 'absent', label: 'Absents', value: tally.absent, tone: 'text-ink-3 dark:text-snow-3' },
  ];

  return (
    <div className="space-y-6 pb-16">
      <AdminSubpageHeader
        backHref="/admin/sondages"
        backLabel="Retour à la liste des sondages"
        title={humanizePollTitle(poll.title)}
        chips={
          <>
            <Badge size="sm" variant={poll.status === 'active' ? 'success' : poll.status === 'draft' ? 'warning' : 'paper'}>
              {poll.status === 'active' ? 'Sondage actif' : poll.status === 'draft' ? 'Brouillon' : 'Clôturé'}
            </Badge>
            <span className="font-narrow text-xs font-bold uppercase tracking-wider tabular-nums text-ink-3 dark:text-snow-3">
              Week-end du {formatDateShort(poll.weekendIsoDate)}
            </span>
          </>
        }
        actions={[
          { label: 'Vue publique', href: '/sondage', external: true, variant: 'secondary' },
          { label: 'Modifier', href: `/admin/sondages/${poll.id}/edit`, variant: 'secondary' },
        ]}
        rightExtra={<AdminDeletePollButton pollId={poll.id} />}
      />

      {/* Dashboard split: the peloton on the left, the WhatsApp summary and the poll questions beside it. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <AdminSection
          tone="band"
          title="Présences du week-end"
          aside={<span className={cn(adminEyebrowClass, 'tabular-nums')}>{responses.length} réponses</span>}
          className="lg:col-span-8"
        >
          {/* Tally as one figures strip (label over figure), like the dashboard logistics strip. */}
          <dl className={cn(adminInsetClass, 'grid grid-cols-2 gap-x-4 gap-y-3 p-3.5 text-xs sm:grid-cols-5')}>
            {tallyRows.map((row) => (
              <div key={row.key} className="min-w-0">
                <dt className={adminEyebrowClass}>{row.label}</dt>
                <dd className={cn('font-semiwide text-xl font-bold tabular-nums', row.tone)}>{row.value}</dd>
              </div>
            ))}
          </dl>

          <h3 className={cn(adminEyebrowClass, 'mb-2 mt-5')}>
            Répartition par groupe ({activeAttendees.length} cycliste{activeAttendees.length > 1 ? 's' : ''})
          </h3>
          <ul className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
            {GROUP_CODES.map((code) => {
              const count = groupCounts[`Groupe ${code}`] || 0;
              const pct = Math.round((count / maxGroupCount) * 100);
              return (
                <li
                  key={code}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 sm:grid-cols-[auto_9rem_5.5rem_1fr_3rem]"
                >
                  <RoadSwatch group={code} />
                  <span className="truncate font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow">
                    <GroupName code={code} variant="full" />
                  </span>
                  <span className="hidden font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3 sm:inline">
                    {PACE_GROUPS.find((g) => g.id === code)?.speed ?? ''}
                  </span>
                  <span
                    className="relative hidden h-2.5 border border-ink/70 bg-paper dark:border-snow-3 dark:bg-night sm:block"
                    aria-hidden="true"
                  >
                    <span
                      className={cn('absolute inset-y-0 left-0 w-(--w)', code === 'A' ? 'bg-brand' : 'bg-ink dark:bg-snow-2')}
                      style={{ '--w': `${pct}%` } as React.CSSProperties}
                    />
                  </span>
                  <span className="text-right font-narrow text-base font-extrabold tabular-nums text-ink dark:text-snow">
                    {count}
                  </span>
                </li>
              );
            })}
            {groupCounts['Autre'] > 0 && (
              <li className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">Sans groupe</span>
                <span className="font-narrow text-base font-extrabold tabular-nums text-ink dark:text-snow">
                  {groupCounts['Autre']}
                </span>
              </li>
            )}
          </ul>

          <SlotGroupHeatGrid
            responses={responses}
            slots={offeredPollSlots(poll.weekendIsoDate, tally.bySlot)}
            headingId="admin-sondage-heatgrid"
            headingLevel={3}
            className="mt-5"
          />
        </AdminSection>

        <div className="space-y-6 lg:col-span-4">
          <PollWhatsAppExport poll={poll} responses={responses} />

          {/* Custom questions (e.g. distances): one card each, option · count. */}
          {poll.customQuestions?.map((q) => {
            const counts: Record<string, number> = {};
            q.options.forEach((opt) => (counts[opt] = 0));
            responses.forEach((r) => {
              const ans = r.customAnswers?.[q.id];
              if (!ans) return;
              if (Array.isArray(ans)) {
                ans.forEach((a) => {
                  counts[a] = (counts[a] || 0) + 1;
                });
              } else {
                counts[ans] = (counts[ans] || 0) + 1;
              }
            });

            return (
              <AdminSection key={q.id} tone="card" title={q.title}>
                <ul className={adminLedgerClass}>
                  {q.options.map((opt) => (
                    <li key={opt} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <span className="min-w-0 truncate text-ink dark:text-snow">{opt}</span>
                      <span className="font-semiwide font-bold tabular-nums text-ink dark:text-snow">{counts[opt] || 0}</span>
                    </li>
                  ))}
                </ul>
              </AdminSection>
            );
          })}
        </div>
      </div>

      <AdminSection
        tone="band"
        flush
        title="Toutes les réponses"
        aside={<span className={cn(adminEyebrowClass, 'tabular-nums')}>{responses.length} réponses</span>}
      >
        {responses.length === 0 ? (
          <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">
            Aucun membre n&apos;a encore répondu à ce sondage.{' '}
            <a
              href="/sondage"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
            >
              Ouvrir la page publique
            </a>
          </p>
        ) : (
          <PollResponsesTable
            pollId={poll.id}
            responses={responses.map((r) => ({
              ...r,
              dateLabel: r.updatedAt ? formatDateTimeShort(r.updatedAt) : '—',
            }))}
          />
        )}
      </AdminSection>
    </div>
  );
}
