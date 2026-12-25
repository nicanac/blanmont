'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useAuthOptional } from '@/app/context/AuthContext';
import { useMyAdminAccess } from '@/app/admin/components/useMyAdminAccess';
import { usePracticeRun } from './PracticeStrip';

const CommitteePractice = dynamic(() => import('./CommitteePractice'), { ssr: false });

/**
 * The red neatline and the coach of a back-office practice. In the root layout, not in the one of the back office:
 * SheetTransition mounts every page anew, the coach has to outlive them. Nothing is loaded outside a practice.
 */
export default function PracticeCoach(): React.ReactElement | null {
  const run = usePracticeRun();
  return run ? <OverTheOffice run={run} /> : null;
}

function OverTheOffice({ run }: { run: string }): React.ReactElement {
  const access = useMyAdminAccess(useAuthOptional()?.user?.id);
  return (
    <>
      <div data-brevet-coach aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] border-[3px] border-brand-vif print:hidden" />
      {access && <CommitteePractice run={run} access={access} />}
    </>
  );
}
