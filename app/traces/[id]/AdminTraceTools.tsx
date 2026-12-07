'use client';

import Link from 'next/link';
import { PencilSquareIcon } from '@heroicons/react/24/outline';
import { useAuth } from '@/app/context/AuthContext';
import { useMyAdminAccess } from '@/app/admin/components/useMyAdminAccess';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';

interface AdminTraceToolsProps {
  traceId: string;
}

/**
 * Back-office shortcuts on a route sheet. Rendered for full admins and delegated
 * `traces` section officers (#309): the page itself is static, so the check uses the
 * client session; the server actions check section access again.
 */
export default function AdminTraceTools({ traceId }: AdminTraceToolsProps): React.ReactElement | null {
  const { user, isAdmin } = useAuth();
  const access = useMyAdminAccess(isAdmin ? null : user?.id);
  const canManageTraces = Boolean(isAdmin || access?.sections.includes('traces'));
  if (!canManageTraces) return null;

  return (
    <section
      aria-labelledby="trace-admin-titre"
      className="space-y-4 rounded-md border border-dashed border-line-strong bg-paper-2 p-5 dark:border-night-line-strong dark:bg-night-3"
    >
      <h2 id="trace-admin-titre" className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-2 dark:text-snow-2">
        Outils administrateur
      </h2>

      <Link href={`/admin/traces/${traceId}/edit`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full')}>
        <PencilSquareIcon className="size-4" aria-hidden="true" />
        Modifier le parcours
      </Link>
    </section>
  );
}