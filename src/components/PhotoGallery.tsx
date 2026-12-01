'use client';

import SectionTitle from './SectionTitle';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Images, ChevronDown } from 'lucide-react';
import type { Photo } from '../lib/types';
import ActivityImage from './ActivityImage';
import { albumThumbnail } from '@/lib/local-cover';
import { Button } from './ui/button';

const PhotoLightbox = dynamic(() => import('./PhotoLightbox'), { ssr: false });

export default function PhotoGallery({ photos }: { photos: Photo[] }) {
  const galleryRef = useRef<HTMLElement>(null);
  const [lightbox, setLightbox] = useState<{
    index: number;
    trigger: HTMLButtonElement;
  } | null>(null);
  const closeLightbox = useCallback(() => setLightbox(null), []);
  const [category, setCategory] = useState('');
  const [visibleCount, setVisibleCount] = useState(8);
  const categories = Array.from(new Set(photos.map((photo) => photo.category)));
  const matchingPhotos = photos.filter(
    (photo) => !category || photo.category === category,
  );
  const visiblePhotos = matchingPhotos.slice(0, visibleCount);
  const remaining = Math.max(0, matchingPhotos.length - visiblePhotos.length);

  useEffect(() => {
    // The streamed detail page may mount the anchor after the browser tries to scroll.
    const gallery = galleryRef.current;

    if (gallery && window.location.hash === '#' + gallery.id)
      gallery.scrollIntoView();
  }, []);

  function selectCategory(nextCategory: string) {
    setCategory(nextCategory);
    setVisibleCount(8);
  }

  return (
    <section
      ref={galleryRef}
      className="detail-card photo-gallery"
      id="event-album"
      aria-label="活動精彩照片"
    >
      <SectionTitle title="活動精彩照片" icon={Images} />
      <div
        className="photo-gallery__filters flex flex-wrap gap-2"
        role="group"
        aria-label="照片分類"
      >
        {['', ...categories].map((item) => (
          <Button
            variant="secondary"
            className="rounded-ui-pill"
            key={item || 'all'}
            type="button"
            aria-pressed={category === item}
            onClick={() => selectCategory(item)}
          >
            {item || '全部'} (
            {item
              ? photos.filter((photo) => photo.category === item).length
              : photos.length}
            )
          </Button>
        ))}
      </div>
      {matchingPhotos.length === 0 && (
        <p className="photo-gallery__empty">這場活動還沒有照片。</p>
      )}
      <ul className="photo-gallery__grid">
        {visiblePhotos.map((photo, index) => (
          <li key={photo.id}>
            <figure>
              <button
                type="button"
                className="album-photo-trigger"
                aria-label={'放大照片：' + photo.alt}
                onClick={(event) =>
                  setLightbox({ index, trigger: event.currentTarget })
                }
              >
                <ActivityImage
                  image={{ ...photo, src: albumThumbnail(photo.src) }}
                  className="photo-gallery__image"
                />
              </button>
              <figcaption
                className={photo.summary ? 'photo-gallery__caption' : 'sr-only'}
              >
                {photo.summary || photo.category}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      {lightbox && (
        <PhotoLightbox
          photos={matchingPhotos}
          index={lightbox.index}
          close={closeLightbox}
          returnFocus={lightbox.trigger}
        />
      )}
      {remaining > 0 && (
        <div className="photo-gallery__more">
          <Button
            variant="secondary"
            type="button"
            rounded
            onClick={() => setVisibleCount(visibleCount + 8)}
          >
            瀏覽更多精彩照片（還有 {remaining} 張）
            <ChevronDown size={16} aria-hidden="true" />
          </Button>
        </div>
      )}
    </section>
  );
}
