import React, { Suspense, use } from 'react';

/** A value the server already has, or a promise of it that streams in after the page. */
export type Streamed<T> = T | Promise<T>;

function isThenable<T>(value: Streamed<T>): value is Promise<T> {
  return typeof (value as { then?: unknown } | null)?.then === 'function';
}

function Await<T>({
  promise,
  children,
}: {
  promise: Promise<T>;
  children: (value: T) => React.ReactNode;
}): React.ReactElement {
  return <>{children(use(promise))}</>;
}

/**
 * Renders `children(value)` at once for a plain value, or behind `fallback` until a streamed
 * promise settles (`use()` under its own `<Suspense>`). Several of them can read the same promise:
 * each part of the page (a button, a map layer, a legend) lands in its own place, the rest of
 * the component never waits. A rejected promise is thrown to the nearest error boundary: hand
 * it a promise that settles to an empty value instead when a failure should only hide the part.
 */
export function StreamedValue<T>({
  value,
  fallback = null,
  children,
}: {
  value: Streamed<T>;
  fallback?: React.ReactNode;
  children: (value: T) => React.ReactNode;
}): React.ReactElement {
  if (!isThenable(value)) return <>{children(value)}</>;
  return (
    <Suspense fallback={fallback}>
      <Await promise={value}>{children}</Await>
    </Suspense>
  );
}
