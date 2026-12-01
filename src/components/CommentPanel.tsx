'use client';

import { Textarea } from '@/components/ui/textarea';
import { ACTION_CODES } from '@/lib/constants';
import { profileSetupPath } from '@/lib/member-policy';
import Link from 'next/link';
import { MessageSquareText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './ui/dialog';
import { formatCommentDate } from '@/lib/date';
import type { CommentPage, CommentView } from '@/contracts/comments';
import {
  createCommentAction,
  deleteCommentAction,
  setCommentLikedAction,
} from '@/actions/comments';

export default function CommentPanel({
  eventId,
  slug,
  data,
  needsProfile = false,
}: {
  eventId: string;
  slug: string;
  data: CommentPage;
  needsProfile?: boolean;
}) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const requestId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [target, setTarget] = useState<CommentView | null>(null);
  const pending = busy || refreshing;

  function href(page: number) {
    return `/events/${slug}${page > 1 ? `?commentPage=${page}` : ''}#comments`;
  }

  async function run(
    work: () => ReturnType<typeof createCommentAction>,
    created = false,
  ) {
    setBusy(true);
    setError('');
    try {
      const result = await work();

      if (!result.ok) {
        if (created && result.code === ACTION_CODES.conflict) requestId.current = null;
        setError(result.message);

        return;
      }
      if (created) {
        setBody('');
        requestId.current = null;
      }
      const previousPage = !!target && data.comments.length === 1 && data.page > 1;

      setTarget(null);
      startTransition(() => {
        if (created && data.page !== 1) router.replace(href(1));
        if (previousPage) router.replace(href(data.page - 1));
        router.refresh();
      });
    } catch {
      setError('連線失敗，請重試；尚未送出的內容已保留。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="comments" className="detail-card detail-comments">
      <div className="detail-section-title"><MessageSquareText size={24} aria-hidden="true"/><h2>活動心得與留言（{data.total}）</h2></div>
      {data.canInteract ? (
        <form
          className="flex flex-col gap-2 items-start mb-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!body.trim()) return;
            requestId.current ??= crypto.randomUUID();
            void run(
              () =>
                createCommentAction({
                  eventId,
                  body,
                  requestId: requestId.current,
                }),
              true,
            );
          }}
        >
          <label htmlFor="comment-body">分享活動心得</label>
          <Textarea
            id="comment-body"
            maxLength={1000}
            required
            value={body}
            disabled={pending}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
          />
          <p>{body.length}／1,000</p>
          <Button disabled={pending || !body.trim()} type="submit" variant={'secondary'}>
            送出留言
          </Button>
        </form>
      ) : (
        <p>
          留言公開閱讀，登入並完成帳戶資料後可以留言與按讚。{' '}
          {needsProfile ? (
            <Link href={profileSetupPath(href(data.page))}>完成帳戶資料</Link>
          ) : (
            <Link href={`/login?returnTo=${encodeURIComponent(href(data.page))}`}>使用 Google 登入</Link>
          )}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <ul className="comment-list">
        {data.comments.map((c) => (
          <li className="comment-list__item" key={c.id}>
            <div className="comment-list__header">
              <strong>{c.author}</strong>
              <time dateTime={c.createdAt}>
                {formatCommentDate(c.createdAt)}
              </time>
            </div>
            <p className="comment-list__body">{c.body}</p>
            {data.canInteract ? (
              <Button
                variant={'ghost'}
                disabled={pending}
                aria-pressed={c.likedByMe}
                aria-label={`${c.likedByMe ? '取消按讚' : '按讚'} ${c.author}的留言`}
                onClick={() =>
                  void run(() =>
                    setCommentLikedAction({
                      eventId,
                      commentId: c.id,
                      liked: !c.likedByMe,
                    }),
                  )
                }
              >
                {c.likedByMe ? '♥' : '♡'} {c.likes}
              </Button>
            ) : (
              <span>♡ {c.likes}</span>
            )}
            {c.canDelete && (
              <Button variant={'ghost'} disabled={pending} onClick={() => setTarget(c)}>
                {c.own ? '刪除' : '移除留言'}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!data.total && <p>目前沒有留言，歡迎分享第一則心得。</p>}
      {data.pages > 1 && (
        <nav aria-label="留言分頁">
          {data.page > 1 && <Link href={href(data.page - 1)}>上一頁</Link>}
          <span>
            第 {data.page}／{data.pages} 頁
          </span>
          {data.page < data.pages && (
            <Link href={href(data.page + 1)}>下一頁</Link>
          )}
        </nav>
      )}
      <Dialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open && !pending) setTarget(null);
        }}
      >
        <DialogContent>
          <DialogTitle>{target?.own ? '刪除留言' : '移除留言'}</DialogTitle>
          <DialogDescription>
            留言原文與所有讚將移除，無法還原。確定繼續？
          </DialogDescription>
          {error && <p role="alert">{error}</p>}
          <DialogFooter>
            <Button disabled={pending} onClick={() => setTarget(null)}>
              取消
            </Button>
            <Button
              variant={'destructive'}
              disabled={pending}
              onClick={() =>
                target &&
                void run(() =>
                  deleteCommentAction({ eventId, commentId: target.id }),
                )
              }
            >
              確認刪除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
