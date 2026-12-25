'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';
import type { PracticeKind } from './PracticeRun';

/** The practice needs the browser (its storage, its address): nothing of it is drawn on the server. */
const PracticeRun = dynamic(() => import('./PracticeRun'), {
  ssr: false,
  loading: () => <HeartbeatLoader label="On gonfle les pneus…" />,
});

export default function BrevetPractice(props: { kind: PracticeKind; id: string }): React.ReactElement {
  return <PracticeRun {...props} />;
}
