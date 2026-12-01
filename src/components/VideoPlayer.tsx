'use client';

import { Play } from 'lucide-react';
import ActivityImage from './ActivityImage';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './ui/dialog';
import type { ImageAsset } from '@/lib/types';

export default function VideoPlayer({
  title,
  youtubeId,
  cover,
}: {
  title: string;
  youtubeId: string;
  cover: ImageAsset;
}) {
  return (
    <Dialog>
      <div
        data-slot="video-player"
        className="relative aspect-video overflow-hidden bg-black"
      >
        <ActivityImage
          image={{ ...cover, alt: '' }}
          className="absolute inset-0 size-full object-cover"
        />
        <DialogTrigger asChild>
          <button
            type="button"
            aria-label={`播放${title}`}
            className="absolute inset-0 grid size-full cursor-pointer place-items-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
          >
            <span className="grid size-14 place-items-center rounded-full bg-black/75 text-white">
              <Play size={22} fill="currentColor" aria-hidden="true" />
            </span>
          </button>
        </DialogTrigger>
      </div>
      <DialogContent
        showCloseButton
        className="video-lightbox"
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <iframe
          title={title}
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1`}
          className="aspect-video w-full border-0"
          allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </DialogContent>
    </Dialog>
  );
}
