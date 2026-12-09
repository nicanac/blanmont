'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircleIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import {
  classifyTraceLink,
  formatTraceRouteSummary,
  isBlockingTraceLink,
  type TraceLinkCheckResult,
  type TraceLinkContext,
} from '@/app/lib/trace-link-validation';
import { cn } from '@/app/utils/cn';

export type TraceLinkCheckStatus = 'idle' | 'checking' | 'done';

export interface UseTraceLinkCheckOptions {
  url: string;
  context?: TraceLinkContext;
  hasTrackData?: boolean;
  disabled?: boolean;
}

export interface UseTraceLinkCheckResult {
  status: TraceLinkCheckStatus;
  result: TraceLinkCheckResult | null;
  isBlocked: boolean;
  checkUrl: (overrideUrl?: string) => Promise<TraceLinkCheckResult | null>;
}

interface CheckState {
  checkedUrl: string;
  status: TraceLinkCheckStatus;
  result: TraceLinkCheckResult | null;
}

const IDLE_STATE: CheckState = {
  checkedUrl: '',
  status: 'idle',
  result: null,
};

/**
 * Validates a trace link after interaction (`blur` / `paste` / `submit`), deriving current state
 * from the active URL so stale errors disappear immediately while the user edits
 * (`validate-input-after-interaction`).
 */
export function useTraceLinkCheck({
  url,
  context = 'event',
  hasTrackData = false,
  disabled = false,
}: UseTraceLinkCheckOptions): UseTraceLinkCheckResult {
  const [state, setState] = useState<CheckState>(IDLE_STATE);
  const activeUrlRef = useRef<string>('');
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, TraceLinkCheckResult>>(new Map());

  const trimmedUrl = url.trim();

  // Keep activeUrlRef synced and abort any obsolete in-flight probe when the user edits or disables.
  useEffect(() => {
    activeUrlRef.current = disabled ? '' : trimmedUrl;
    if (disabled || !trimmedUrl || trimmedUrl !== state.checkedUrl) {
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [trimmedUrl, disabled, state.checkedUrl]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Derive active status/result for the current URL without calling setState in an effect.
  const { status, result } = useMemo((): {
    status: TraceLinkCheckStatus;
    result: TraceLinkCheckResult | null;
  } => {
    if (disabled || !trimmedUrl || state.checkedUrl !== trimmedUrl) {
      return { status: 'idle', result: null };
    }
    if (state.status === 'done') {
      const updated = classifyTraceLink(trimmedUrl, { context, hasTrackData });
      if (updated && !updated.needsLiveProbe) {
        return { status: 'done', result: updated };
      }
    }
    return { status: state.status, result: state.result };
  }, [disabled, trimmedUrl, state, context, hasTrackData]);

  const checkUrl = useCallback(
    async (overrideUrl?: string): Promise<TraceLinkCheckResult | null> => {
      const target = (overrideUrl ?? url).trim();
      if (disabled || !target) {
        abortRef.current?.abort();
        activeUrlRef.current = '';
        setState(IDLE_STATE);
        return null;
      }

      const staticRes = classifyTraceLink(target, { context, hasTrackData });
      if (!staticRes) {
        activeUrlRef.current = '';
        setState(IDLE_STATE);
        return null;
      }

      activeUrlRef.current = target;

      if (staticRes.severity === 'error' || !staticRes.needsLiveProbe) {
        abortRef.current?.abort();
        setState({ checkedUrl: target, status: 'done', result: staticRes });
        return staticRes;
      }

      const cacheKey = `${target}|${context}|${Boolean(hasTrackData)}`;
      const cached = cacheRef.current.get(cacheKey);
      if (cached) {
        setState({ checkedUrl: target, status: 'done', result: cached });
        return cached;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState({
        checkedUrl: target,
        status: 'checking',
        result: staticRes.severity === 'warning' ? staticRes : null,
      });

      try {
        const res = await fetch('/api/traces/validate-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: target, context, hasTrackData }),
          signal: controller.signal,
        });

        if (controller.signal.aborted || activeUrlRef.current !== target) {
          return null;
        }

        if (res.ok) {
          const liveRes = (await res.json()) as TraceLinkCheckResult;
          cacheRef.current.set(cacheKey, liveRes);
          setState({ checkedUrl: target, status: 'done', result: liveRes });
          return liveRes;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return null;
        }
      }

      const fallback = staticRes.severity === 'warning' ? staticRes : null;
      setState({ checkedUrl: target, status: 'done', result: fallback });
      return fallback;
    },
    [url, context, hasTrackData, disabled]
  );

  return {
    status,
    result,
    isBlocked: isBlockingTraceLink(result),
    checkUrl,
  };
}

export interface TraceLinkFeedbackProps {
  id: string;
  status: TraceLinkCheckStatus;
  result: TraceLinkCheckResult | null;
  className?: string;
}

/**
 * Inline IGN-styled validation feedback below a trace link field:
 * - error: Route Red (`brand-tint` / `brand-strong`) with `role="alert"`
 * - warning: Amber (`ambre/10`) with `role="status"`
 * - ok: Woodland Green (`vert-tint` / `vert-strong`) with `tabular-nums` route stats
 */
export function TraceLinkFeedback({
  id,
  status,
  result,
  className,
}: TraceLinkFeedbackProps): React.ReactElement | null {
  if (status === 'idle' && !result) return null;

  if (status === 'checking' && (!result || result.severity !== 'warning')) {
    return (
      <p
        id={id}
        role="status"
        className={cn('mt-2 flex items-center gap-2 text-xs text-ink-3 dark:text-snow-3', className)}
      >
        <span
          className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent"
          aria-hidden="true"
        />
        <span>Vérification du lien GPX…</span>
      </p>
    );
  }

  if (!result) return null;

  if (result.severity === 'error') {
    return (
      <div
        id={id}
        role="alert"
        className={cn(
          'mt-2 flex items-start gap-2 rounded-md border border-brand/30 bg-brand-tint px-3 py-2 text-xs font-medium text-brand-strong dark:bg-brand/15 dark:text-brand-soft',
          className
        )}
      >
        <ExclamationCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{result.message}</span>
      </div>
    );
  }

  if (result.severity === 'warning') {
    return (
      <div
        id={id}
        role="status"
        className={cn(
          'mt-2 flex items-start gap-2 rounded-md border border-ambre/40 bg-ambre/10 px-3 py-2 text-xs text-ink dark:text-snow',
          className
        )}
      >
        <ExclamationTriangleIcon
          className="mt-0.5 h-4 w-4 shrink-0 text-ambre"
          aria-hidden="true"
        />
        <span>
          {result.message}
          {status === 'checking' && ' (vérification en cours…)'}
        </span>
      </div>
    );
  }

  if (!result.message) return null;

  const summary = formatTraceRouteSummary(result.route);

  return (
    <div
      id={id}
      role="status"
      className={cn(
        'mt-2 flex items-start gap-2 rounded-md border border-vert/30 bg-vert-tint px-3 py-2 text-xs font-medium text-vert-strong dark:bg-vert/15 dark:text-vert-vif',
        className
      )}
    >
      <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        {result.message}
        {summary && (
          <span className="ml-1.5 font-narrow font-bold tabular-nums">({summary})</span>
        )}
      </span>
    </div>
  );
}
