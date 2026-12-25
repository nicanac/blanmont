import React from 'react';
import { ROUTE } from '@/app/lib/brevet/course';
import { Stamp } from '../Stamp';
import { CloverMap } from './CloverMap';

/** The finish of the committee's exam: the whole clover, stamped in Blanmont when it is passed. */
export function CloverArrival({ passed, score }: { passed: boolean; score: number }): React.ReactElement {
  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-paper dark:bg-night">
      <CloverMap className="absolute inset-0 opacity-70" />
      {passed && <Stamp control={0} post={{ ...ROUTE.controls[0], km: 0 }} level={score === 100 ? 3 : 2} date={new Date().toISOString()} animated className="relative h-[86%] max-h-80 w-auto" />}
    </div>
  );
}
