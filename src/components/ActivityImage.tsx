'use client';

import { useState } from 'react';
import Image from 'next/image';
import type { ImgHTMLAttributes } from 'react';
import type { ImageAsset } from '../lib/types';

type Props = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  'src' | 'alt' | 'width' | 'height' | 'className' | 'loading' | 'fetchPriority'
> & { image: ImageAsset; className?: string; priority?: boolean };

export default function ActivityImage({
  image,
  className,
  priority = false,
  style,
  ...props
}: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === image.src)
    return (
      <span className={className} role="img" aria-label={`${image.alt}（圖片無法載入）`}>
        圖片無法載入
      </span>
    );

  return (
    <Image
      unoptimized
      {...props}
      className={className}
      src={image.src}
      alt={image.alt}
      width={image.width}
      height={image.height}
      style={{ objectPosition: image.position ?? 'center', ...style }}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onError={() => setFailedSrc(image.src)}
    />
  );
}
