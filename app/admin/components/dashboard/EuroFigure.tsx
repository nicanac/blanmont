'use client';

import React from 'react';
import CountUp from '@/app/components/reactbits/CountUp';
import { formatCents } from '@/app/utils/format';

/**
 * A euro amount that counts up once when it scrolls into view (React Bits CountUp, already in the
 * repo), the treasury's one moving figure. Only the whole euros count; the cents and the € sign
 * are printed as they are, in the French format of formatCents. Reduced motion: CountUp shows the
 * end value at once. Screen readers get the formatted amount, never the running digits.
 */
export function EuroFigure({ cents, className }: { cents: number; className?: string }): React.ReactElement {
  const euros = Math.trunc(cents / 100);
  const rest = String(Math.abs(cents % 100)).padStart(2, '0');
  return (
    <span className={className}>
      <span className="sr-only">{formatCents(cents)}</span>
      <span aria-hidden="true" className="tabular-nums">
        <CountUp to={euros} separator={' '} duration={1.1} easing="expo" />
        <span>,{rest}</span>
        <span className="ml-[0.18em] text-[0.55em] align-[0.42em]">€</span>
      </span>
    </span>
  );
}
