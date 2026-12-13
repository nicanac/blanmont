import React from 'react';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { votesWord, type RideKudosResult as Result } from '@/app/lib/ride-kudos';

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

/**
 * The rider(s) of the day of a ride: name, votes, the reasons the peloton gave and their
 * notes (anonymous). Several riders on a tie. No hooks: renders on the server (home) and in
 * the calendar drawer alike.
 */
export function RideKudosResult({
  result,
  headingLevel = 3,
}: {
  result: Result;
  /** Level of the rider's name heading in the surrounding outline. */
  headingLevel?: 2 | 3 | 4;
}): React.ReactElement {
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  const tie = result.winners.length > 1;

  return (
    <div className="text-sm">
      <p className={label}>
        Coureur{tie ? 's' : ''} du jour{tie ? ' · ex æquo' : ''}
        <span className="font-normal normal-case tracking-normal">
          {' '}
          · {result.voters} votant{result.voters > 1 ? 's' : ''}
        </span>
      </p>

      <ul className="mt-2 space-y-3">
        {result.winners.map((w) => (
          <li key={w.memberId} className="flex gap-3">
            <MemberAvatar
              name={w.name}
              photoUrl={w.photoUrl}
              width={96}
              sizes="44px"
              className="size-11 text-sm"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <Heading className="font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow">
                  {w.name}
                </Heading>
                <span className="text-[13px] tabular-nums text-ink-3 dark:text-snow-3">
                  {votesWord(w.votes)}
                </span>
              </div>

              {w.reasons.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Raisons données">
                  {w.reasons.map((r) => (
                    <li
                      key={r.id}
                      className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink dark:border-night-line dark:bg-night-2 dark:text-snow"
                    >
                      {r.label}
                      {r.count > 1 && (
                        <span className="tabular-nums text-ink-3 dark:text-snow-3">×{r.count}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {w.notes.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {w.notes.map((note, i) => (
                    <li
                      key={i}
                      className="border-l border-line-strong pl-3 text-pretty text-ink-2 dark:border-night-line-strong dark:text-snow-2"
                    >
                      « {note} »
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
