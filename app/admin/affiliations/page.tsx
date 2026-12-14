import React from 'react';
import type { Metadata } from 'next';
import { getAffiliationConfig, getAffiliationRequests } from '@/app/lib/firebase/affiliation';
import AffiliationsInbox from './components/AffiliationsInbox';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Affiliations | Administration CC Blanmont',
  description: 'Bulletins d’affiliation reçus, confirmation du total, paiement et création des membres.',
};

export default async function AdminAffiliationsPage(): Promise<React.ReactElement> {
  const [requests, config] = await Promise.all([getAffiliationRequests(), getAffiliationConfig()]);
  return <AffiliationsInbox initialRequests={requests} season={config.season} open={config.open} />;
}
