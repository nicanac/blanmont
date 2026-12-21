import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

export default function MonTableauLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement de votre tableau…" />;
}
