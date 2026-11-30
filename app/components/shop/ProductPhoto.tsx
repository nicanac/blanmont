'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import EquipmentIllustration from '@/app/(public)/le-club/equipement/EquipmentIllustration';
import type { Equipment } from '@/app/types/equipment';
import { cn } from '@/app/utils/cn';

interface ProductPhotoProps {
  product: Equipment;
  /** `sizes` attribute of the image (responsive hint). */
  sizes: string;
  className?: string;
  imageClassName?: string;
}

/** Product photo that falls back to the drawn illustration when there is no photo or it fails to load. */
export default function ProductPhoto({ product, sizes, className, imageClassName }: ProductPhotoProps): React.ReactElement {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn('relative overflow-hidden bg-night-2 dark:bg-night-3', className)}>
      {product.imageUrl && !failed ? (
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          unoptimized
          sizes={sizes}
          onError={() => setFailed(true)}
          className={cn('object-cover', imageClassName)}
        />
      ) : (
        <EquipmentIllustration category={product.category} name={product.name} productCode={product.productCode} />
      )}
    </div>
  );
}
