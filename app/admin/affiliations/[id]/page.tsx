import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAffiliationConfig, getAffiliationRequest } from '@/app/lib/firebase/affiliation';
import AffiliationRequestDetail from '../components/AffiliationRequestDetail';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Demande d’affiliation | Administration CC Blanmont',
};

export default async function AffiliationRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) notFound();
  const [request, config] = await Promise.all([getAffiliationRequest(id), getAffiliationConfig()]);
  if (!request) notFound();
  return <AffiliationRequestDetail initialRequest={request} config={config} />;
}
