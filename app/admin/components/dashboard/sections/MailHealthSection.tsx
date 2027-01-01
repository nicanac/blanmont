import React from 'react';
import Link from 'next/link';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import { ROUTES } from '@/app/constants/routes';
import { cn } from '@/app/utils/cn';
import { pluralize } from '@/app/utils/format';
import type { DashboardMailHealth } from '../../../lib/dashboard-data';
import AdminSection from '../../AdminSection';
import { adminLedgerClass } from '../../admin-ui';
import { formatShortTime } from './short-time';

type Lost = DashboardMailHealth['lost'][number];

/** What was lost, and for whom. */
function lostTitle(mail: Lost): string {
  if (mail.kind === 'password') return `Mot de passe de ${mail.member?.name ?? mail.ref}`;
  return mail.missed.length > 0
    ? `Carré Vert à vérifier : non reçu par ${mail.missed.join(', ')}`
    : 'Carré Vert à vérifier : reçu par personne';
}

/** The page that repairs it: a password given by hand, or « Renvoyer la liste ». */
function repair(mail: Lost): { href: string; label: string } | null {
  if (mail.kind === 'ride-end') return { href: ROUTES.ADMIN.POINTAGE_EXPRESS, label: 'Renvoyer la liste' };
  return mail.member ? { href: `/admin/members/${mail.member.id}/reset-password`, label: 'Donner un mot de passe' } : null;
}

/** E-mails nobody could send, those another service had to send, and the day's count near the limit. */
export default function MailHealthSection({ health }: { health: DashboardMailHealth }): React.ReactElement {
  const { lost, rescued, today, limit, nearLimit } = health;
  const notes = [
    rescued > 0 &&
      `${pluralize(rescued, 'e-mail est parti', 'e-mails sont partis')} par un autre service ces 14 derniers jours : le service principal a refusé l’envoi.`,
    nearLimit && `${pluralize(today, 'message', 'messages')} aujourd’hui, pour une limite de ${limit} par jour.`,
  ].filter((note): note is string => Boolean(note));

  return (
    <AdminSection
      id="mail-health"
      title="E-mails du site"
      description={
        lost.length > 0
          ? 'Ces e-mails ne sont pas partis. Chaque bouton ouvre la page qui règle le problème.'
          : 'Tous les e-mails sont partis.'
      }
      aside={
        lost.length > 0 ? (
          <Badge variant="danger" size="sm">
            {pluralize(lost.length, 'non parti', 'non partis')}
          </Badge>
        ) : undefined
      }
    >
      {lost.length > 0 && (
        <ul className={cn(adminLedgerClass, 'text-xs')}>
          {lost.map((mail) => {
            const fix = repair(mail);
            return (
              <li key={`${mail.kind}-${mail.ref}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-ink dark:text-snow">{lostTitle(mail)}</p>
                  <p className="tabular-nums text-ink-3 dark:text-snow-3">Dernier essai le {formatShortTime(mail.at)}</p>
                </div>
                {fix && (
                  <Link href={fix.href} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                    {fix.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {notes.map((note) => (
        <p key={note} className="py-2 text-xs tabular-nums text-ink-2 dark:text-snow-2">
          {note}
        </p>
      ))}
    </AdminSection>
  );
}
