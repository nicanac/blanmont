import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

export default function LeaderboardLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement du Carré Vert…" />;
}
