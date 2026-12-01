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
import { POLL_SLOTS, responseSlots, tallySlots } from '@/app/lib/poll-slots';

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
    'Autre': 0,
  };

  activeAttendees.forEach((r) => {
    if (r.groupChoice && groupCounts[r.groupChoice] !== undefined) {
      groupCounts[r.groupChoice]++;
    } else {
      groupCounts['Autre']++;
    }
  });

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16">
      <AdminSubpageHeader
        backHref="/admin/sondages"
        backLabel="Retour à la liste des sondages"
        title={humanizePollTitle(poll.title)}
        chips={
          <>
            <Badge variant={poll.status === 'active' ? 'success' : poll.status === 'draft' ? 'warning' : 'paper'}>
              {poll.status === 'active' ? 'Sondage actif' : poll.status === 'draft' ? 'Brouillon' : 'Clôturé'}
            </Badge>
            <span className="text-xs text-ink-3 dark:text-snow-3 tabular-nums">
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

      {/* Metrics & WhatsApp summary card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Stats Grid */}
        <div className="lg:col-span-8 space-y-6">
          {/* Tally as one ruled readout (label · figure), not a row of tiles. */}
          <dl className="grid overflow-hidden rounded-md border border-line bg-paper dark:border-night-line dark:bg-night-2 sm:grid-cols-2 sm:[&>div:nth-child(odd)]:border-r sm:[&>div]:border-line dark:sm:[&>div]:border-night-line">
            {[
              ...POLL_SLOTS.map((slot) => ({ key: slot.id, label: slot.label, value: tally.bySlot[slot.id], tone: 'text-ink dark:text-snow' })),
              { key: 'present', label: 'Total présents', value: activeAttendees.length, tone: 'text-vert-strong dark:text-vert-vif' },
              { key: 'absent', label: 'Absents', value: tally.absent, tone: 'text-ink-3 dark:text-snow-3' },
            ].map((row) => (
              <div key={row.key} className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-3 dark:border-night-line">
                <dt className="text-xs font-medium uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow tabular-nums">{row.label}</dt>
                <dd className={`text-xl font-bold font-narrow tabular-nums ${row.tone}`}>{row.value}</dd>
              </div>
            ))}
          </dl>

          {/* Group breakdown */}
          <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-6 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2 font-narrow tabular-nums">
              Répartition par groupe
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {['Groupe A', 'Groupe B', 'Groupe BC', 'Groupe C', 'Groupe VTT'].map((grp) => (
                <div key={grp} className="rounded-sm border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3">
                  <div className="text-xs font-bold text-ink dark:text-snow">
                    <GroupName code={grp} variant="full" />
                  </div>
                  <div className="text-lg font-extrabold text-ink dark:text-snow font-narrow tabular-nums mt-1">
                    {groupCounts[grp] || 0}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Custom Questions breakdown (e.g. Distances) */}
          {poll.customQuestions && poll.customQuestions.length > 0 && (
            <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-6 space-y-4">
              {poll.customQuestions.map((q) => {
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
                  <div key={q.id} className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2 font-narrow tabular-nums">
                      {q.title}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {q.options.map((opt) => (
                        <div
                          key={opt}
                          className="rounded-sm border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3 flex items-center justify-between"
                        >
                          <span className="text-xs font-semibold text-ink dark:text-snow truncate mr-2">
                            {opt}
                          </span>
                          <span className="rounded-xs bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2 py-0.5 text-xs font-bold text-brand font-narrow tabular-nums">
                            {counts[opt] || 0}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: WhatsApp Summary Card */}
        <div className="lg:col-span-4">
          <PollWhatsAppExport poll={poll} responses={responses} />
        </div>
      </div>

      {/* Responses Table */}
      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 overflow-hidden">
        <div className="px-6 py-4 border-b border-line dark:border-night-line bg-paper-2 dark:bg-night flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink dark:text-snow font-narrow tabular-nums">
            Toutes les réponses ({responses.length})
          </h2>
        </div>

        {responses.length === 0 ? (
          <div className="p-12 text-center text-xs text-ink-3 dark:text-snow-3">
            Aucun membre n&apos;a encore répondu à ce sondage.
          </div>
        ) : (
          <PollResponsesTable
            pollId={poll.id}
            responses={responses.map((r) => ({
              ...r,
              dateLabel: r.updatedAt ? formatDateTimeShort(r.updatedAt) : '—',
            }))}
          />
        )}
      </div>
    </div>
  );
}
