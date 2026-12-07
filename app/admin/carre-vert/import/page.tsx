import React from 'react';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import SeasonImportClient from './SeasonImportClient';

export const metadata = {
  title: 'Importer une saison | Administration CC Blanmont',
  description: 'Charger une ancienne saison du Carré Vert depuis le tableau des sorties.',
};

export default function ImportSeasonPage(): React.ReactElement {
  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/carre-vert"
        backLabel="Retour au pointage Carré Vert"
        title="Importer une saison"
        description="Reprenez une ancienne saison depuis le tableau des sorties (CSV). Vous vérifiez tout avant l’enregistrement."
      />
      <SeasonImportClient />
    </div>
  );
}
