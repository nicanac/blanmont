'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { resetDashboardLayoutAction, saveDashboardLayoutAction } from '../../dashboard-actions';
import {
  defaultDashboardLayout,
  layoutsEqual,
  normalizeDashboardLayout,
  type DashboardLayout,
} from '../../lib/dashboard-layout';
import type { QuickActionContext } from '../../lib/dashboard-actions-catalog';

/** Copy on this device, so a layout survives when the database is not reachable (and in mock mode). */
const STORAGE_KEY = 'cc_admin_dashboard_layout';
const SAVE_DELAY_MS = 600;

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'local';

interface DashboardLayoutContextValue {
  layout: DashboardLayout;
  setLayout: (next: DashboardLayout | ((prev: DashboardLayout) => DashboardLayout)) => void;
  editing: boolean;
  setEditing: (editing: boolean) => void;
  saveStatus: SaveStatus;
  /** Says one thing in the page's status region (a move, an addition…). */
  announce: (message: string) => void;
  actionContext: QuickActionContext;
}

const DashboardLayoutContext = createContext<DashboardLayoutContextValue | null>(null);

export function useDashboardLayout(): DashboardLayoutContextValue {
  const value = useContext(DashboardLayoutContext);
  if (!value) throw new Error('useDashboardLayout must be used inside <DashboardLayoutProvider>.');
  return value;
}

export function DashboardLayoutProvider({
  initialLayout,
  actionContext,
  children,
}: {
  /** The layout stored for this admin; null when none is stored (then this device's copy, else the default). */
  initialLayout: DashboardLayout | null;
  actionContext: QuickActionContext;
  children: React.ReactNode;
}): React.ReactElement {
  const [layout, setLayoutState] = useState<DashboardLayout>(() => initialLayout ?? defaultDashboardLayout());
  const [editing, setEditing] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [message, setMessage] = useState('');
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const announceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // No stored layout: pick up this device's copy once mounted (localStorage is client-only).
  useEffect(() => {
    if (initialLayout) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const local = normalizeDashboardLayout(JSON.parse(raw));
      queueMicrotask(() => setLayoutState(local));
    } catch {
      // Unreadable copy or storage disabled: keep the default.
    }
  }, [initialLayout]);

  const setLayout = useCallback((next: DashboardLayout | ((prev: DashboardLayout) => DashboardLayout)) => {
    dirty.current = true;
    setLayoutState(next);
  }, []);

  // Save each change after a short pause: the default layout clears the stored one instead.
  useEffect(() => {
    if (!dirty.current) return undefined;
    if (timer.current) clearTimeout(timer.current);
    const isDefault = layoutsEqual(layout, defaultDashboardLayout());
    try {
      if (isDefault) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // Storage disabled: the database copy still applies.
    }
    queueMicrotask(() => setSaveStatus('saving'));
    timer.current = setTimeout(() => {
      const request = isDefault ? resetDashboardLayoutAction() : saveDashboardLayoutAction(layout);
      request.then(
        (result) => setSaveStatus(result.success ? 'saved' : 'local'),
        () => setSaveStatus('local')
      );
    }, SAVE_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [layout]);

  const announce = useCallback((text: string) => {
    // Clear first, then set after a beat, so a repeated message is read again.
    setMessage('');
    if (announceTimer.current) clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(() => setMessage(text), 120);
  }, []);

  useEffect(
    () => () => {
      if (announceTimer.current) clearTimeout(announceTimer.current);
    },
    []
  );

  const value = useMemo(
    () => ({ layout, setLayout, editing, setEditing, saveStatus, announce, actionContext }),
    [layout, setLayout, editing, saveStatus, announce, actionContext]
  );

  return (
    <DashboardLayoutContext.Provider value={value}>
      {children}
      <p role="status" className="sr-only">
        {message}
      </p>
    </DashboardLayoutContext.Provider>
  );
}
