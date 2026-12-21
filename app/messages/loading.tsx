import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

export default function MessagesLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement des messages…" />;
}
