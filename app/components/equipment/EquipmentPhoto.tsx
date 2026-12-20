'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { usablePhotoUrl } from '@/app/utils/equipment';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

interface EquipmentPhotoProps {
  /** Stored product photo URL; may be empty or point at a file that was never shipped. */
  src: string | null | undefined;
  alt: string;
  sizes: string;
  /** Shown at once when there is no usable photo and whenever the photo fails to load. */
  fallback: React.ReactNode;
  className?: string;
}

/**
 * A product photo that never leaves a broken frame: no usable URL or a failed load renders
 * `fallback` instead of the browser's alt-text box. The parent must be `relative` and sized.
 */
export default function EquipmentPhoto({ src, alt, sizes, fallback, className = 'object-cover' }: EquipmentPhotoProps) {
  const url = usablePhotoUrl(src);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (!url || failedUrl === url) return <>{fallback}</>;

  return <Image src={url} alt={alt} fill unoptimized={!canOptimizeImage(url)} sizes={sizes} onError={() => setFailedUrl(url)} className={className} />;
}
