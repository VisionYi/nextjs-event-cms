'use client';

import { useRouter } from 'next/navigation';
import { Archive, ArrowUpFromLine, ExternalLink, Star } from 'lucide-react';
import { useState, useTransition } from 'react';
import { setEventFeaturedAction, setPublishedAction } from '@/actions/cms';
import { Button } from '@/components/ui/button';

export default function EventRowActions({ slug, title, published, featured, version }: {
  slug: string; title: string; published: boolean; featured: boolean; version: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const action = published ? '下架' : '發布';
  const StatusIcon = published ? Archive : ArrowUpFromLine;

  function update(change: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    startTransition(async () => {
      setError('');
      try {
        const result = await change();

        if (result.ok) router.refresh();
        else setError(result.message);
      } catch {
        setError('活動狀態更新失敗，請稍後重試。');
      }
    });
  }

  return <>
    <div className="admin-row-actions">
      {published && !pending ? (
        <Button asChild variant="outline" size="icon" className="admin-icon-action">
          <a href={`/events/${slug}`} target="_blank" rel="noopener noreferrer"
            aria-label={`查看公開活動 ${title}（另開分頁）`} title="查看公開活動（另開分頁）">
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </Button>
      ) : (
        <Button type="button" variant="outline" size="icon" className="admin-icon-action" disabled
          aria-label={`查看公開活動 ${title}`} title={published ? '更新中' : '發布後即可查看公開活動'}>
          <ExternalLink size={16} aria-hidden="true" />
        </Button>
      )}
      <Button type="button" variant="outline" size="icon" className="admin-icon-action admin-feature-action" disabled={pending}
        aria-label={`首頁精選 ${title}`} aria-pressed={featured} title={featured ? '取消首頁精選' : '加入首頁精選'}
        onClick={() => update(() => setEventFeaturedAction(slug, !featured))}>
        <Star size={16} fill={featured ? 'currentColor' : 'none'} aria-hidden="true" />
      </Button>
      <Button type="button" variant="outline" size="icon" className="admin-icon-action" disabled={pending}
        aria-label={`${action} ${title}`} title={action}
        onClick={() => update(() => setPublishedAction(slug, version, !published))}>
        <StatusIcon size={16} aria-hidden="true" />
      </Button>
    </div>
    {error && <p role="alert">{error}</p>}
  </>;
}
