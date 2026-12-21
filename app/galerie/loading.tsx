import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

export default function GalerieLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement de la galerie…" />;
}
