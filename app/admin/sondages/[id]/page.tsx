import React from 'react';
import { notFound } from 'next/navigation';
import { getWeekendPollById, getPollResponses } from '@/app/lib/firebase';
import Badge from '@/app/components/ui/Badge';
import AdminSubpageHeader from '../../components/AdminSubpageHeader';
import PollWhatsAppExport from './components/PollWhatsAppExport';
import { humanizePollTitle } from '@/app/components/home/homeData';
import { formatDateShort, formatDateTimeShort, withoutEmoji } from '@/app/utils/format';
import GroupName from '@/app/components/shared/GroupName';
import AdminDeletePollButton from './components/AdminDeletePollButton';
import AdminDeleteResponseButton from './components/AdminDeleteResponseButton';
import { POLL_SLOTS, responseSlots, slotsLabel, tallySlots } from '@/app/lib/poll-slots';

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
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {POLL_SLOTS.map((slot) => (
              <div key={slot.id} className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-4 text-center">
                <div className="text-2xl font-bold text-ink dark:text-snow font-mono tabular-nums">{tally.bySlot[slot.id]}</div>
                <div className="text-xs font-medium text-ink-3 dark:text-snow-3 uppercase tracking-wider mt-0.5 font-mono">
                  {slot.label}
                </div>
              </div>
            ))}
            <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-4 text-center">
              <div className="text-2xl font-bold text-vert dark:text-vert-vif font-mono tabular-nums">{activeAttendees.length}</div>
              <div className="text-xs font-medium text-ink-3 dark:text-snow-3 uppercase tracking-wider mt-0.5 font-mono">
                Total Présents
              </div>
            </div>
            <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-4 text-center">
              <div className="text-2xl font-bold text-ink-3 dark:text-snow-3 font-mono tabular-nums">{tally.absent}</div>
              <div className="text-xs font-medium text-ink-3 dark:text-snow-3 uppercase tracking-wider mt-0.5 font-mono">
                Absents
              </div>
            </div>
          </div>

          {/* Group breakdown */}
          <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-6 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2 font-mono">
              Répartition par groupe
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {['Groupe A', 'Groupe B', 'Groupe BC', 'Groupe C', 'Groupe VTT'].map((grp) => (
                <div key={grp} className="rounded-sm border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3">
                  <div className="text-xs font-bold text-ink dark:text-snow">
                    <GroupName code={grp} variant="full" />
                  </div>
                  <div className="text-lg font-extrabold text-ink dark:text-snow font-mono tabular-nums mt-1">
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
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2 font-mono">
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
                          <span className="rounded-xs bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2 py-0.5 text-xs font-bold text-brand font-mono tabular-nums">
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
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink dark:text-snow font-mono">
            Toutes les réponses ({responses.length})
          </h2>
        </div>

        {responses.length === 0 ? (
          <div className="p-12 text-center text-xs text-ink-3 dark:text-snow-3">
            Aucun membre n&apos;a encore répondu à ce sondage.
          </div>
        ) : (
          <div className="overflow-x-auto table-stack">
            <table className="min-w-full divide-y divide-line dark:divide-night-line text-left text-xs">
              <thead className="bg-paper-2 dark:bg-night text-ink-3 dark:text-snow-3 font-bold font-mono">
                <tr>
                  <th className="px-5 py-3">Membre</th>
                  <th className="px-4 py-3">Disponibilité</th>
                  <th className="px-4 py-3">Groupe</th>
                  <th className="px-4 py-3">Remarques / Réponses</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 w-10 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/40 dark:divide-night-line">
                {responses.map((r) => (
                  <tr key={r.id} className="hover:bg-paper-2/60 dark:hover:bg-night-3/60 transition-colors duration-150">
                    <td className="px-5 py-3.5 font-bold text-ink dark:text-snow">
                      {r.memberName}
                    </td>
                    <td data-label="Disponibilité" className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          responseSlots(r).length === 0
                            ? 'bg-paper-2 dark:bg-night text-ink-3 dark:text-snow-3 border border-line dark:border-night-line'
                            : 'bg-vert/10 text-vert dark:text-vert-vif border border-vert/30'
                        }`}
                      >
                        {slotsLabel(responseSlots(r))}
                      </span>
                    </td>
                    <td data-label="Groupe" className="px-4 py-3.5 font-semibold text-ink-2 dark:text-snow-2">
                      {responseSlots(r).length > 0 && r.groupChoice ? (
                        r.groupChoice === 'Autre' ? (
                          r.groupChoice
                        ) : (
                          <>
                            <GroupName code={r.groupChoice} variant="full" />
                            {r.groupVariant === 'plus' ? '+' : r.groupVariant === 'moins' ? '−' : ''}
                          </>
                        )
                      ) : '—'}
                    </td>
                    <td data-label="Remarques / Réponses" className="px-4 py-3.5 text-ink-2 dark:text-snow-3 max-w-sm">
                      {r.customAnswers && Object.keys(r.customAnswers).length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-1">
                          {Object.values(r.customAnswers).map((ans, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center rounded-xs bg-ambre/10 border border-ambre/30 px-2 py-0.5 text-xs font-semibold text-ambre-ink dark:text-ambre font-mono"
                            >
                              {withoutEmoji(Array.isArray(ans) ? ans.join(', ') : String(ans))}
                            </span>
                          ))}
                        </div>
                      )}
                      {r.comment ? (
                        <span className="italic text-ink-2 dark:text-snow-2 block">« {r.comment} »</span>
                      ) : (
                        (!r.customAnswers || Object.keys(r.customAnswers).length === 0) && '—'
                      )}
                    </td>
                    <td data-label="Date" className="px-4 py-3.5 text-ink-3 dark:text-snow-3 font-mono text-xs tabular-nums">
                      {r.updatedAt ? formatDateTimeShort(r.updatedAt) : '—'}
                    </td>
                    <td data-label="Action" className="px-4 py-3.5 text-center">
                      <AdminDeleteResponseButton pollId={poll.id} memberId={r.memberId} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
