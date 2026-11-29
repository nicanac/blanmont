import React from 'react';
import { SheetHeaderSkeleton } from '@/app/components/carte/SheetHeaderSkeleton';

const bar = 'rounded-sm bg-paper-2 dark:bg-night-3';

/** Skeleton of the catalogue: toolbar, legend column and a grid of cards. */
export default function TracesLoading(): React.ReactElement {
  return (
    <main className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night" aria-busy="true">
      <SheetHeaderSkeleton />
      <span className="sr-only" role="status">
        Chargement des parcours…
      </span>

      <div className="mx-auto max-w-7xl animate-pulse px-4 pb-24 motion-reduce:animate-none sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-line py-6 sm:flex-row sm:items-end dark:border-night-line">
          <div className={`h-11 flex-1 ${bar}`} />
          <div className={`h-11 w-full sm:w-56 ${bar}`} />
          <div className={`hidden h-11 w-40 sm:block ${bar}`} />
        </div>

        <div className="pt-6 lg:grid lg:grid-cols-12 lg:gap-10">
          <div className="hidden space-y-4 lg:col-span-3 lg:block">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className={`h-5 ${i % 3 === 0 ? 'w-1/3' : 'w-full'} ${bar}`} />
            ))}
          </div>
          <div className="lg:col-span-9">
            <div className={`mb-5 h-6 w-40 ${bar}`} />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2">
                  <div className={`aspect-[3/2] rounded-none ${bar}`} />
                  <div className="space-y-3 p-4">
                    <div className={`h-5 w-3/4 ${bar}`} />
                    <div className={`h-4 w-1/2 ${bar}`} />
                    <div className="flex justify-between border-t border-line pt-3 dark:border-night-line">
                      <div className={`h-6 w-16 ${bar}`} />
                      <div className={`h-6 w-20 ${bar}`} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
