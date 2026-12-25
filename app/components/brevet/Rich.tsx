import React from 'react';
import { frenchTypography } from '@/app/utils/format';

/** Text with `**labels of the site**`: printed in bold, as the person reads them on the screen. */
export function Rich({ text }: { text: string }): React.ReactElement {
  return (
    <>
      {frenchTypography(text).split('**').map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-bold text-ink dark:text-snow">
            {part}
          </strong>
        ) : (
          part
        )
      )}
    </>
  );
}
