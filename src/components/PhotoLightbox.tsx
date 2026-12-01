'use client';

import { type CSSProperties, useState } from 'react';
import Image from 'next/image';
import * as Lightbox from '@ramka/react/lightbox';
import { ChevronLeft, ChevronRight, GalleryHorizontal, Minus, Plus, RectangleHorizontal, X } from 'lucide-react';
import { albumThumbnail } from '@/lib/local-cover';
import type { ImageAsset } from '@/lib/types';

export default function PhotoLightbox({
  photos,
  index,
  close,
  contained = false,
  returnFocus,
}: {
  photos: (ImageAsset & { summary?: string })[];
  index: number;
  close: () => void;
  contained?: boolean;
  returnFocus?: HTMLButtonElement | null;
}) {
  const [peek, setPeek] = useState(true);
  const hasMultiplePhotos = photos.length > 1;
  const showPeek = peek && hasMultiplePhotos;
  const ratio = (photo: ImageAsset) => photo.width / photo.height;

  return (
    <Lightbox.Root
      defaultOpen
      defaultValue={index}
      count={photos.length}
      onOpenChangeComplete={(open) => {
        if (open) return;
        close();
        if (returnFocus) requestAnimationFrame(() => returnFocus.focus({ preventScroll: true }));
      }}
    >
      <Lightbox.Portal container={contained ? null : undefined}>
        <Lightbox.Backdrop className="photo-lightbox__backdrop" />
        <Lightbox.Content
          className="photo-lightbox"
          data-layout={showPeek ? 'peek' : 'theater'}
          aria-label="照片燈箱"
          {...(contained && { role: 'presentation', 'aria-modal': undefined })}
        >
          <div className="photo-lightbox__toolbar">
            {hasMultiplePhotos && (
              <button
                type="button"
                className="photo-lightbox__layout-toggle"
                aria-pressed={showPeek}
                aria-label={showPeek ? '切換單張顯示' : '切換相鄰照片預覽'}
                onClick={() => setPeek((current) => !current)}
              >
                {showPeek ? <GalleryHorizontal size={20} aria-hidden="true" /> : <RectangleHorizontal size={20} aria-hidden="true" />}
              </button>
            )}
            <div className="photo-lightbox__zoom-controls">
              <Lightbox.ZoomOut aria-label="縮小照片"><Minus size={20} aria-hidden="true" /></Lightbox.ZoomOut>
              <Lightbox.ZoomIn aria-label="放大照片"><Plus size={20} aria-hidden="true" /></Lightbox.ZoomIn>
            </div>
            <Lightbox.Close aria-label="關閉照片燈箱"><X size={22} aria-hidden="true" /></Lightbox.Close>
          </div>
          <Lightbox.Slides
            key={showPeek ? 'peek' : 'theater'}
            className="photo-lightbox__slides"
            aria-label="相簿照片"
            style={showPeek ? {
              '--first-photo-ratio': ratio(photos[0]),
              '--last-photo-ratio': ratio(photos[photos.length - 1]),
            } as CSSProperties : undefined}
          >
            {photos.map((photo, position) => (
              <Lightbox.Slide
                className="photo-lightbox__slide"
                key={position}
                style={showPeek ? { '--photo-ratio': ratio(photo) } as CSSProperties : undefined}
              >
                <Lightbox.Item index={position} caption={photo.summary || photo.alt}>
                  <Lightbox.Zoom maxZoom={6}>
                    <Lightbox.Media width={photo.width} height={photo.height}>
                      <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} unoptimized loading="eager" draggable={false} />
                    </Lightbox.Media>
                  </Lightbox.Zoom>
                </Lightbox.Item>
              </Lightbox.Slide>
            ))}
          </Lightbox.Slides>
          {hasMultiplePhotos && (
            <>
              <Lightbox.Previous className="photo-lightbox__arrow photo-lightbox__arrow--previous" aria-label="上一張照片">
                <ChevronLeft size={24} aria-hidden="true" />
              </Lightbox.Previous>
              <Lightbox.Next className="photo-lightbox__arrow photo-lightbox__arrow--next" aria-label="下一張照片">
                <ChevronRight size={24} aria-hidden="true" />
              </Lightbox.Next>
            </>
          )}
          <footer className="photo-lightbox__details">
            <Lightbox.Caption />
            <Lightbox.Counter className="sr-only">{({ current, total }) => `第 ${current} 張，共 ${total} 張`}</Lightbox.Counter>
            {hasMultiplePhotos && (
              <Lightbox.ThumbnailStrip className="photo-lightbox__thumbnails">
                <Lightbox.ThumbnailStripTrack aria-label="照片縮圖" className="photo-lightbox__thumbnail-track">
                  {photos.map((photo, position) => (
                    <Lightbox.Thumbnail
                      key={position}
                      index={position}
                      aria-label={`查看第 ${position + 1} 張照片：${photo.alt}`}
                    >
                      <Image src={albumThumbnail(photo.src)} alt="" width={64} height={64} unoptimized draggable={false} />
                    </Lightbox.Thumbnail>
                  ))}
                </Lightbox.ThumbnailStripTrack>
              </Lightbox.ThumbnailStrip>
            )}
          </footer>
        </Lightbox.Content>
      </Lightbox.Portal>
    </Lightbox.Root>
  );
}
