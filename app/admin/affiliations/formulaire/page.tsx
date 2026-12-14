import React from 'react';
import type { Metadata } from 'next';
import { getAffiliationConfig } from '@/app/lib/firebase/affiliation';
import AffiliationConfigForm from '../components/AffiliationConfigForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Formulaire d’affiliation | Administration CC Blanmont',
  description: 'Saison, champs, tarifs, maillot, paiement et questions du bulletin d’affiliation public.',
};

export default async function AffiliationFormSettingsPage(): Promise<React.ReactElement> {
  const config = await getAffiliationConfig();
  return <AffiliationConfigForm initialConfig={config} />;
}
