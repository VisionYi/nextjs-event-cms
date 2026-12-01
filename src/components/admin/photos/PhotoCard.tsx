'use client';

import type { ReactNode } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import ActivityImage from '@/components/ActivityImage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ImageAsset } from '@/lib/types';

export default function PhotoCard({ image, name, category, summary, active, handle, feature, preview, edit, remove }: {
  image: ImageAsset;
  name?: string;
  category: string;
  summary?: string;
  active?: boolean;
  handle?: ReactNode;
  feature?: ReactNode;
  preview?: (button: HTMLButtonElement) => void;
  edit: () => void;
  remove: () => void;
}) {
  const thumbnail = <ActivityImage image={image} className="photo-card__image" />;

  return <div className="photo-card" data-active={active || undefined}>
    <div className="photo-card__media">
      {preview
        ? <button type="button" className="album-photo-trigger" aria-label={'放大照片：' + image.alt} onClick={(event) => preview(event.currentTarget)}>{thumbnail}</button>
        : thumbnail}
      <Badge size="compact" variant={category ? 'primary' : 'warning'} className="photo-card__category" title={category || undefined}>
        <span className="truncate">{category || '未分類'}</span>
      </Badge>
      {feature}
      {summary?.trim() && <div className="photo-card__caption">
        <p className="photo-card__line" title={summary}>{summary}</p>
      </div>}
    </div>
    <div className="photo-card__body">
      {name && <p className="photo-card__line" title={name}>{name}</p>}
      <div className="photo-card__actions">
        {handle}
        <Button type="button" variant="ghost" size="icon" className="photo-card__edit" aria-label="編輯照片" title="編輯照片" onClick={edit}><Pencil size={16} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label="刪除照片" title="刪除照片" onClick={remove}><Trash2 size={16} aria-hidden="true" /></Button>
      </div>
    </div>
  </div>;
}
