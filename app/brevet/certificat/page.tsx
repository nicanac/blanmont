import React from 'react';
import type { Metadata } from 'next';
import { Certificate } from '@/app/components/brevet/Certificate';

export const metadata: Metadata = { title: 'Le diplôme · Le Brevet', robots: { index: false, follow: false } };

/** The diploma of « Le Brevet », printed from the browser (docs/brevet.md). */
export default function BrevetCertificatePage(): React.ReactElement {
  return (
    <div className="bg-paper text-ink dark:bg-night dark:text-snow">
      <Certificate />
    </div>
  );
}
