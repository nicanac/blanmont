import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

export default function AnneeLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement de la saison…" />;
}
