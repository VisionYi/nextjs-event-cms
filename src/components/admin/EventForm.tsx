'use client';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import dynamic from 'next/dynamic';
import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import EventHero from '@/components/EventHero';
import { slugSchema } from '@/contracts/events';
import { useRouter } from 'next/navigation';
import { saveEventAction, setPublishedAction } from '@/actions/cms';
import { DEFAULT_EVENT_COVER } from '@/lib/image-assets';
import { COVER_MAX_BYTES } from '@/lib/local-cover';
import type { ImageAsset } from '@/lib/types';
import ActivityImage from '@/components/ActivityImage';
import type { CmsFields } from '@/contracts/cms';
import { sortTimeline } from '@/lib/event-media';
import { Badge } from '@/components/ui/badge';

const ArticleEditor = dynamic(() => import('./ArticleEditor'), {
  ssr: false,
  loading: () => <p>載入文章編輯器…</p>,
});

type TimelineItem = NonNullable<CmsFields['timeline']>[number];

type SaveLocation = 'header' | 'footer' | 'photos';

const emptyVideo = { url: '', description: '' };

function EventFormSession({
  initial,
  slug: originalSlug = '',
  expected,
  published = false,
  categories,
  album,
  onCreated,
}: {
  initial: CmsFields & { cover: ImageAsset; videoCover?: ImageAsset };
  slug?: string;
  expected?: string;
  published?: boolean;
  categories: string[];
  album?: ReactNode;
  onCreated: () => void;
}) {
  const router = useRouter();
  const {
    cover: initialCover,
    videoCover: initialVideoCover,
    ...initialFields
  } = initial;
  const [value, setValue] = useState<CmsFields>(initialFields);
  const [cover, setCover] = useState(initialCover);
  const [coverFile, setCoverFile] = useState<File>();
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [videoCover, setVideoCover] = useState(initialVideoCover);
  const [videoFile, setVideoFile] = useState<File>();
  const [videoPreview, setVideoPreview] = useState<string>();
  const [resetVideoCover, setResetVideoCover] = useState(false);
  const [version, setVersion] = useState(expected);
  const [formError, setFormError] = useState<{
    field: string;
    message: string;
  }>();
  const videoInput = useRef<HTMLInputElement>(null);
  const coverSelections = useRef({ cover: 0, videoCover: 0 });
  const pendingCovers = useRef(new Set<string>());
  const [resetCover, setResetCover] = useState(false);
  const coverInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
  useEffect(
    () => () => {
      if (videoPreview) URL.revokeObjectURL(videoPreview);
    },
    [videoPreview],
  );
  const [timeline, setTimeline] = useState(() =>
    (initial.timeline ?? []).map((item, id) => ({ ...item, id })),
  );
  const nextTimelineId = useRef(timeline.length);
  const video = value.video ?? emptyVideo;
  const [slug, setSlug] = useState(originalSlug);
  const [dirty, setDirty] = useState(false);
  const [newCategory, setNewCategory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saveLocation, setSaveLocation] = useState<SaveLocation>('footer');
  const openingDraft = useRef(false);

  useLayoutEffect(() => {
    // Next.js preserves the form state when its route is hidden.
    return () => setMessage((current) => current === '已儲存。' ? '' : current);
  }, []);

  function update(key: keyof CmsFields, next: unknown) {
    setValue((old) => ({ ...old, [key]: next }));
    setDirty(true);
    if (formError?.field === key) setFormError(undefined);
  }

  function editTimeline(id: number, field: keyof TimelineItem, next: string) {
    setTimeline((rows) =>
      rows.map((row) => (row.id === id ? { ...row, [field]: next } : row)),
    );
    setDirty(true);
  }

  function addTimelineItem() {
    const id = nextTimelineId.current++;
    const currentTime = new Date().toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Taipei',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });

    setTimeline((rows) => {
      const previousTime = rows.at(-1)?.time;
      let time = currentTime;

      if (previousTime) {
        const [hour, minute] = previousTime.split(':');

        time = `${String((Number(hour) + 1) % 24).padStart(2, '0')}:${minute}`;
      }

      return [...rows, { id, time, title: '', description: '' }];
    });
    setDirty(true);
  }

  function selectCover(file: File, isVideo: boolean) {
    const field = isVideo ? 'videoCover' : 'cover';
    const selection = ++coverSelections.current[field];

    pendingCovers.current.delete(field);

    if (
      !file.size ||
      file.size > COVER_MAX_BYTES ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    ) {
      setFormError({
        field,
        message: '請選擇 5 MiB 以內的 JPEG、PNG 或 WebP 圖片。',
      });

      return;
    }

    pendingCovers.current.add(field);
    const url = URL.createObjectURL(file);
    const image = new window.Image();

    image.onload = () => {
      if (selection !== coverSelections.current[field]) {
        URL.revokeObjectURL(url);

        return;
      }
      pendingCovers.current.delete(field);
      if (isVideo) {
        setVideoFile(file);
        setVideoPreview(url);
        setResetVideoCover(false);
      } else {
        setCoverFile(file);
        setPreviewUrl(url);
        setResetCover(false);
      }
      setFormError(undefined);
      setMessage('');
      setDirty(true);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      if (selection === coverSelections.current[field]) {
        pendingCovers.current.delete(field);
        setFormError({ field, message: '無法讀取這張圖片，請重新選擇。' });
      }
    };
    image.src = url;
  }

  async function submit(location: SaveLocation) {
    if (busy || openingDraft.current) return;
    setSaveLocation(location);
    setMessage('');
    if (pendingCovers.current.size) {
      setMessage('封面預覽處理中，請稍後再試。');

      return;
    }
    setFormError(undefined);
    if (!originalSlug && !slugSchema.safeParse(slug).success) {
      setFormError({
        field: 'slug',
        message: '請輸入最多 80 字的小寫英數或連字號。',
      });

      return;
    }
    if (value.endTime <= value.startTime) {
      setFormError({ field: 'endTime', message: '結束時間須晚於開始時間。' });

      return;
    }
    setBusy(true);
    setMessage('儲存中…');
    const payload = new FormData();

    payload.set(
      'fields',
      JSON.stringify({
        ...value,
        video,
        resetVideoCover,
        resetCover,
        timeline: timeline.map(({ time, title, description }) => ({
          time,
          title,
          description,
        })),
      }),
    );
    if (coverFile) payload.set('cover', coverFile);
    if (videoFile) payload.set('videoCover', videoFile);
    try {
      const result = await saveEventAction(slug, payload, version);

      if (!result.ok) {
        if ('field' in result && result.field)
          setFormError({ field: result.field, message: result.message });
        else setMessage(result.message);

        return;
      }
      setCover(result.data.cover);
      setVideoCover(result.data.videoCover);
      setVideoFile(undefined);
      setVideoPreview(undefined);
      setResetVideoCover(false);
      if ('version' in result.data && result.data.version) setVersion(result.data.version);

      setCoverFile(undefined);
      setPreviewUrl(undefined);
      setResetCover(false);
      if (coverInput.current) coverInput.current.value = '';
      setTimeline((rows) => sortTimeline(rows));
      setDirty(false);
      if (!originalSlug) {
        openingDraft.current = true;
        const photoIntent = location === 'photos' ? '#upload-photos' : '';

        onCreated();
        router.replace(`/admin/events/${result.data.slug}/edit${photoIntent}`);

        return;
      }
      router.refresh();
      setMessage('已儲存。');
    } catch {
      setMessage('活動儲存失敗，請稍後重試。');
    } finally {
      if (!openingDraft.current) setBusy(false);
    }
  }

  async function publish(location: 'header' | 'footer') {
    if (busy) return;
    setSaveLocation(location);
    if (pendingCovers.current.size) {
      setMessage('封面預覽處理中，請稍後再試。');

      return;
    }
    if (dirty) {
      setMessage('請先儲存修改，再變更發布狀態。');

      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await setPublishedAction(slug, version, !published);

      if (!result.ok) setMessage(result.message);
      else {
        setVersion(result.data);
        router.refresh();
        setMessage(published ? '已下架。' : '已發布。');
      }
    } catch {
      setMessage('無法確認活動狀態，請稍後重試。');
    } finally {
      setBusy(false);
    }
  }

  function errorFor(field: string) {
    return formError?.field === field ? (
      <p id={`event-error-${field}`} role="alert">
        {formError.message}
      </p>
    ) : null;
  }

  function errorAttributes(field: string) {
    return formError?.field === field
      ? {
          'aria-invalid': true as const,
          'aria-describedby': `event-error-${field}`,
        }
      : {};
  }

  function fileControlButton(isVideo: boolean) {
    const ref = isVideo ? videoInput : coverInput;
    const label = isVideo ? '替換影片封面' : '替換活動封面';

    return (
      <>
        <input
          hidden
          ref={ref}
          type="file"
          aria-label={isVideo ? '上傳影片封面' : '上傳封面圖'}
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];

            if (file) selectCover(file, isVideo);
            event.target.value = '';
          }}
        />
        <Button type="button" onClick={() => ref.current?.click()}>
          {label}
        </Button>
      </>
    );
  }

  const saveLabel = published ? '全部儲存並更新' : '全部儲存成草稿';

  function feedback(location: SaveLocation) {
    return <p className="admin-editor-feedback" role="status" aria-live="polite">
      {saveLocation === location ? message : ''}
    </p>;
  }

  function activityActions(location: 'header' | 'footer') {
    return (
      <div
        className={location === 'header' ? 'admin-editor-heading-actions' : 'admin-editor-action-row'}
        role="group"
        aria-label={location === 'header' ? '頁首活動操作' : '頁尾活動操作'}
      >
        {feedback(location)}
        <Button type="submit" value={location} variant="primary" disabled={busy}>{saveLabel}</Button>
        {expected && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void publish(location)}>
            {published ? '活動下架' : '活動發布'}
          </Button>
        )}
      </div>
    );
  }

  const shownCover = resetCover ? DEFAULT_EVENT_COVER : cover;
  const shownVideo = videoPreview
    ? { ...DEFAULT_EVENT_COVER, src: videoPreview, alt: '影片封面預覽' }
    : resetVideoCover
      ? undefined
      : videoCover;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const source = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');

        void submit(source === 'header' || source === 'photos' ? source : 'footer');
      }}
    >
      <div className="admin-editor-heading">
        <h2>{originalSlug ? '編輯活動' : '新增活動'}</h2>
        {originalSlug ? (
          <>
            <span>活動代碼:</span>
            <Badge variant={'primary'}>{originalSlug}</Badge>
          </>
        ) : (
          <>
            <span>活動代碼：</span>
            <Input
              aria-label="活動代碼："
              aria-describedby="event-slug-hint"
              placeholder="例如 forest-day"
              value={slug}
              maxLength={80}
              title="活動代碼也是公開網址的一部分"
              {...errorAttributes('slug')}
              onChange={(event) => {
                setSlug(event.target.value);
                setDirty(true);
                setFormError(undefined);
              }}
            />
            <small id="event-slug-hint">將用於公開網址</small>
            {errorFor('slug')}
          </>
        )}
        {originalSlug && activityActions('header')}
      </div>
      <p>
        {published ? '已發布：儲存會立即更新公開內容。' : '草稿：尚未公開。'}
      </p>
      <div className="admin-editor-grid admin-editor-grid--basic">
        <fieldset
          disabled={busy}
          className="admin-editor-fields"
          aria-label="基本資料"
        >
          <label>
            活動標題{' '}
            <Input
              required
              placeholder="心靈饗宴｜主題 xxx"
              value={value.title}
              onChange={(e) => update('title', e.target.value)}
            />
          </label>
          <label>
            活動摘要{' '}
            <Textarea
              rows={2}
              compact
              value={value.excerpt}
              onChange={(e) => update('excerpt', e.target.value)}
            />
          </label>
          <div className="admin-editor-row admin-editor-row--date">
            <label>
              活動日期{' '}
              <Input
                type="date"
                required
                value={value.date}
                onChange={(e) => update('date', e.target.value)}
              />
            </label>
            <label>
              開始時間{' '}
              <Input
                type="time"
                required
                value={value.startTime}
                onChange={(e) => update('startTime', e.target.value)}
              />
            </label>
            <label>
              結束時間{' '}
              <Input
                type="time"
                aria-label="結束時間"
                required
                value={value.endTime}
                {...errorAttributes('endTime')}
                onChange={(e) => update('endTime', e.target.value)}
              />
              {errorFor('endTime')}
            </label>
          </div>
          <div className="admin-editor-row">
            <div>
              <label>
                活動分類{' '}
                <NativeSelect
                  aria-label="活動分類"
                  required
                  value={newCategory ? '__new__' : value.category}
                  onChange={(e) => {
                    const adding = e.target.value === '__new__';

                    setNewCategory(adding);
                    update('category', adding ? '' : e.target.value);
                  }}
                >
                  <NativeSelectOption value="" disabled>
                    請選擇分類
                  </NativeSelectOption>
                  {[...new Set([...categories, initial.category])]
                    .filter(Boolean)
                    .map((category) => (
                      <NativeSelectOption key={category} value={category}>
                        {category}
                      </NativeSelectOption>
                    ))}
                  <NativeSelectOption value="__new__">
                    新增分類…
                  </NativeSelectOption>
                </NativeSelect>
              </label>
              {newCategory && (
                <Input
                  aria-label="新增分類名稱"
                  required
                  placeholder="輸入新分類"
                  value={value.category}
                  onChange={(e) => update('category', e.target.value)}
                />
              )}
            </div>
            <label>
              活動地點{' '}
              <Input
                required
                value={value.location}
                onChange={(e) => update('location', e.target.value)}
              />
            </label>
            <label>
              參與人數{' '}
              <Input
                type="number"
                required
                min={0}
                value={value.participantCount}
                onChange={(e) =>
                  update('participantCount', Number(e.target.value))
                }
              />
            </label>
          </div>
        </fieldset>
        <fieldset
          disabled={busy}
          className="admin-editor-cover"
          aria-labelledby="activity-cover-label"
        >
          <EventHero
            preview
            event={{
              ...value,
              code: value.code || slug || '…',
              cover: { ...shownCover, src: previewUrl ?? shownCover.src },
            }}
          />
          <div className="mt-3 flex items-center gap-3">
            <span id="activity-cover-label" className="me-auto">
              活動封面 16:9
            </span>
            {fileControlButton(false)}
            <Button
              type="button"
              onClick={() => {
                coverSelections.current.cover++;
                pendingCovers.current.delete('cover');
                setCoverFile(undefined);
                setPreviewUrl(undefined);
                setResetCover(true);
                setFormError(undefined);
                setDirty(true);
              }}
            >
              恢復預設封面
            </Button>
          </div>
          {errorFor('cover')}
        </fieldset>
      </div>
      <div className="admin-editor-grid">
        <div
          className="admin-editor-article"
          role="region"
          aria-labelledby="activity-content-heading"
        >
          <h3
            id="activity-content-heading"
            className="admin-event-section-heading"
          >
            活動內容
          </h3>
          <p>作者：{initial.article.author}</p>
          <ArticleEditor
            initialValue={initial.article.bodyHtml}
            disabled={busy}
            onChange={(html) => {
              if (html !== value.article.bodyHtml)
                update('article', { ...value.article, bodyHtml: html });
            }}
          />
        </div>
        <fieldset
          disabled={busy}
          className="admin-editor-timeline"
          aria-labelledby="activity-timeline-heading"
        >
          <h3
            id="activity-timeline-heading"
            className="admin-event-section-heading"
          >
            活動時間軸
          </h3>
          {timeline.map((row, index) => (
            <div
              className="admin-timeline-line"
              key={row.id}
              role="group"
              aria-label={`第 ${index + 1} 筆`}
            >
              <div className="admin-timeline-fields">
                <label className="flex-1">
                  時間軸 ({index + 1})
                  <Input
                    type="time"
                    required
                    value={row.time}
                    onChange={(e) =>
                      editTimeline(row.id, 'time', e.target.value)
                    }
                  />
                </label>
                <label className="flex-1">
                  標題
                  <Input
                    required
                    value={row.title}
                    onChange={(e) =>
                      editTimeline(row.id, 'title', e.target.value)
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  aria-label={`移除第 ${index + 1} 筆`}
                  onClick={() => {
                    setTimeline((rows) =>
                      rows.filter((item) => item.id !== row.id),
                    );
                    setDirty(true);
                  }}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </div>
              <label>
                說明
                <Textarea
                  compact
                  rows={2}
                  value={row.description}
                  onChange={(e) =>
                    editTimeline(row.id, 'description', e.target.value)
                  }
                />
              </label>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            onClick={addTimelineItem}
          >
            <Plus size={16} aria-hidden="true" />
            新增時間軸項目
          </Button>
        </fieldset>
      </div>
      <div className="admin-editor-grid">
        {album ?? (
          <section aria-labelledby="activity-photos-placeholder-heading">
            <h3
              id="activity-photos-placeholder-heading"
              className="admin-event-section-heading"
            >
              活動照片
            </h3>
            <p>填好活動必填資料即可上傳，活動會先儲存為草稿。</p>
            <div className="admin-editor-action-row">
              <Button type="submit" value="photos" variant="primary" rounded disabled={busy}>
                <Plus size={18} aria-hidden="true" />
                {busy && saveLocation === 'photos' ? '儲存草稿中…' : '上傳照片'}
              </Button>
              {feedback('photos')}
            </div>
          </section>
        )}
        <fieldset
          className="admin-editor-video"
          disabled={busy}
          aria-labelledby="activity-video-heading"
        >
          <h3
            id="activity-video-heading"
            className="admin-event-section-heading"
          >
            活動精選影片
          </h3>
          <label>
            YouTube 影片連結{' '}
            <Input
              type="url"
              aria-label="YouTube 影片連結"
              placeholder="https://www.youtube.com/watch?v=..."
              value={video.url}
              {...errorAttributes('video')}
              onChange={(e) =>
                update('video', { ...video, url: e.target.value })
              }
            />
            {errorFor('video')}
          </label>
          <label>
            影片摘要{' '}
            <Textarea
              compact
              rows={3}
              value={video.description}
              onChange={(e) =>
                update('video', { ...video, description: e.target.value })
              }
            />
          </label>
          <ActivityImage
            image={
              shownVideo ?? { ...shownCover, src: previewUrl ?? shownCover.src }
            }
            className="admin-cover__preview"
          />
          <div className="admin-form-actions">
            {fileControlButton(true)}
            {shownVideo && (
              <Button
                type="button"
                onClick={() => {
                  coverSelections.current.videoCover++;
                  pendingCovers.current.delete('videoCover');
                  setVideoFile(undefined);
                  setVideoPreview(undefined);
                  setResetVideoCover(true);
                  setFormError(undefined);
                  setDirty(true);
                }}
              >
                移除影片封面
              </Button>
            )}
          </div>
          {errorFor('videoCover')}
        </fieldset>
      </div>
      {formError &&
        !['slug', 'endTime', 'cover', 'videoCover', 'video'].includes(
          formError.field,
        ) && <p role="alert">{formError.message}</p>}
      {activityActions('footer')}
    </form>
  );
}

export default function EventForm(props: Omit<Parameters<typeof EventFormSession>[0], 'onCreated'>) {
  const [generation, setGeneration] = useState(0);

  return <EventFormSession key={generation} {...props} onCreated={() => setGeneration((value) => value + 1)} />;
}
