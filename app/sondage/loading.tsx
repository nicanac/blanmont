import React from 'react';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from '@/app/components/carte/SheetSkeleton';
import { SHEET_NAME, SHEET_TITLE } from '@/app/features/sondage/components/poll-ui';
import { offeredPollSlots } from '@/app/lib/poll-slots';
import { brusselsTodayIso } from '@/app/lib/poll-selection';

/** Group rows of the breakdown (GR1, GR2+, GR2−, GR3, GR4, VTT): one placeholder each. */
const GROUP_ROWS = 6;

/**
 * The poll sheet while the server reads the poll: the same cartouche, with the title, the
 * sheet name and the weekend's slots printed for real (they do not depend on the poll), and
 * placeholders the size of the counts, the vote form, the breakdown and the participants.
 * The real page then lands in the same places.
 */
export default function SondageLoading(): React.ReactElement {
  // This weekend's slots: Monday to Friday look ahead to Saturday, a Sunday still belongs to
  // the weekend that started the day before (the poll stays open until Sunday night).
  const noon = Date.parse(`${brusselsTodayIso()}T12:00:00Z`);
  const weekday = new Date(noon).getUTCDay(); // 0 = Sunday … 6 = Saturday
  const saturday = new Date(noon + (weekday === 0 ? -1 : 6 - weekday) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const slots = offeredPollSlots(saturday);

  const count = <SkeletonLine className="w-24" />;
  const legend = [
    ...slots.map((s) => ({ term: s.label, value: count, hint: s.departure })),
    { term: 'Absents', value: count },
  ];

  return (
    <div className="min-h-screen bg-paper dark:bg-night">
      <SkeletonRegion label="Chargement du sondage…">
        <SheetHeader
          sheet={SHEET_NAME}
          title={SHEET_TITLE}
          description={<SkeletonLine className="w-3/4" />}
          legend={legend}
          legendFooter={
            <div className="space-y-3">
              <SkeletonLine className="w-1/2 font-narrow text-legend" />
              <div className="space-y-2">
                {Array.from({ length: GROUP_ROWS }, (_, i) => (
                  <SkeletonLine key={i} className="w-full text-sm" />
                ))}
              </div>
            </div>
          }
          mainFooter={
            <div className="space-y-6">
              <SkeletonBlock className="h-40 rounded-sm" />
              <div className="space-y-3">
                <SkeletonLine className="w-1/3 font-semiwide text-sm" />
                {[0, 1, 2].map((i) => (
                  <SkeletonBlock key={i} className="h-14 rounded-sm" />
                ))}
              </div>
            </div>
          }
        >
          {/* Vote form: slot choices, then group choices (two columns, 44px targets). */}
          <div className="flex flex-col gap-3 sm:gap-4">
            {[0, 1].map((fieldset) => (
              <div key={fieldset} className="flex flex-col gap-2 sm:gap-3">
                <SkeletonLine className="w-1/3 text-sm" />
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <SkeletonBlock key={i} className="h-11 rounded-md" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SheetHeader>
      </SkeletonRegion>
    </div>
  );
}
