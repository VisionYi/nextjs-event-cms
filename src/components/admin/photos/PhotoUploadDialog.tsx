'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertCircle, CheckCircle2, CloudUpload, X } from 'lucide-react';
import { uploadEventPhotoAction } from '@/actions/event-photos';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  EVENT_PHOTO_LIMIT,
  type StoredEventPhoto,
} from '@/contracts/event-photos';
import type { ImageAsset } from '@/lib/types';
import PhotoCard from './PhotoCard';
import PhotoAddCard from './PhotoAddCard';
import PhotoMetadataFields, { type PhotoMetadata } from './PhotoMetadataFields';
import SortablePhotoGrid from './SortablePhotoGrid';
import { previewUploadFile } from './photo-upload-file';

const PhotoLightbox = dynamic(() => import('@/components/PhotoLightbox'), {
  ssr: false,
});

type QueueItem = PhotoMetadata & {
  id: string;
  file: File;
  image: ImageAsset;
  error?: string;
};

export default function PhotoUploadDialog({
  slug,
  used,
  choices,
  close,
  onUploaded,
  onCapacity,
}: {
  slug: string;
  used: number;
  choices: string[];
  close: () => void;
  onUploaded: (photo: StoredEventPhoto, used: number) => void;
  onCapacity: (used: number) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const active = useRef(false);
  const takingFiles = useRef(false);
  const running = useRef(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selected, setSelected] = useState('');
  const [draftCategories, setDraftCategories] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const previewTrigger = useRef<HTMLElement | null>(null);
  const closePreview = useCallback(() => setPreviewIndex(null), []);
  const [invalid, setInvalid] = useState(0);
  const [selectionCapped, setSelectionCapped] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [validating, setValidating] = useState(false);
  const [phase, setPhase] = useState<'setup' | 'uploading' | 'result'>('setup');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [succeeded, setSucceeded] = useState(0);
  const selection = queue.find(({ id }) => id === selected);
  const remaining = Math.max(0, EVENT_PHOTO_LIMIT - used);
  const overCapacity = queue.length > remaining;
  const uncategorized = queue.filter((item) => !item.category.trim()).length;
  const uploadReady = !validating && queue.length > 0 && uncategorized === 0;
  const canStartUpload = phase === 'setup' && uploadReady && !overCapacity;
  const canApplyMetadata = phase === 'setup' && !validating && Boolean(selection?.category.trim()) &&
    queue.some((item) => item.id !== selection?.id && !item.category.trim());
  const categories = [...new Set([...choices, ...draftCategories])];

  useEffect(() => {
    active.current = true;
    const previews = urls.current;

    return () => {
      active.current = false;
      previews.forEach((url) => URL.revokeObjectURL(url));
      previews.clear();
    };
  }, []);

  async function takeFiles(files: File[]) {
    if (takingFiles.current || phase !== 'setup') return;
    takingFiles.current = true;
    setValidating(true);
    const added: QueueItem[] = [];
    let rejected = 0;

    try {
      setSelectionCapped(false);
      for (const file of files) {
        if (queue.length + added.length >= EVENT_PHOTO_LIMIT) {
          setSelectionCapped(true);
          break;
        }
        const image = await previewUploadFile(file).catch(() => null);

        if (!active.current) {
          if (image) URL.revokeObjectURL(image.src);

          return;
        }
        if (!image) {
          rejected += 1;
          continue;
        }
        urls.current.add(image.src);
        added.push({
          id: crypto.randomUUID(),
          image,
          file,
          category: '',
          summary: '',
        });
      }
      setQueue((current) => [...current, ...added]);
      setSelected((current) => current || added[0]?.id || '');
      setInvalid(rejected);
    } finally {
      takingFiles.current = false;
      if (active.current) setValidating(false);
    }
  }

  function release(item: QueueItem) {
    URL.revokeObjectURL(item.image.src);
    urls.current.delete(item.image.src);
  }

  function remove(item: QueueItem) {
    const index = queue.indexOf(item);
    const next = queue.filter(({ id }) => id !== item.id);

    if (selected === item.id) setSelected(next[Math.min(index, next.length - 1)]?.id ?? '');
    setQueue(next);
    release(item);
  }

  function requestClose() {
    if (phase !== 'setup' || takingFiles.current) return;
    if (queue.length) setDiscard(true);
    else close();
  }

  async function upload() {
    if (running.current || takingFiles.current || !uploadReady ||
      (phase !== 'result' && !canStartUpload)) return;
    running.current = true;
    setPhase('uploading');
    setProgress({ done: 0, total: queue.length });
    const failed: QueueItem[] = [];
    let saved = 0;

    for (const [index, item] of queue.entries()) {
      if (!active.current) return;
      const form = new FormData();

      form.set('slug', slug);
      form.set('requestId', item.id);
      form.set('file', item.file);
      form.set('category', item.category);
      form.set('summary', item.summary);
      try {
        const result = await uploadEventPhotoAction(form);

        if (!result.ok) failed.push({ ...item, error: result.message });
        else if (result.data.photo) {
          saved += 1;
          onUploaded(result.data.photo, result.data.used);
        } else {
          onCapacity(result.data.used);
          failed.push({ ...item, error: '這場活動的相簿已滿。' });
        }
      } catch {
        failed.push({ ...item, error: '無法確認上傳結果，可重新上傳。' });
      }
      setProgress({ done: index + 1, total: queue.length });
    }
    const failedIds = new Set(failed.map((item) => item.id));

    queue.filter((item) => !failedIds.has(item.id)).forEach(release);
    setSucceeded((count) => count + saved);
    setQueue(failed);
    setSelected(failed[0]?.id ?? '');
    running.current = false;
    setPhase('result');
  }

  const preventDismiss = (event: Event) => event.preventDefault();

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      {phase !== 'result' && (
        <DialogContent
          className="photo-upload-dialog dashboard-form-fields"
          showCloseButton={phase === 'setup' && !validating}
          onPointerDownOutside={preventDismiss}
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            requestClose();
          }}
        >
          <DialogTitle asChild>
            <h3 className="photo-dialog-title">批次上傳活動照片</h3>
          </DialogTitle>
          <DialogDescription>
            已儲存 {used} / {EVENT_PHOTO_LIMIT} 張 · 剩餘 {remaining} 張
          </DialogDescription>
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            aria-label="選取照片"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              void takeFiles(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
          {queue.length === 0 && <div
            className="photo-dropzone"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void takeFiles(Array.from(event.dataTransfer.files));
            }}
          >
            <CloudUpload size={32} aria-hidden="true" />
            <p>拖曳照片至此，或選擇檔案</p>
            <small>JPEG、PNG、WebP · 每張最多 5 MiB</small>
            <Button type="button" variant="outline" disabled={validating} onClick={() => picker.current?.click()}>
              選擇照片
            </Button>
          </div>}
          {validating && <p role="status">正在檢查照片…</p>}
          {invalid > 0 && (
            <div className="photo-upload-warning" role="alert">
              <AlertCircle size={20} aria-hidden="true" />
              <span>有 {invalid} 張照片不符合上傳檔案規則，請再重新選取</span>
              <Button
                type="button"
                variant="plain"
                aria-label="關閉檔案提示"
                onClick={() => setInvalid(0)}
              >
                <X size={18} aria-hidden="true" />
              </Button>
            </div>
          )}
          {selectionCapped && (
            <p role="alert">
              一次最多選取 {EVENT_PHOTO_LIMIT} 張，超出佇列上限的檔案未加入。
            </p>
          )}
          {queue.length > 0 && (
            <>
              <section>
                <h4>照片佇列（{queue.length}）</h4>
                <div className="photo-upload-workspace">
                  <SortablePhotoGrid
                    items={queue}
                    identify={(item) => item.id}
                    label="照片佇列"
                    className="photo-grid photo-grid--queue"
                    sortable={queue.length > 1}
                    trailingItem={<PhotoAddCard
                      label="選擇照片"
                      icon={<CloudUpload size={24} aria-hidden="true" />}
                      detail="可拖曳檔案 · JPEG、PNG、WebP · 每張最多 5 MiB"
                      disabled={validating || queue.length >= EVENT_PHOTO_LIMIT}
                      onClick={() => picker.current?.click()}
                      onFiles={(files) => void takeFiles(files)}
                    />}
                    onSort={(ids) => {
                      const byId = new Map(
                        queue.map((item) => [item.id, item]),
                      );

                      setQueue(ids.map((id) => byId.get(id)!));
                    }}
                    card={(item, index, handle) => (
                      <PhotoCard
                        image={item.image}
                        name={item.file.name}
                        category={item.category}
                        summary={item.summary}
                        active={selected === item.id}
                        handle={handle}
                        preview={(trigger) => {
                          previewTrigger.current = trigger;
                          setPreviewIndex(index);
                        }}
                        edit={() => setSelected(item.id)}
                        remove={() => remove(item)}
                      />
                    )}
                  />
                  {selection && (
                    <aside className="photo-upload-editor">
                      <h4>單張照片設定</h4>
                      <p
                        className="photo-card__line"
                        title={selection.file.name}
                      >
                        {selection.file.name}
                      </p>
                      <small>
                        {(selection.file.size / 1024 / 1024).toFixed(2)} MiB
                      </small>
                      <PhotoMetadataFields
                        key={selection.id}
                        value={selection}
                        choices={categories}
                        onCreate={(name) =>
                          setDraftCategories((current) => [...current, name])
                        }
                        onChange={({ category, summary }) =>
                          setQueue((current) =>
                            current.map((item) =>
                              item.id === selection.id
                                ? { ...item, category, summary }
                                : item,
                            ),
                          )
                        }
                      />
                      <div className="photo-dialog-actions">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!canApplyMetadata}
                          onClick={() => {
                            if (!canApplyMetadata) return;
                            setQueue((current) =>
                              current.map((item) =>
                                item.id === selection.id || item.category.trim()
                                  ? item
                                  : {
                                      ...item,
                                      category: selection.category,
                                      summary: item.summary.trim()
                                        ? item.summary
                                        : selection.summary,
                                    },
                              ),
                            );
                          }}
                        >
                          套用到未設定的照片上
                        </Button>
                      </div>
                    </aside>
                  )}
                </div>
              </section>
              {overCapacity && (
                <p role="alert">
                  超出剩餘名額 {queue.length - remaining}{' '}
                  張，請從佇列移除多選的照片。
                </p>
              )}
              {uncategorized > 0 && (
                <p>還有 {uncategorized} 張照片需要指定分類。</p>
              )}
            </>
          )}
          <div className="photo-dialog-actions photo-upload-footer">
            <Button
              type="button"
              variant="outline"
              disabled={validating || phase !== 'setup'}
              onClick={requestClose}
            >
              取消
            </Button>
            {queue.length > 0 && (
              <Button
                type="button"
                variant="primary"
                disabled={!canStartUpload}
                onClick={upload}
              >
                開始上傳 {queue.length} 張照片
              </Button>
            )}
          </div>
        </DialogContent>
      )}
      {previewIndex !== null && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) closePreview();
          }}
        >
          <DialogContent
            className="photo-queue-lightbox"
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              previewTrigger.current?.focus();
            }}
          >
            <DialogTitle className="sr-only">待上傳照片預覽</DialogTitle>
            <PhotoLightbox
              photos={queue.map(({ image }) => image)}
              index={previewIndex}
              close={closePreview}
              contained
            />
          </DialogContent>
        </Dialog>
      )}
      {discard && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setDiscard(false);
          }}
        >
          <DialogContent>
            <DialogTitle>捨棄這次選取的照片？</DialogTitle>
            <DialogDescription>
              尚未送出的照片及編輯內容會清除。
            </DialogDescription>
            <div className="photo-dialog-actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDiscard(false)}
              >
                繼續編輯
              </Button>
              <Button type="button" variant="primary" onClick={close}>
                捨棄並關閉
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {phase !== 'setup' && (
        <Dialog
          key={phase}
          open
          onOpenChange={(open) => {
            if (!open && phase === 'result') close();
          }}
        >
          <DialogContent
            className="photo-upload-result"
            showCloseButton={phase === 'result'}
            onPointerDownOutside={preventDismiss}
            onEscapeKeyDown={preventDismiss}
          >
            {phase === 'uploading' ? (
              <div
                className="photo-upload-progress"
                role="status"
                aria-live="polite"
                aria-busy="true"
              >
                <span
                  className="full-screen-loading__spinner"
                  aria-hidden="true"
                />
                <DialogTitle asChild>
                  <h3 className="photo-dialog-title">正在上傳照片…</h3>
                </DialogTitle>
                <DialogDescription>
                  本輪處理 {progress.total} 張，已處理 {progress.done} 張
                </DialogDescription>
              </div>
            ) : (
              <div className="photo-result-body">
                {queue.length ? (
                  <AlertCircle
                    size={48}
                    className="photo-result-warning"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    size={48}
                    className="photo-result-success"
                    aria-hidden="true"
                  />
                )}
                <DialogTitle asChild>
                  <h3 className="photo-dialog-title">
                    {!queue.length
                      ? '上傳完成'
                      : succeeded
                        ? '上傳完成，部分照片未成功'
                        : '照片上傳失敗'}
                  </h3>
                </DialogTitle>
                <DialogDescription>
                  {queue.length
                    ? '成功 ' + succeeded + ' 張 · 失敗 ' + queue.length + ' 張'
                    : succeeded + ' 張照片已成功加入。'}
                </DialogDescription>
                {queue.length > 0 && (
                  <ul className="photo-upload-errors">
                    {queue.map((item) => (
                      <li key={item.id}>
                        {item.file.name} · {item.error}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="photo-dialog-actions">
                  {queue.length > 0 && (
                    <Button type="button" variant="primary" onClick={upload}>
                      重新上傳失敗的 {queue.length} 張
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant={queue.length ? 'outline' : 'primary'}
                    onClick={close}
                  >
                    完成
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </Dialog>
  );
}
