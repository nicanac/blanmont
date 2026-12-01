import React from 'react';
import { cn } from '@/app/utils/cn';

/**
 * The app icon's Heart Line (same geometry as `app/icon.svg`, 236 × 236 grid),
 * split in two strokes so the pulse can beat on its own inside the heart:
 * - CONTOUR: the heart outline, which swells with each beat;
 * - PULSE: the cardiac trace across the shoulders, drawn like a monitor sweep.
 */
const CONTOUR =
  'M46.04 135.56 A52 52 0 1 1 128 73.75 A52 52 0 1 1 209.96 135.56 L128 214 L46.04 135.56';
const PULSE = 'M46.04 135.56 H90 L104 116 L122 170 L140 102 L154 135.56 H209.96';

export interface HeartbeatMarkProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
}

/**
 * The animated mark alone (decorative). Draws in `currentColor`; the motion lives in
 * `app/globals.css` (`.heartbeat-*`) and only runs when reduced motion is not requested,
 * so the still mark is the no-motion state.
 */
export function HeartbeatMark({ className, ...props }: HeartbeatMarkProps): React.ReactElement {
  return (
    <svg
      viewBox="10 28 236 236"
      fill="none"
      stroke="currentColor"
      strokeWidth={24}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('heartbeat-mark shrink-0 overflow-visible', className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {/* Ghost of the pulse: the trace has somewhere to travel when it is erased */}
      <path d={PULSE} className="heartbeat-track" opacity={0.22} />
      <g className="heartbeat-beat">
        <path d={CONTOUR} />
        {/* pathLength=1 normalises the dash maths in the keyframes */}
        <path d={PULSE} pathLength={1} className="heartbeat-trace" />
      </g>
    </svg>
  );
}

export interface HeartbeatLoaderProps {
  /** Text shown under the mark and announced to screen readers. */
  label?: string;
  /** `page` fills the content area under the navbar; `inline` sizes to its container. */
  layout?: 'page' | 'inline';
  className?: string;
}

/**
 * Loading state for a page or a section: the club's Heart Line beating on the map paper.
 * Appears after a short delay (`.heartbeat-loader`) so instant navigations never flash it.
 * Server-safe: no hooks, no client JS.
 */
export function HeartbeatLoader({
  label = 'Chargement…',
  layout = 'page',
  className,
}: HeartbeatLoaderProps): React.ReactElement {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        'heartbeat-loader flex flex-col items-center justify-center gap-5 text-brand-vif',
        layout === 'page' ? 'min-h-[60vh] px-4 py-16' : 'py-10',
        className,
      )}
    >
      <HeartbeatMark className="size-24 sm:size-28" />
      <p className="font-narrow text-legend font-semibold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
        {label}
      </p>
    </div>
  );
}

export default HeartbeatLoader;
