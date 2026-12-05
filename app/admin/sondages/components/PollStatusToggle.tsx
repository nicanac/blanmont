'use client';

import React, { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateWeekendPollAction } from '@/app/actions';
import { toast } from 'sonner';
import { Select } from '@/app/components/ui/Select';

/** French names of the statuses, for the confirmation toast. */
const STATUS_LABELS: Record<'draft' | 'active' | 'closed', string> = {
  active: 'actif',
  closed: 'clôturé',
  draft: 'brouillon',
};

interface PollStatusToggleProps {
  pollId: string;
  currentStatus: 'draft' | 'active' | 'closed';
}

export default function PollStatusToggle({ pollId, currentStatus }: PollStatusToggleProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleStatusChange = (newStatus: 'draft' | 'active' | 'closed') => {
    startTransition(async () => {
      try {
        await updateWeekendPollAction(pollId, { status: newStatus });
        toast.success(`Statut mis à jour : ${STATUS_LABELS[newStatus]}`);
        router.refresh();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.error(`Erreur : ${msg}`);
      }
    });
  };

  return (
    <Select
      id={`poll-status-toggle-${pollId}`}
      aria-label="Modifier le statut du sondage"
      value={currentStatus}
      onChange={(e) => handleStatusChange(e.target.value as 'draft' | 'active' | 'closed')}
      disabled={isPending}
      className="min-h-11 cursor-pointer rounded-md border border-line bg-white px-2.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-wider text-ink transition-colors duration-150 focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50 dark:border-night-line dark:bg-night-2 dark:text-snow sm:min-h-9"
    >
      <option value="active">Actif (ouvert)</option>
      <option value="closed">Clôturé</option>
      <option value="draft">Brouillon</option>
    </Select>
  );
}
