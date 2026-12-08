import 'server-only';
import { ROLES, ACTION_CODES, AUDIT_ACTIONS, AUDIT_TARGETS } from '@/lib/constants';
import { randomUUID } from 'node:crypto';
import { getDb } from '@/prisma/db';
import { hasRole } from '@/lib/member-policy';
import {
  createCommentSchema,
  deleteCommentSchema,
  likeCommentSchema,
  type CommentPage,
} from '@/contracts/comments';
import { CmsError } from './cms';
import type { Tx } from './event-writes';

export type CommentActor = { id: string; role: string };

async function interaction<T>(
  actorId: string,
  eventId: string,
  work: (tx: Tx, actor: CommentActor) => Promise<T>,
) {
  return getDb().transaction(async (tx) => {
    const actor = await tx.orm.public.Members.where({ id: actorId })
      .forUpdate()
      .first();

    if (!actor?.active || !hasRole(actor.role, ROLES.member))
      throw new CmsError(ACTION_CODES.forbidden, '目前無法使用會員互動。');
    const event = await tx.orm.public.Events.where({ id: eventId })
      .forUpdate()
      .first();

    if (!event?.published)
      throw new CmsError(ACTION_CODES.notFound, '活動尚未公開或已下架。');

    return work(tx, actor);
  });
}

export async function createComment(actorId: string, input: unknown) {
  const data = createCommentSchema.parse(input);

  return interaction(actorId, data.eventId, async (tx) => {
    const old = await tx.orm.public.Comments.where({
      authorId: actorId,
      requestId: data.requestId,
    }).first();

    if (old) {
      if (
        old.deletedAt ||
        old.body !== data.body ||
        old.eventId !== data.eventId
      )
        throw new CmsError(ACTION_CODES.conflict, '此提交已處理，請重新輸入留言。');

      return old.id;
    }
    const id = randomUUID();

    await tx.orm.public.Comments.create({
      ...data,
      id,
      authorId: actorId,
      deletedAt: null,
      deletedBy: null,
    });

    return id;
  });
}

export async function deleteComment(actorId: string, input: unknown) {
  const data = deleteCommentSchema.parse(input);

  return interaction(actorId, data.eventId, async (tx, actor) => {
    const comment = await tx.orm.public.Comments.where({ id: data.commentId })
      .forUpdate()
      .first();

    if (!comment || comment.eventId !== data.eventId)
      throw new CmsError(ACTION_CODES.notFound, '找不到留言。');
    if (comment.authorId !== actorId && !hasRole(actor.role, ROLES.admin))
      throw new CmsError(ACTION_CODES.forbidden, '只能刪除自己的留言。');
    if (comment.deletedAt) return;
    await tx.orm.public.CommentLikes.where({ commentId: comment.id }).deleteAll();
    await tx.orm.public.Comments.where({ id: comment.id }).update({
      body: null,
      deletedAt: new Date(),
      deletedBy: actorId,
    });
    if (comment.authorId !== actorId)
      await tx.orm.public.AdminAuditLogs.create({
        id: randomUUID(),
        actorId,
        action: AUDIT_ACTIONS.commentRemove,
        targetType: AUDIT_TARGETS.comment,
        targetId: comment.id,
        summary: { eventId: comment.eventId, authorId: comment.authorId },
      });
  });
}

export async function setCommentLiked(actorId: string, input: unknown) {
  const data = likeCommentSchema.parse(input);

  return interaction(actorId, data.eventId, async (tx) => {
    const comment = await tx.orm.public.Comments.where({ id: data.commentId })
      .forUpdate()
      .first();

    if (!comment || comment.eventId !== data.eventId || comment.deletedAt)
      throw new CmsError(ACTION_CODES.notFound, '留言不存在或已刪除。');
    const where = { commentId: comment.id, memberId: actorId };
    const old = await tx.orm.public.CommentLikes.where(where).first();

    if (data.liked && !old)
      await tx.orm.public.CommentLikes.create({ ...where, id: randomUUID() });
    if (!data.liked && old)
      await tx.orm.public.CommentLikes.where(where).delete();
  });
}

export async function getCommentPage(
  eventId: string,
  requested: number,
  actor: CommentActor | null,
): Promise<CommentPage> {
  const db = getDb();
  const requestedPage = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 1_000_000) : 1;
  // Keep totals and rows in one snapshot. Resolve names and likes only for the selected page.
  const [row] = await db.query(db.raw.sql
    `WITH visible AS NOT MATERIALIZED (
      SELECT c.id, c.author_id, c.body, c.created_at
      FROM comments c JOIN events e ON e.id = c.event_id
      WHERE c.event_id = ${eventId} AND e.published AND c.deleted_at IS NULL
    ), bounds AS (
      SELECT count(*)::int AS total, GREATEST(1, ceil(count(*) / 20.0)::int) AS pages
      FROM visible
    ), page_rows AS (
      SELECT * FROM visible
      ORDER BY created_at DESC, id DESC
      LIMIT 20 OFFSET (SELECT (LEAST(${requestedPage}::int, pages) - 1) * 20 FROM bounds)
    ), display_rows AS (
      SELECT p.*, COALESCE(
        NULLIF(regexp_replace(m.nickname, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''),
        NULLIF(regexp_replace(u.name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''),
        '會員'
      ) AS author, reactions.likes, reactions.liked
      FROM page_rows p
      LEFT JOIN members m ON m.id = p.author_id
      LEFT JOIN auth_users u ON u.id = m.user_id
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS likes, COALESCE(bool_or(l.member_id = NULLIF(${actor?.id ?? ''}, '')), false) AS liked
        FROM comment_likes l WHERE l.comment_id = p.id
      ) reactions
    )
    SELECT total, pages, COALESCE((
      SELECT jsonb_agg(d ORDER BY d.created_at DESC, d.id DESC) FROM display_rows d
    ), '[]'::jsonb) AS rows FROM bounds`
    .returnsRow({ total: 'pg/int4@1', pages: 'pg/int4@1', rows: 'pg/jsonb@1' }).build());

  const page = Math.min(requestedPage, row.pages);

  return {
    page,
    pages: row.pages,
    total: row.total,
    canInteract: !!actor,
    comments: (
      row.rows as {
        id: string;
        author_id: string;
        author: string;
        body: string;
        created_at: string;
        likes: number;
        liked: boolean;
      }[]
    ).map((c) => ({
      id: c.id,
      author: c.author,
      body: c.body,
      createdAt: new Date(c.created_at).toISOString(),
      likes: c.likes,
      likedByMe: !!actor && c.liked,
      canDelete:
        !!actor && (actor.id === c.author_id || hasRole(actor.role, ROLES.admin)),
      own: actor?.id === c.author_id,
    })),
  };
}
