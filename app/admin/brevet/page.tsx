import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getMyAdminAccessAction } from '@/app/admin/acces/actions';
import { CommitteeHub } from '@/app/components/brevet/comite/CommitteeHub';
import { OfficersProgress } from '@/app/components/brevet/comite/OfficersProgress';
import { getSessionUser } from '@/app/lib/auth/session';
import { objectivesFor } from '@/app/lib/comite/missions/epreuve';

export const metadata: Metadata = { title: 'Le Brevet du comité · Admin' };
export const dynamic = 'force-dynamic';

/** « Le Brevet du comité »: the onboarding of the officers, in the back office itself (docs/brevet.md). */
export default async function CommitteeBrevetPage(): Promise<React.ReactElement> {
  const [session, access] = await Promise.all([getSessionUser(), getMyAdminAccessAction()]);
  return (
    <CommitteeHub access={access} name={session?.name ?? 'Votre nom ici'} objectives={objectivesFor(access).length}>
      {access.isAdmin && (
        <Suspense fallback={null}>
          <OfficersProgress />
        </Suspense>
      )}
    </CommitteeHub>
  );
}
