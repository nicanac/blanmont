'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import EquipmentIllustration from '@/app/(public)/le-club/equipement/EquipmentIllustration';
import type { Equipment } from '@/app/types/equipment';
import { cn } from '@/app/utils/cn';
import { equipmentPhotoUrl } from '@/app/utils/equipment';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

interface ProductPhotoProps {
  product: Equipment;
  /** `sizes` attribute of the image (responsive hint). */
  sizes: string;
  className?: string;
  imageClassName?: string;
}

/** Product photo that falls back to the drawn illustration when there is no photo or it fails to load. */
export default function ProductPhoto({ product, sizes, className, imageClassName }: ProductPhotoProps): React.ReactElement {
  // Seeded /images/equipment/* paths were never shipped: the catalogue photo or the placeholder stands in at once.
  const url = equipmentPhotoUrl(product);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className={cn('relative overflow-hidden bg-night-2 dark:bg-night-3', className)}>
      {url && failedUrl !== url ? (
        <Image
          src={url}
          alt={product.name}
          fill
          unoptimized={!canOptimizeImage(url)}
          sizes={sizes}
          onError={() => setFailedUrl(url)}
          className={cn('object-cover', imageClassName)}
        />
      ) : (
        <EquipmentIllustration category={product.category} name={product.name} />
      )}
    </div>
  );
}
