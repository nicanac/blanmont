'use client';

import React, { useMemo } from 'react';
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import { bankOf } from '@/app/lib/brevet/review';
import { COMMITTEE_MISSIONS } from '@/app/lib/comite/missions';
import { CourseKitProvider } from '../course-kit';
import { Review } from '../Review';
import { committeeKit } from './kit';

const BANK = bankOf(COMMITTEE_MISSIONS);

/** « La révision du matin » of the officers. */
export function CommitteeReview({ access }: { access: MyAdminAccess }): React.ReactElement {
  const kit = useMemo(() => committeeKit(access), [access]);
  return (
    <CourseKitProvider value={kit}>
      <Review course="committee" bank={BANK} />
    </CourseKitProvider>
  );
}
