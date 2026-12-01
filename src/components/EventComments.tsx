import { getActor, InactiveMemberError } from '@/services/auth';
import { getCommentPage } from '@/services/comments';
import type { CommentPage } from '@/contracts/comments';
import CommentPanel from './CommentPanel';

export default async function EventComments({
  eventId,
  slug,
  page,
}: {
  eventId: string;
  slug: string;
  page: number;
}) {
  let data: CommentPage | null = null;
  let needsProfile = false;

  try {
    let actor: Awaited<ReturnType<typeof getActor>> = null;

    try {
      actor = await getActor();
    } catch (error) {
      if (!(error instanceof InactiveMemberError)) throw error;
    }
    needsProfile = !!actor && !actor.profileComplete;
    data = await getCommentPage(eventId, page, actor?.profileComplete ? actor : null);
  } catch {
    console.error('Comment read unavailable');
  }
  if (!data)
    return (
      <section id="comments" className="detail-card detail-comments">
        <h2>活動心得與留言</h2>
        <p role="alert">留言載入失敗，請重新整理頁面；活動內容仍可瀏覽。</p>
      </section>
    );

  return <CommentPanel eventId={eventId} slug={slug} data={data} needsProfile={needsProfile} />;
}
