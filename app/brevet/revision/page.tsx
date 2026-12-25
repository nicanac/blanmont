import React from 'react';
import type { Metadata } from 'next';
import { MembersReview } from '@/app/components/brevet/MembersReview';
import { SheetHeader } from '@/app/components/carte/SheetHeader';

export const metadata: Metadata = { title: 'La révision du matin · Le Brevet', robots: { index: false, follow: false } };

/** Spaced questions on what the controls taught (docs/brevet.md). */
export default function BrevetReviewPage(): React.ReactElement {
  return (
    <div className="bg-paper pb-16 text-ink dark:bg-night dark:text-snow">
      <SheetHeader title="La révision du matin" sheet="Le Brevet, révision" focus={{ x: 57, y: 43.8 }}>
        <MembersReview />
      </SheetHeader>
    </div>
  );
}
