'use client';

import React, { createContext, useContext } from 'react';
import { useBrevetProgress, type BrevetProgressState } from './use-progress';

const HubContext = createContext<BrevetProgressState | null>(null);

/** One reading of the progress for every block of the hub. */
export function HubProgress({ children }: { children: React.ReactNode }): React.ReactElement {
  return <HubContext.Provider value={useBrevetProgress()}>{children}</HubContext.Provider>;
}

export function useHubProgress(): BrevetProgressState {
  const state = useContext(HubContext);
  if (!state) throw new Error('useHubProgress needs <HubProgress>');
  return state;
}
