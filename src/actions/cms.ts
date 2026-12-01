'use server';

import { listMembers } from '@/services/members';

import { ROLES, ACTION_CODES } from '@/lib/constants';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { authorizeRole } from '@/services/auth';
import { cmsFields } from '@/contracts/cms';
import { slugSchema } from '@/contracts/events';
import { roleSchema } from '@/lib/member-policy';
import {
  CmsError,
  saveCmsEvent,
  publishCmsEvent,
  setCmsEventFeatured,
  addCmsMember,
  changeCmsMember,
} from '@/services/cms';

async function perform<T>(
  role: ROLES.admin | ROLES.superAdmin,
  work: (actorId: string) => Promise<T>,
) {
  const auth = await authorizeRole(role);

  if (!auth.ok) return auth;
  try {
    const result = await work(auth.actor.id);

    revalidatePath('/admin', 'layout');
    revalidatePath('/');
    revalidatePath('/events/[slug]', 'page');

    return {
      ok: true as const,
      data: result,
    };
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        ok: false as const,
        code: ACTION_CODES.invalidInput,
        field: error.issues[0]?.path[0]?.toString(),
        message: error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('；'),
      };
    if (error instanceof CmsError)
      return { ok: false as const, code: error.code, message: error.message, field: error.field };
    console.error('CMS write failed');

    return {
      ok: false as const,
      code: ACTION_CODES.serviceUnavailable,
      message: '操作失敗，請稍後重試。',
    };
  }
}

export async function saveEventAction(
  slug: unknown,
  input: unknown,
  expected?: unknown,
) {
  return perform(ROLES.admin, async (actor) => {
    const key = z.object({ slug: slugSchema }).parse({ slug }).slug;

    const version = expected === undefined ? undefined : z.iso.datetime().parse(expected);

    if (!(input instanceof FormData) || input.getAll('fields').length !== 1 || input.getAll('cover').length > 1 || input.getAll('videoCover').length > 1) {
      throw new CmsError(ACTION_CODES.invalidInput, '封面上傳表單格式有誤。');
    }
    const payload = input.get('fields');
    const file = input.get('cover');
    const videoFile = input.get('videoCover');

    if (typeof payload !== 'string' || (file !== null && !(file instanceof File)) || (videoFile !== null && !(videoFile instanceof File))) {
      throw new CmsError(ACTION_CODES.invalidInput, '封面上傳表單格式有誤。');
    }
    let body: unknown;

    try {
      body = JSON.parse(payload);
    } catch {
      throw new CmsError(ACTION_CODES.invalidInput, '活動表單格式有誤。');
    }

    return saveCmsEvent(actor, cmsFields.parse(body), key, version, file ?? undefined, videoFile ?? undefined);
  });
}

export async function setPublishedAction(
  slug: unknown,
  expected: unknown,
  value: unknown,
) {
  return perform(ROLES.admin, (actor) =>
    publishCmsEvent(
      actor,
      slugSchema.parse(slug),
      z.iso.datetime().parse(expected),
      z.boolean().parse(value),
    ),
  );
}

export async function setEventFeaturedAction(slug: unknown, featured: unknown) {
  return perform(ROLES.admin, (actor) =>
    setCmsEventFeatured(actor, slugSchema.parse(slug), z.boolean().parse(featured)),
  );
}

export async function addMemberAction(input: unknown) {
  return perform(ROLES.superAdmin, (actor) => {
    const data = z
      .object({ email: z.string(), role: roleSchema })
      .strict()
      .parse(input);

    return addCmsMember(actor, data.email, data.role);
  });
}

export async function setMemberRoleAction(id: unknown, role: unknown) {
  return perform(ROLES.superAdmin, (actor) =>
    changeCmsMember(actor, z.string().min(1).parse(id), {
      role: roleSchema.parse(role),
    }),
  );
}

export async function setMemberActiveAction(id: unknown, active: unknown) {
  return perform(ROLES.superAdmin, (actor) =>
    changeCmsMember(actor, z.string().min(1).parse(id), {
      active: z.boolean().parse(active),
    }),
  );
}

export async function membersPage(filters: { q: string; role: string; status: string }, cursor: { value: string; id: string }) {
  const auth = await authorizeRole(ROLES.superAdmin);
  const input = z.object({
    filters: z.object({ q: z.string().max(200), role: z.string().max(30), status: z.enum(['', 'true', 'false']) }),
    cursor: z.object({ value: z.string().min(1).max(320), id: z.string().min(1).max(200) }),
  }).safeParse({ filters, cursor });

  if (!auth.ok || !input.success) return null;

  return listMembers(input.data.filters, input.data.cursor);
}
