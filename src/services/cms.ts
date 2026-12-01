import 'server-only';
import { ROLES, ACTION_CODES, AUDIT_ACTIONS, AUDIT_TARGETS } from '@/lib/constants';
import { randomUUID } from 'node:crypto';
import { getDb } from '@/prisma/db';
import { formatMemberName, hasRole, normalizeEmail } from '@/lib/member-policy';
import { createEvent, patchLockedEvent, lockEvent, type Tx } from './event-writes';
import { type CmsFields } from '@/contracts/cms';
import { DEFAULT_EVENT_COVER } from '@/lib/image-assets';
import { prepareCover, removeCover, writeCover } from './local-covers';
import { sanitizeArticleHtml } from '@/lib/article-html';
import { parseYouTubeId, sortTimeline } from '@/lib/event-media';

export class CmsError extends Error {
  constructor(
    public code: ACTION_CODES.invalidInput | ACTION_CODES.forbidden | ACTION_CODES.notFound | ACTION_CODES.conflict | ACTION_CODES.profileRequired,
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}

export async function cmsTransaction<T>(
  actorId: string,
  role: ROLES,
  work: (tx: Tx, actor: { fullName: string | null; nickname: string | null }) => Promise<T>,
) {
  return getDb().transaction(async (tx) => {
    const lock = await tx.orm.public.AdminLocks.where({ id: 'cms' })
      .forUpdate()
      .first();

    if (!lock) throw new Error('CMS initialization required');
    const actor = await tx.orm.public.Members.where({ id: actorId })
      .forUpdate()
      .first();

    if (!actor?.active || !hasRole(actor.role, role))
      throw new CmsError(ACTION_CODES.forbidden, '目前沒有操作權限。');

    return work(tx, actor);
  });
}

export async function audit(
  tx: Tx,
  actorId: string,
  action: AUDIT_ACTIONS,
  targetType: AUDIT_TARGETS,
  targetId: string,
  summary: object,
) {
  await tx.orm.public.AdminAuditLogs.create({
    id: randomUUID(),
    actorId,
    action,
    targetType,
    targetId,
    summary: JSON.parse(JSON.stringify(summary)),
  });
}

export async function saveCmsEvent(
  actorId: string,
  input: CmsFields,
  slug: string,
  expected?: string,
  file?: File,
  videoFile?: File,
) {
  async function prepare(file: File | undefined, reset: boolean | undefined, field: string) {
    if (!file) return undefined;
    if (reset) throw new CmsError(ACTION_CODES.invalidInput, '請選擇上傳或移除封面。', field);
    try {
      return await prepareCover(file);
    } catch (error) {
      throw new CmsError(ACTION_CODES.invalidInput, (error as Error).message, field);
    }
  }

  const [upload, videoUpload] = await Promise.all([
    prepare(file, input.resetCover, 'cover'),
    prepare(videoFile, input.resetVideoCover, 'videoCover'),
  ]);
  const written: string[] = [];
  let readyToCommit = false;

  async function storeImage(prepared: NonNullable<typeof upload>, alt: string) {
    await writeCover(prepared.id, prepared.data);
    written.push(prepared.id);

    return { ...prepared.image, alt: alt.slice(0, 500) };
  }

  async function resolveCover(current = DEFAULT_EVENT_COVER) {
    if (upload) return storeImage(upload, `${input.title}的活動封面`);

    return input.resetCover ? DEFAULT_EVENT_COVER : current;
  }

  try {
    return await cmsTransaction(actorId, ROLES.admin, async (tx, actor) => {
      const { article, video, timeline, resetVideoCover, ...fields } = input;

      delete fields.code;
      delete fields.resetCover;
      const videoId = video ? parseYouTubeId(video.url) : null;

      if (video && videoId === undefined) {
        throw new CmsError(ACTION_CODES.invalidInput, '請輸入有效的 HTTPS YouTube 影片連結。', 'video');
      }
      const nextTimeline = timeline && sortTimeline(timeline);

      const videoFields = video && { youtubeId: videoId ?? undefined, description: video.description };

      async function resolveVideoCover(current?: Awaited<ReturnType<typeof resolveCover>>) {
        if (videoUpload) return storeImage(videoUpload, `${input.title}的影片封面`);

        return resetVideoCover ? undefined : current;
      }

      if (expected === undefined) {
        const author = formatMemberName(actor.fullName, actor.nickname);

        if (!actor.fullName?.trim() || !actor.nickname?.trim() || !author) {
          throw new CmsError(ACTION_CODES.profileRequired, '請先填寫姓名和暱稱。');
        }
        if (await tx.orm.public.Events.where({ slug }).first()) {
          throw new CmsError(ACTION_CODES.conflict, '這個活動代碼已經使用。', 'slug');
        }
        const videoCover = await resolveVideoCover();
        const cover = await resolveCover();
        const result = await createEvent(
          {
            ...fields,
            code: slug,
            cover,
            slug,
            published: false,
            content: {
              article: { bodyHtml: article.bodyHtml, author },
              timeline: nextTimeline ?? [],
              location: { title: input.location, address: '', reminder: '' },
              video: { image: DEFAULT_EVENT_COVER, description: '', ...videoFields, cover: videoCover },
            },
          },
          tx,
        );

        await audit(tx, actorId, AUDIT_ACTIONS.eventCreate, AUDIT_TARGETS.event, result.id, {
          slug,
          title: input.title,
          published: false,
          cover,
        });
        readyToCommit = true;

        return { slug, cover, videoCover };
      }
      const old = await lockEvent(tx, slug);

      if (!old) throw new CmsError(ACTION_CODES.notFound, '找不到活動或活動詳情。');
      if (old.updatedAt.toISOString() !== expected)
        throw new CmsError(ACTION_CODES.conflict, '活動已被更新，請重新載入再編輯。');
      const cover = await resolveCover(old.cover);
      const videoCover = await resolveVideoCover(old.content.video.cover);
      const changes: Record<string, unknown> = {};

      for (const [key, value] of Object.entries({ ...fields, cover })) {
        if (
          JSON.stringify(old[key as keyof typeof old]) !== JSON.stringify(value)
        )
          changes[key] = { before: old[key as keyof typeof old], after: value };
      }
      const cleaned = sanitizeArticleHtml(article.bodyHtml);
      const bodyChanged = cleaned !== sanitizeArticleHtml(old.content.article.bodyHtml);
      const articleChanges = [
        ...(bodyChanged ? ['bodyHtml'] : []),
      ];
      const timelineChanged = nextTimeline !== undefined &&
        JSON.stringify(nextTimeline) !== JSON.stringify(old.content.timeline);
      const videoChanges: string[] = videoFields
        ? (['youtubeId', 'description'] as const).filter(
          (key) => videoFields[key] !== old.content.video[key],
        )
        : [];

      if (articleChanges.length) changes.article = articleChanges;
      if (timelineChanged) {
        changes.timeline = { beforeCount: old.content.timeline.length, afterCount: nextTimeline.length };
      }
      if (videoCover?.src !== old.content.video.cover?.src) videoChanges.push('cover');
      if (videoChanges.length) changes.video = videoChanges;
      let updatedAt = old.updatedAt;

      if (Object.keys(changes).length) {
        updatedAt = new Date(Math.max(Date.now(), old.updatedAt.getTime() + 1));
        await patchLockedEvent(
          tx,
          old,
          {
            ...fields,
            cover,
            content: {
              ...old.content,
              article: {
                author: old.content.article.author,
                bodyHtml: bodyChanged ? cleaned : old.content.article.bodyHtml,
              },
              timeline: nextTimeline ?? old.content.timeline,
              video: { ...old.content.video, ...videoFields, cover: videoCover },
            },
          },
          updatedAt,
        );
        await audit(tx, actorId, AUDIT_ACTIONS.eventUpdate, AUDIT_TARGETS.event, old.id, changes);
      }

      readyToCommit = true;

      return { slug, cover, videoCover, version: updatedAt.toISOString() };
    });
  } catch (error) {
    // Once the callback returns, a lost connection can leave the commit outcome unknown.
    if (!readyToCommit) await Promise.all(written.map(removeCover));
    throw error;
  }
}

export async function publishCmsEvent(
  actorId: string,
  slug: string,
  expected: string,
  published: boolean,
) {
  return cmsTransaction(actorId, ROLES.admin, async (tx) => {
    const row = await tx.orm.public.Events.where({ slug }).forUpdate().first();

    if (!row) throw new CmsError(ACTION_CODES.notFound, '找不到活動。');
    if (row.updatedAt.toISOString() !== expected)
      throw new CmsError(ACTION_CODES.conflict, '活動已被更新，請重新載入。');
    if (row.published !== published) {
      await tx.orm.public.Events.where({ id: row.id }).update({
        published,
        updatedAt: new Date(),
      });
      await audit(
        tx,
        actorId,
        published ? AUDIT_ACTIONS.eventPublish : AUDIT_ACTIONS.eventUnpublish,
        AUDIT_TARGETS.event,
        row.id,
        { before: row.published, after: published },
      );
    }
    const saved = await tx.orm.public.Events.where({ id: row.id }).first();

    return saved?.updatedAt.toISOString() ?? expected;
  });
}

export async function setCmsEventFeatured(actorId: string, slug: string, featured: boolean) {
  return cmsTransaction(actorId, ROLES.admin, async (tx) => {
    const row = await tx.orm.public.Events.where({ slug }).forUpdate().first();

    if (!row) throw new CmsError(ACTION_CODES.notFound, '找不到活動。');
    if (row.featured !== featured) {
      await tx.orm.public.Events.where({ id: row.id }).update({ featured });
      await audit(tx, actorId, AUDIT_ACTIONS.eventFeature, AUDIT_TARGETS.event, row.id, {
        before: row.featured, after: featured,
      });
    }

    return { featured };
  });
}

export async function addCmsMember(actorId: string, email: string, role: ROLES) {
  return cmsTransaction(actorId, ROLES.superAdmin, async (tx) => {
    email = normalizeEmail(email);
    if (await tx.orm.public.Members.where({ email }).first())
      throw new CmsError(ACTION_CODES.conflict, '此 email 已在白名單。');
    const id = randomUUID();

    await tx.orm.public.Members.create({
      id,
      email,
      role,
      active: true,
      userId: null,
    });
    await audit(tx, actorId, AUDIT_ACTIONS.memberCreate, AUDIT_TARGETS.member, id, {
      role,
      active: true,
    });
  });
}

export async function changeCmsMember(
  actorId: string,
  id: string,
  change: { role: ROLES } | { active: boolean },
) {
  return cmsTransaction(actorId, ROLES.superAdmin, async (tx) => {
    const old = await tx.orm.public.Members.where({ id }).forUpdate().first();

    if (!old) throw new CmsError(ACTION_CODES.notFound, '找不到會員。');
    const next = { ...old, ...change };

    if (
      old.active &&
      old.role === ROLES.superAdmin &&
      (!next.active || next.role !== ROLES.superAdmin)
    ) {
      const admins = await tx.orm.public.Members.where({
        active: true,
        role: ROLES.superAdmin,
      }).all();

      if (admins.length <= 1)
        throw new CmsError(
          ACTION_CODES.conflict,
          '不可停權或降權最後一位有效超級管理員。',
        );
    }
    const key = 'role' in change ? 'role' : 'active';

    if (old[key] === next[key]) return;
    await tx.orm.public.Members.where({ id }).update({
      ...change,
      updatedAt: new Date(),
    });
    await audit(
      tx,
      actorId,
      key === 'role' ? AUDIT_ACTIONS.memberRole : (next.active ? AUDIT_ACTIONS.memberRestore : AUDIT_ACTIONS.memberSuspend),
      AUDIT_TARGETS.member,
      id,
      { before: old[key], after: next[key] },
    );
  });
}
