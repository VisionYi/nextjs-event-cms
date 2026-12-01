'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { CircleCheck, Images, Plus, Star, X } from 'lucide-react';
import { removeEventPhotoAction, removePhotoCategoryAction, reorderAlbumAction, setEventPhotoFeaturedAction } from '@/actions/event-photos';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { albumPhotoKey, EVENT_PHOTO_LIMIT, FEATURED_PHOTO_LIMIT, FEATURED_PHOTO_LIMIT_MESSAGE, featuredAlbumKeys, orderAlbumPhotos, storedPhotoAsset, type StoredEventPhoto } from '@/contracts/event-photos';
import { albumThumbnail } from '@/lib/local-cover';
import PhotoCard from './photos/PhotoCard';
import PhotoAddCard from './photos/PhotoAddCard';
import PhotoEditDialog from './photos/PhotoEditDialog';
import PhotoUploadDialog from './photos/PhotoUploadDialog';
import SortablePhotoGrid from './photos/SortablePhotoGrid';

const PhotoLightbox = dynamic(() => import('@/components/PhotoLightbox'), { ssr: false });

export default function EventPhotos({ slug, initial, initialOrder, initialFeatured }: {
  slug: string;
  initial: { photos: StoredEventPhoto[]; categories: string[] };
  initialOrder: unknown;
  initialFeatured: unknown;
}) {
  const [album, setAlbum] = useState(() => orderAlbumPhotos(initial.photos, initialOrder));
  const [featuredKeys, setFeaturedKeys] = useState(() => featuredAlbumKeys(album.map(albumPhotoKey), initialFeatured));
  const [onlyFeatured, setOnlyFeatured] = useState(false);
  const [featuring, setFeaturing] = useState(false);
  const [categories, setCategories] = useState(initial.categories);
  const [used, setUsed] = useState(initial.photos.length);
  const [filter, setFilter] = useState('');
  const [removingCategory, setRemovingCategory] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editing, setEditing] = useState<StoredEventPhoto | null>(null);
  const [deleting, setDeleting] = useState<StoredEventPhoto | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [sorting, setSorting] = useState(false);
  const [sortSaved, setSortSaved] = useState(false);
  const [notice, setNotice] = useState('');
  const [lightbox, setLightbox] = useState<{ index: number; photos: ReturnType<typeof storedPhotoAsset>[]; trigger: HTMLButtonElement } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const allCategories = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const featuredFilter = useRef<HTMLButtonElement>(null);
  const closeLightbox = useCallback(() => setLightbox(null), []);

  useEffect(() => {
    if (window.location.hash !== '#upload-photos') return;
    const frame = requestAnimationFrame(() => {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      heading.current?.scrollIntoView({ block: 'start' });
      setUploadOpen(true);
    });

    return () => cancelAnimationFrame(frame);
  }, []);
  const remaining = Math.max(0, EVENT_PHOTO_LIMIT - used);
  const counts = new Map<string, number>();

  for (const photo of album) counts.set(photo.category, (counts.get(photo.category) ?? 0) + 1);
  const choices = [...new Set([...categories, ...counts.keys()])];
  const visible = album.filter((photo) =>
    (!filter || photo.category === filter) && (!onlyFeatured || featuredKeys.includes(albumPhotoKey(photo))),
  );
  const atFeaturedLimit = featuredKeys.length >= FEATURED_PHOTO_LIMIT;

  function rememberFocus() {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  function restoreFocus() {
    requestAnimationFrame(() => {
      if (opener.current?.isConnected) opener.current.focus();
      else heading.current?.focus();
    });
  }

  function receive(photo: StoredEventPhoto) {
    const key = albumPhotoKey(photo);

    setCategories((current) => [...new Set([...current, photo.category])]);
    setAlbum((current) => current.some((item) => albumPhotoKey(item) === key)
      ? current.map((item) => albumPhotoKey(item) === key ? photo : item)
      : [...current, photo]);
  }

  async function reorder(order: string[]) {
    if (sorting || removingCategory || featuring || filter || onlyFeatured) return;
    const previous = album;

    setSorting(true);
    setSortSaved(false);
    setNotice('');
    setAlbum(orderAlbumPhotos(previous, order));
    try {
      const result = await reorderAlbumAction({ slug, expected: previous.map(albumPhotoKey), order });

      if (!result.ok) {
        setAlbum(previous);
        setNotice(result.message);
      } else if (!result.data.saved) {
        const { photos, categories, order, featuredKeys } = result.data;

        setAlbum(orderAlbumPhotos(photos, order));
        setUsed(order.length);
        setCategories(categories);
        setFeaturedKeys(featuredKeys);
        setNotice('相簿已由其他操作更新，已載入最新順序。');
      } else {
        setAlbum((current) => orderAlbumPhotos(current, result.data.order));
        setSortSaved(true);
      }
    } catch {
      setAlbum(previous);
      setNotice('無法確認排序結果，請重新載入再操作。');
    } finally {
      setSorting(false);
    }
  }

  async function setFeatured(photoKey: string, featured: boolean) {
    setFeaturing(true);
    setNotice('');

    try {
      const result = await setEventPhotoFeaturedAction({ slug, photoKey, featured });

      if (!result.ok) {
        setNotice(result.message);

        return;
      }
      setFeaturedKeys(result.data.featuredKeys);
      if (result.data.saved && !featured && onlyFeatured) {
        requestAnimationFrame(() => featuredFilter.current?.focus());
      }
    } catch {
      setNotice('無法確認精選結果，請重新載入再操作。');
    } finally {
      setFeaturing(false);
    }
  }

  async function remove(photo: StoredEventPhoto) {
    setDeletingBusy(true);
    setDeleteError('');
    try {
      const result = await removeEventPhotoAction({ slug, id: photo.id, version: photo.version });

      if (!result.ok) {
        setDeleteError(result.message);

        return;
      }
      setAlbum((current) => current.filter((item) => albumPhotoKey(item) !== albumPhotoKey(photo)));
      setUsed(result.data.used);
      setFeaturedKeys(result.data.featuredKeys);
      setDeleting(null);
      restoreFocus();
    } catch {
      setDeleteError('無法確認刪除結果，請重新載入再操作。');
    } finally {
      setDeletingBusy(false);
    }
  }

  async function removeCategory(category: string) {
    setRemovingCategory(true);
    setNotice('');

    try {
      const result = await removePhotoCategoryAction({ slug, category });

      if (!result.ok) {
        setNotice(result.message);

        return;
      }
      setCategories((current) => current.filter((name) => name !== category));
      setFilter((current) => current === category ? '' : current);
      setNotice('已刪除空白分類「' + category + '」。');
      requestAnimationFrame(() => allCategories.current?.focus());
    } catch {
      setNotice('無法確認分類是否刪除，請重新載入再操作。');
    } finally {
      setRemovingCategory(false);
    }
  }

  function openUpload() {
    rememberFocus();
    setUploadOpen(true);
  }

  const uploadDisabled = !remaining || sorting;

  return <section className="admin-event-section admin-event-photos" aria-labelledby="activity-photos-heading">
    <header className="photo-album-header">
      <div>
        <h3 id="activity-photos-heading" className="admin-event-section-heading" ref={heading} tabIndex={-1}>活動照片</h3>
        <div className="photo-album-count">
          <p role="status">{album.length ? '已上傳 ' : ''}{used} / {EVENT_PHOTO_LIMIT} 張{album.length ? ' · 還可上傳 ' + remaining + ' 張' : ''}</p>
          <span role="status" className="photo-album-saved">
            {sortSaved && <><CircleCheck size={16} aria-hidden="true" />已自動更新</>}
          </span>
        </div>
      </div>
    </header>
    {(choices.length > 0 || album.length > 0) && <div className="photo-gallery__filters photo-album-filters" role="group" aria-label="照片分類">
      <Button ref={allCategories} type="button" variant="secondary" className="rounded-ui-pill"
        aria-pressed={!filter} disabled={sorting || removingCategory} onClick={() => setFilter('')}>全部 ({album.length})</Button>
      {choices.map((category) => {
        const count = counts.get(category) ?? 0;

        return <div className="photo-album-filter-chip" key={category}>
          <Button type="button" variant="secondary" className="min-w-0 shrink whitespace-normal rounded-ui-pill" aria-pressed={filter === category}
            disabled={sorting || removingCategory} onClick={() => setFilter(category)}>{category} ({count})</Button>
          {count === 0 && <Button type="button" variant="secondary" size="icon" className="photo-album-filter-remove rounded-ui-pill"
            aria-label={'刪除分類：' + category} title={'刪除分類：' + category}
            disabled={sorting || removingCategory} onClick={() => void removeCategory(category)}><X size={14} aria-hidden="true" /></Button>}
        </div>;
      })}
      <Button ref={featuredFilter} type="button" variant="warning" className="rounded-ui-pill tabular-nums"
        aria-pressed={onlyFeatured} disabled={sorting || featuring}
        onClick={() => setOnlyFeatured(!onlyFeatured)}>
        精選 {featuredKeys.length}/{FEATURED_PHOTO_LIMIT}
      </Button>
    </div>}
    {album.length ? <>
      {!visible.length && <p className="photo-album-empty">{onlyFeatured ? '沒有符合條件的精選照片。' : '這個分類還沒有照片。'}</p>}
      <SortablePhotoGrid items={visible} identify={albumPhotoKey} label="相簿照片" className="photo-grid photo-grid--album"
        sortable={!filter && !onlyFeatured} busy={sorting || removingCategory || featuring} onSort={reorder}
        trailingItem={<PhotoAddCard label="上傳照片" disabled={uploadDisabled} onClick={openUpload} icon={<Plus size={24} aria-hidden="true" />} />}
        card={(photo, index, handle) => {
          const image = storedPhotoAsset(photo);
          const photoKey = albumPhotoKey(photo);
          const featured = featuredKeys.includes(photoKey);

          return <PhotoCard image={{ ...image, src: albumThumbnail(image.src) }} category={photo.category} summary={photo.summary} handle={handle}
            feature={<Button type="button" variant="plain" className="photo-card__feature"
              aria-pressed={featured} aria-label={`首頁精選照片：${image.alt}`}
              title={!featured && atFeaturedLimit ? FEATURED_PHOTO_LIMIT_MESSAGE : featured ? '取消首頁精選照片' : '加入首頁精選照片'}
              disabled={sorting || featuring || deletingBusy || (!featured && atFeaturedLimit)}
              onClick={() => void setFeatured(photoKey, !featured)}>
              <Star size={18} fill={featured ? 'currentColor' : 'none'} aria-hidden="true" />
            </Button>}
            preview={(trigger) => setLightbox({ index, photos: visible.map(storedPhotoAsset), trigger })}
            edit={() => { if (!sorting) { rememberFocus(); setEditing(photo); } }}
            remove={() => { if (!sorting && !featuring) { rememberFocus(); setDeleteError(''); setDeleting(photo); } }} />;
        }} />
    </> : <div className="photo-album-empty">
      <Images size={38} aria-hidden="true" />
      <h4>還沒有活動照片</h4>
      <Button type="button" variant="primary" rounded disabled={uploadDisabled} onClick={openUpload}>
        <Plus size={18} aria-hidden="true" />上傳照片
      </Button>
      <small>JPEG、PNG、WebP · 最多 {EVENT_PHOTO_LIMIT} 張</small>
    </div>}
    {notice && <p role="status">{notice}</p>}
    {editing && <PhotoEditDialog key={albumPhotoKey(editing)} slug={slug} photo={editing} choices={choices}
      close={() => { setEditing(null); restoreFocus(); }} onSaved={receive} />}
    {deleting && <Dialog open onOpenChange={(open) => { if (!open && !deletingBusy) { setDeleting(null); restoreFocus(); } }}>
      <DialogContent showCloseButton={!deletingBusy}>
        <DialogTitle>刪除這張照片？</DialogTitle>
        <DialogDescription>相簿會移除這張照片並釋出一個名額。</DialogDescription>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="photo-dialog-actions">
          <Button type="button" variant="outline" disabled={deletingBusy} onClick={() => { setDeleting(null); restoreFocus(); }}>取消</Button>
          <Button type="button" variant="destructive" disabled={deletingBusy} onClick={() => remove(deleting)}>確認刪除</Button>
        </div>
      </DialogContent>
    </Dialog>}
    {uploadOpen && <PhotoUploadDialog slug={slug} used={used} choices={choices} close={() => { setUploadOpen(false); restoreFocus(); }}
      onUploaded={(photo, count) => { receive(photo); setUsed(count); }} onCapacity={setUsed} />}
    {lightbox && <PhotoLightbox photos={lightbox.photos} index={lightbox.index} close={closeLightbox} returnFocus={lightbox.trigger} />}
  </section>;
}
