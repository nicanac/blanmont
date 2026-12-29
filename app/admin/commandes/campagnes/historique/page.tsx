import React from 'react';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { readHistoryState } from '@/app/lib/firebase/history-import';
import HistoryImportClient from './HistoryImportClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Reprendre les anciennes commandes · Admin',
  description: 'Recréer sur le site les commandes Gobik passées avant lui.',
};

export default async function HistoryImportPage(): Promise<React.ReactElement> {
  const state = await readHistoryState();
  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/commandes/campagnes"
        backLabel="Retour aux commandes groupées"
        title="Reprendre les anciennes commandes"
        description="Recréez les commandes Gobik passées avant le site, membre par membre. Vous vérifiez tout avant l’enregistrement."
      />
      <HistoryImportClient imported={{ campaigns: state.campaigns.length, orders: state.orders.length }} />
    </div>
  );
}
