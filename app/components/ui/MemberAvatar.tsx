'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { cloudinaryRendition } from '@/app/lib/cloudinary-url';
import { isRealPhotoUrl, memberInitials } from '@/app/lib/avatar';
import { cn } from '@/app/utils/cn';

export interface MemberAvatarProps {
  name: string;
  /** Stored photo URL; a placeholder, the default avatar or a broken file falls back to the initials. */
  photoUrl?: string | null;
  /** Rendition width in px asked from Cloudinary (see PHOTO_WIDTH). */
  width: number;
  /** `sizes` hint of the photo, in CSS px. */
  sizes: string;
  /**
   * Size and initials type of the frame ("size-9 text-xs"): the frame is a square of paper (night
   * by night) with ink initials, the same wherever the member appears.
   */
  className?: string;
  /** Content laid over the frame (a group badge, a change-photo action). */
  children?: React.ReactNode;
}

/**
 * A member's picture: the real photo when there is one, else the initials in a hairline frame.
 * One drawing for /profile, /profile/pass and the poll lists.
 */
export function MemberAvatar({
  name,
  photoUrl,
  width,
  sizes,
  className,
  children,
}: MemberAvatarProps): React.ReactElement {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photo = isRealPhotoUrl(photoUrl) ? photoUrl : null;
  const showPhoto = photo !== null && failedUrl !== photo;

  return (
    <div
      className={cn(
        'relative flex shrink-0 select-none items-center justify-center overflow-hidden rounded-md border border-line bg-paper-2 font-narrow font-bold text-ink dark:border-night-line dark:bg-night-3 dark:text-snow',
        className
      )}
    >
      <span aria-hidden={showPhoto || undefined}>{memberInitials(name)}</span>
      {showPhoto && photo && (
        <Image
          src={cloudinaryRendition(photo, width)}
          alt={name}
          fill
          unoptimized
          sizes={sizes}
          className="object-cover object-center"
          onError={() => setFailedUrl(photo)}
        />
      )}
      {children}
    </div>
  );
}

export default MemberAvatar;
