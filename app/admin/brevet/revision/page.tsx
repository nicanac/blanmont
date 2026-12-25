import React from 'react';
import type { Metadata } from 'next';
import { getMyAdminAccessAction } from '@/app/admin/acces/actions';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { adminBandClass } from '@/app/admin/components/admin-ui';
import { CommitteeReview } from '@/app/components/brevet/comite/CommitteeReview';
import { cn } from '@/app/utils/cn';

export const metadata: Metadata = { title: 'La révision du matin · Brevet du comité' };

/** Spaced questions on what the stages taught (docs/brevet.md). */
export default async function CommitteeReviewPage(): Promise<React.ReactElement> {
  return (
    <div className="space-y-6">
      <AdminPageHeader title="La révision du matin" sheet="Brevet du comité" />
      <div className={cn(adminBandClass, 'p-5 sm:p-8')}>
        <CommitteeReview access={await getMyAdminAccessAction()} />
      </div>
    </div>
  );
}
