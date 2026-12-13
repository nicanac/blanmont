import React from 'react';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { votesWord } from '@/app/lib/ride-kudos';
import { rideDayLabel, type RiderOfTheDayLead as Lead } from '@/app/lib/ride-review';

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

/**
 * One line above the home card's questions (RideReviewStrip `lead`): the rider(s) of the day of
 * the newest ride so far, with photo and votes. The full result (reasons, notes) stays in the
 * « Retours » card once nothing is left to answer, and in the calendar drawer. No hooks: renders
 * on the server and is passed to the client strip as a node.
 */
export function RiderOfTheDayLead({ lead }: { lead: Lead }): React.ReactElement {
  const { winners, voters } = lead.result;
  const tie = winners.length > 1;
  const names = winners.map((w) => w.name).join(' & ');

  return (
    <div className="mb-3 flex items-center gap-3 border-b border-line pb-3 dark:border-night-line">
      <div className="flex shrink-0 -space-x-2" aria-hidden="true">
        {winners.slice(0, 3).map((w) => (
          <MemberAvatar
            key={w.memberId}
            name={w.name}
            photoUrl={w.photoUrl}
            width={72}
            sizes="36px"
            className="size-9 text-xs ring-2 ring-paper dark:ring-night"
          />
        ))}
      </div>
      <div className="min-w-0">
        <p className={label}>
          Coureur{tie ? 's' : ''} du jour · {rideDayLabel(lead.isoDate)}
        </p>
        <p className="mt-0.5 truncate">
          <strong className="font-semiwide font-extrabold text-ink dark:text-snow">{names}</strong>
          <span className="text-[13px] tabular-nums text-ink-3 dark:text-snow-3">
            {' '}
            · {tie ? `${votesWord(winners[0]?.votes ?? 0)} chacun` : votesWord(winners[0]?.votes ?? 0)}
            {voters > 1 ? ` sur ${voters} votants` : ''}
          </span>
        </p>
      </div>
    </div>
  );
}
