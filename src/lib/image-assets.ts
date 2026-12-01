import type { ImageAsset } from './types';

export const IMAGE_ASSETS: ImageAsset[] = [
  { src: '/images/demo-landscape-1.jpg', alt: '綠色山丘的示範插圖', width: 960, height: 540 },
  { src: '/images/demo-landscape-2.jpg', alt: '藍色山丘的示範插圖', width: 960, height: 540 },
  { src: '/images/demo-landscape-3.jpg', alt: '暖色山丘的示範插圖', width: 960, height: 540 },
];

export const DEFAULT_EVENT_COVER = IMAGE_ASSETS[0];
