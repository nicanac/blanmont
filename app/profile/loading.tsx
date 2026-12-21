import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

export default function ProfileLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement du profil…" />;
}
