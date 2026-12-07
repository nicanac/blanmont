import React from 'react';
import { ArrowUpRightIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import type { Member } from '@/app/types';
import { directorySection, orderedRoleLabels } from '../lib/directory';
import MemberPortrait from './MemberPortrait';

/**
 * How a member is printed on /members:
 * - `feature`: the large plate that opens the bureau (the président);
 * - `bureau`: a horizontal plate beside it (portrait left, caption right);
 * - `plate`: a portrait plate with its caption underneath (road captains);
 * - `row`: one line of the index (the other posts).
 */
export type MemberCardVariant = 'feature' | 'bureau' | 'plate' | 'row';

interface MemberCardProps {
  member: Member;
  variant?: MemberCardVariant;
  /** Extra classes on the list item (choreography: `reveal`, `reveal-slide`…). */
  className?: string;
}

/** Strava profile of a member, when they gave one. */
function StravaLink({ stravaId, name }: { stravaId: string; name: string }): React.ReactElement {
  return (
    <a
      href={`https://www.strava.com/athletes/${stravaId}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-6 items-center gap-1 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-2 underline decoration-line underline-offset-4 transition-colors duration-150 hover:text-brand hover:decoration-brand dark:text-snow-2 dark:decoration-night-line dark:hover:text-brand-soft"
    >
      Strava
      <ArrowUpRightIcon className="size-3" aria-hidden="true" />
      <span className="sr-only">: profil de {name} (nouvel onglet)</span>
    </a>
  );
}

/** First role in route red (the post), the others as plain text after it. */
function RoleLine({
  roles,
  className,
}: {
  roles: string[];
  className?: string;
}): React.ReactElement | null {
  if (roles.length === 0) return null;
  const [post, ...others] = roles;
  return (
    <p
      className={cn(
        'font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3',
        className
      )}
    >
      <span className="text-brand-strong dark:text-brand-soft">{post}</span>
      {others.map((role) => (
        <React.Fragment key={role}>
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, </span>
          <span>{role}</span>
        </React.Fragment>
      ))}
    </p>
  );
}

export default function MemberCard({
  member,
  variant = 'plate',
  className,
}: MemberCardProps): React.ReactElement {
  const roles = orderedRoleLabels(member.role, directorySection(member));
  const bio = member.bio?.trim();

  if (variant === 'feature') {
    const [post, ...others] = roles;
    return (
      <li className={cn('group flex flex-col', className)}>
        <MemberPortrait
          member={member}
          sizes="(min-width: 1024px) 34rem, 100vw"
          className="aspect-[4/5] w-full"
          priority
        />
        <div className="mt-5 border-t-2 border-ink pt-4 dark:border-snow-2">
          {post && (
            <p className="font-narrow text-sm font-bold uppercase tracking-[0.12em] text-brand-strong dark:text-brand-soft">
              {post}
            </p>
          )}
          <h3 className="mt-1 text-balance font-wide text-[clamp(1.75rem,3.4vw,2.75rem)] font-extrabold uppercase leading-[0.94] text-ink dark:text-snow">
            {member.name}
          </h3>
          {bio && (
            <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">{bio}</p>
          )}
          {(others.length > 0 || member.stravaId) && (
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 dark:border-night-line">
              {others.length > 0 && (
                <div>
                  <dt className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                    Aussi
                  </dt>
                  <dd className="mt-1 font-semiwide text-sm font-bold text-ink dark:text-snow">
                    {others.join(', ')}
                  </dd>
                </div>
              )}
              {member.stravaId && (
                <div>
                  <dt className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                    Profil
                  </dt>
                  <dd className="mt-1">
                    <StravaLink stravaId={member.stravaId} name={member.name} />
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </li>
    );
  }

  if (variant === 'bureau') {
    return (
      <li
        className={cn(
          'group grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-t border-line pt-4 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-6 xl:grid-cols-[11rem_minmax(0,1fr)] dark:border-night-line',
          className
        )}
      >
        <MemberPortrait
          member={member}
          sizes="(min-width: 1280px) 11rem, (min-width: 640px) 9.5rem, 7rem"
          className="aspect-[4/5] w-full"
        />
        <div className="flex min-w-0 flex-col py-1">
          <RoleLine roles={roles} />
          <h3 className="mt-1.5 text-balance font-semiwide text-xl font-extrabold uppercase leading-tight text-ink sm:text-2xl dark:text-snow">
            {member.name}
          </h3>
          {bio && (
            <p className="mt-2 line-clamp-3 max-w-[48ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              {bio}
            </p>
          )}
          {member.stravaId && (
            <div className="mt-auto pt-3">
              <StravaLink stravaId={member.stravaId} name={member.name} />
            </div>
          )}
        </div>
      </li>
    );
  }

  if (variant === 'row') {
    return (
      <li
        className={cn(
          'group grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 border-b border-line py-4 sm:grid-cols-[4rem_minmax(0,1fr)_auto] dark:border-night-line',
          className
        )}
      >
        <MemberPortrait
          member={member}
          rendition="pass"
          sizes="4rem"
          monogram="sm"
          className="row-span-2 aspect-square w-full sm:row-span-1"
        />
        <div className="min-w-0">
          <h3 className="break-words font-semiwide text-lg font-extrabold uppercase leading-tight text-ink transition-colors duration-150 group-hover:text-brand-strong dark:text-snow dark:group-hover:text-brand-soft">
            {member.name}
          </h3>
          <RoleLine roles={roles} className="mt-1" />
        </div>
        {member.stravaId && (
          <div className="col-start-2 sm:col-start-auto">
            <StravaLink stravaId={member.stravaId} name={member.name} />
          </div>
        )}
      </li>
    );
  }

  return (
    <li className={cn('group flex flex-col', className)}>
      <MemberPortrait
        member={member}
        sizes="(min-width: 1024px) 24rem, 50vw"
        className="aspect-[4/5] w-full"
      />
      <div className="mt-4 flex flex-1 flex-col">
        <h3 className="text-balance break-words font-semiwide text-base font-extrabold uppercase leading-tight text-ink sm:text-xl dark:text-snow">
          {member.name}
        </h3>
        <RoleLine roles={roles} className="mt-1.5" />
        {bio && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{bio}</p>
        )}
        {member.stravaId && (
          <div className="mt-3">
            <StravaLink stravaId={member.stravaId} name={member.name} />
          </div>
        )}
      </div>
    </li>
  );
}
