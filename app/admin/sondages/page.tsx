import React from 'react';
import Link from 'next/link';
import { getAllWeekendPolls, getPollResponses } from '@/app/lib/firebase/polls';
import Badge, { type BadgeVariant } from '@/app/components/ui/Badge';
import PollStatusToggle from './components/PollStatusToggle';
import SondagesHeader from './components/SondagesHeader';
import AdminSection from '../components/AdminSection';
import {
  adminEyebrowClass,
  adminLedgerClass,
  adminQuietLinkClass,
  adminTextLinkClass,
} from '../components/admin-ui';
import { isAbsent } from '@/app/lib/poll-slots';
import { humanizePollTitle } from '@/app/components/home/homeData';
import { formatDateWeekday, pluralize } from '@/app/utils/format';

export const metadata = { title: 'Sondages Week-end · Admin' };

export const dynamic = 'force-dynamic';

const STATUS: Record<'active' | 'draft' | 'closed', { label: string; variant: BadgeVariant }> = {
  active: { label: 'En cours', variant: 'success' },
  draft: { label: 'Brouillon', variant: 'warning' },
  closed: { label: 'Clôturé', variant: 'paper' },
};

/**
 * /admin/sondages: every weekend poll as a ledger (weekend date, title and figures, status, open
 * or edit), the poll in progress and the schedule in the command bar.
 */
export default async function AdminSondagesPage(): Promise<React.ReactElement> {
  const polls = await getAllWeekendPolls();

  const pollsWithCounts = await Promise.all(
    polls.map(async (p) => {
      const responses = await getPollResponses(p.id);
      return {
        ...p,
        responseCount: responses.length,
        attendeeCount: responses.filter((r) => !isAbsent(r)).length,
      };
    })
  );

  const activePoll = pollsWithCounts.find((p) => p.status === 'active');

  return (
    <div className="space-y-6">
      <SondagesHeader
        sessionCount={polls.length}
        activePoll={
          activePoll
            ? {
                title: humanizePollTitle(activePoll.title),
                attendeeCount: activePoll.attendeeCount,
              }
            : null
        }
      />

      <AdminSection
        id="sondages-list-section"
        tone="band"
        title="Historique des sondages"
        aside={
          <span className={adminEyebrowClass}>{pluralize(pollsWithCounts.length, 'session')}</span>
        }
      >
        {pollsWithCounts.length === 0 ? (
          <p className="py-2 text-xs text-ink-3 dark:text-snow-3">
            Aucun sondage de week-end enregistré.{' '}
            <Link
              href="/admin/sondages/new"
              className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
            >
              Créer le premier sondage
            </Link>{' '}
            ou{' '}
            <a
              href="/sondage"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
            >
              voir la page publique
            </a>
            .
          </p>
        ) : (
          <ol className={adminLedgerClass}>
            {pollsWithCounts.map((p) => {
              const title = humanizePollTitle(p.title);
              const status = STATUS[p.status] ?? STATUS.closed;
              return (
                <li
                  key={p.id}
                  className="grid grid-cols-1 items-center gap-x-4 gap-y-2 py-3 text-xs sm:grid-cols-[8.5rem_minmax(0,1fr)_auto]"
                >
                  <span className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2">
                    {formatDateWeekday(p.weekendIsoDate)}
                  </span>

                  <div className="min-w-0 space-y-0.5">
                    <p className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/sondages/${p.id}`}
                        className="min-w-0 truncate font-bold text-ink hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft"
                      >
                        {title}
                      </Link>
                      <Badge variant={status.variant} size="sm">
                        {status.label}
                      </Badge>
                    </p>
                    <p className="tabular-nums text-ink-3 dark:text-snow-3">
                      <strong className="font-bold text-ink dark:text-snow">
                        {p.attendeeCount}
                      </strong>{' '}
                      {p.attendeeCount > 1 ? 'participants déclarés' : 'participant déclaré'} ·{' '}
                      {pluralize(p.responseCount, 'réponse')} au total
                      {p.customQuestions && p.customQuestions.length > 0 && (
                        <> · {pluralize(p.customQuestions.length, 'question')} QCM</>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <PollStatusToggle pollId={p.id} currentStatus={p.status} />
                    <Link
                      href={`/admin/sondages/${p.id}`}
                      aria-label={`Réponses de « ${title} »`}
                      className={adminTextLinkClass}
                    >
                      Réponses
                    </Link>
                    <Link
                      href={`/admin/sondages/${p.id}/edit`}
                      aria-label={`Modifier les paramètres de « ${title} »`}
                      className={adminQuietLinkClass}
                    >
                      Modifier
                    </Link>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </AdminSection>
    </div>
  );
}
