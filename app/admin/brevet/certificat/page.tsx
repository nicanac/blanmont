import React from 'react';
import type { Metadata } from 'next';
import { getMyAdminAccessAction } from '@/app/admin/acces/actions';
import { CommitteeCertificate } from '@/app/components/brevet/comite/CommitteeCertificate';
import { getSessionUser } from '@/app/lib/auth/session';

export const metadata: Metadata = { title: 'Le diplôme · Brevet du comité' };

/** The diploma of the committee, printed from the browser (docs/brevet.md). */
export default async function CommitteeCertificatePage(): Promise<React.ReactElement> {
  const [session, access] = await Promise.all([getSessionUser(), getMyAdminAccessAction()]);
  return <CommitteeCertificate name={session?.name ?? 'Votre nom'} access={access} />;
}
