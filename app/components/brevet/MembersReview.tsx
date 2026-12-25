'use client';

import React from 'react';
import { MISSIONS } from '@/app/lib/brevet/missions';
import { bankOf } from '@/app/lib/brevet/review';
import { Review } from './Review';

const BANK = bankOf(MISSIONS);

export function MembersReview(): React.ReactElement {
  return <Review bank={BANK} />;
}
