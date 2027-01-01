import React from 'react';
import Link from 'next/link';
import { KeyIcon } from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import type { BlockedMember } from '@/app/lib/auth/blocked-access';
import { cn } from '@/app/utils/cn';
import { pluralize } from '@/app/utils/format';
import AdminSection from '../../AdminSection';
import { adminLedgerClass } from '../../admin-ui';
import { formatShortTime } from './short-time';

/** « 2 liens demandés · 3 mots de passe refusés · dernier essai le 1 janv., 10:32 » */
function triesLine(member: BlockedMember): string {
  return [
    member.requests > 0 && pluralize(member.requests, 'lien demandé', 'liens demandés'),
    member.failures > 0 && pluralize(member.failures, 'connexion refusée', 'connexions refusées'),
    `dernier essai le ${formatShortTime(member.lastTryAt)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Members who tried to sign in and never got in, with the page that gives them a password. */
export default function BlockedAccessSection({ members }: { members: BlockedMember[] }): React.ReactElement {
  return (
    <AdminSection
      id="blocked-access"
      title="Bloqués à la connexion"
      description="Ils ont demandé un accès ou essayé de se connecter, sans y arriver. Un message ou un mot de passe de votre part suffit."
      aside={
        <Badge variant="warning" size="sm">
          {pluralize(members.length, 'membre', 'membres')}
        </Badge>
      }
    >
      <ul className={cn(adminLedgerClass, 'text-xs')}>
        {members.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink dark:text-snow">{member.name}</p>
              <p className="tabular-nums text-ink-3 dark:text-snow-3">{triesLine(member)}</p>
            </div>
            <Link
              href={`/admin/members/${member.id}/reset-password`}
              aria-label={`Donner un mot de passe à ${member.name}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <KeyIcon className="size-4" aria-hidden="true" />
              Donner un mot de passe
            </Link>
          </li>
        ))}
      </ul>
    </AdminSection>
  );
}
