'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { cloudinaryRendition, PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { cn } from '@/app/utils/cn';
import type { Member } from '@/app/types';
import { getInitials, getSheetFocus, isValidPhotoUrl } from '../lib/directory';

interface MemberPortraitProps {
  member: Pick<Member, 'name' | 'photoUrl' | 'photoPosition'>;
  /** Rendition width: `portrait` for plates, `pass` for the index thumbnails. */
  rendition?: keyof typeof PHOTO_WIDTH;
  /** `sizes` hint for the browser, matching the plate's printed width. */
  sizes: string;
  /** Aspect and size of the frame (Tailwind classes). */
  className?: string;
  /** Monogram size: large on plates, small in the index. */
  monogram?: 'lg' | 'sm';
  priority?: boolean;
}

/**
 * A member's portrait as printed on the sheet. The photo is laid twice: in colour, and above it a
 * copy in one ink (`.develop-ink`). The ink copy is what the page shows at rest; the reader develops
 * it, under the pointer's light (DevelopSpotlight), on hover or focus of the card, or as the plate
 * reaches the middle of a phone screen. Without a real photo, the monogram is printed on a patch of
 * the club's territory instead.
 */
export default function MemberPortrait({
  member,
  rendition = 'portrait',
  sizes,
  className,
  monogram = 'lg',
  priority = false,
}: MemberPortraitProps): React.ReactElement {
  const [imgError, setImgError] = useState(false);
  const hasPhoto = isValidPhotoUrl(member.photoUrl) && !imgError;
  const focus = getSheetFocus(member.name);

  return (
    <div
      data-develop
      className={cn(
        'relative overflow-hidden border border-line bg-paper-2 dark:border-night-line dark:bg-night-3',
        className
      )}
    >
      {hasPhoto ? (
        <>
          <Image
            className="object-cover"
            src={cloudinaryRendition(member.photoUrl, PHOTO_WIDTH[rendition])}
            alt={member.name}
            fill
            unoptimized
            priority={priority}
            sizes={sizes}
            style={{ objectPosition: member.photoPosition || 'center center' }}
            onError={() => setImgError(true)}
          />
          {/* Same file, printed in one ink: the browser downloads it once. */}
          <Image
            className="develop-ink object-cover group-hover:opacity-0 group-focus-within:opacity-0"
            src={cloudinaryRendition(member.photoUrl, PHOTO_WIDTH[rendition])}
            alt=""
            aria-hidden="true"
            fill
            unoptimized
            priority={priority}
            sizes={sizes}
            style={{ objectPosition: member.photoPosition || 'center center' }}
          />
        </>
      ) : (
        <div
          className="relative flex size-full select-none items-center justify-center overflow-hidden [--sheet:1400px]"
          style={{ '--fx': String(focus.x / 100), '--fy': String(focus.y / 100) } as React.CSSProperties}
        >
          <TerritoryMap
            labels={0}
            marker="none"
            layers="relief"
            sheetClassName="w-(--sheet) left-[calc(50%-var(--sheet)*var(--fx))] top-[calc(50%-var(--sheet)*var(--fy))]"
          />
          <span
            className={cn(
              'relative z-10 flex items-center justify-center border border-ink bg-white font-wide font-extrabold uppercase text-ink dark:border-snow-3 dark:bg-night-2 dark:text-snow',
              monogram === 'lg' ? 'size-20 text-2xl' : 'size-9 text-xs'
            )}
          >
            {getInitials(member.name)}
          </span>
        </div>
      )}
    </div>
  );
}
