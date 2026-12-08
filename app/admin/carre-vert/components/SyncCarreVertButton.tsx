'use client';

import React, { useState } from 'react';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import Tooltip from '@/app/components/ui/Tooltip';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';

export default function SyncCarreVertButton(): React.ReactElement {
  const [isSyncing, setIsSyncing] = useState(false);
  const router = useRouter();

  const handleSync = async (): Promise<void> => {
    setIsSyncing(true);

    try {
      const response = await fetch('/api/admin/import-csv', { method: 'POST' });
      const data = await response.json();

      if (response.ok && data.success) {
        const stats = data.stats;
        const countMsg = stats
          ? `${stats.eventsProcessed ?? 0} sorties traitées, ${stats.membersUpdated ?? 0} membres mis à jour`
          : 'Données synchronisées avec succès';
        toast.success(`Synchronisation réussie (${countMsg})`);
        router.refresh();
      } else {
        toast.error(data.error || 'Erreur lors de la synchronisation avec le Google Sheet.');
      }
    } catch (error) {
      console.error('Error syncing Carré Vert:', error);
      toast.error(
        error instanceof Error
          ? error.message
          : 'Erreur de connexion lors de la synchronisation.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <Tooltip
      content="Synchroniser les présences et le classement Carré Vert depuis le Google Sheet 2026"
      badge="Google Sheet"
      side="top"
      followPointer
    >
      <button
        id="carre-vert-sync-btn"
        type="button"
        onClick={handleSync}
        disabled={isSyncing}
        className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'shrink-0 disabled:cursor-not-allowed disabled:opacity-50')}
        title="Synchroniser les présences et le classement Carré Vert depuis le Google Sheet 2026"
      >
        <ArrowPathIcon
          className={`h-4 w-4 text-brand ${isSyncing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{isSyncing ? 'Synchronisation…' : 'Synchroniser Google Sheet'}</span>
      </button>
    </Tooltip>
  );
}
