'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ROLES, ACTION_CODES } from '@/lib/constants';
import { authorizeRole } from '@/services/auth';
import { CmsError } from '@/services/cms';
import { editPhotoSchema, photoVersionSchema, reorderAlbumSchema, uploadPhotoSchema } from '@/contracts/event-photos';
import { editEventPhoto, removeEventPhoto, removePhotoCategory, reorderAlbumPhotos, setEventPhotoFeatured, uploadEventPhoto } from '@/services/event-photos';

async function perform<T>(operation: (actorId: string) => Promise<T>) {
  const auth = await authorizeRole(ROLES.admin);

  if (!auth.ok) return auth;
  try {
    return { ok: true as const, data: await operation(auth.actor.id) };
  } catch (error) {
    if (error instanceof CmsError) return { ok: false as const, code: error.code, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false as const, code: ACTION_CODES.invalidInput, message: error.issues[0].message };
    }
    console.error('Event photo operation failed', error);

    return { ok: false as const, code: ACTION_CODES.serviceUnavailable, message: '照片操作失敗，請稍後重試。' };
  }
}

export async function uploadEventPhotoAction(input: FormData) {
  return perform(async (actor) => {
    const file = input.get('file');

    if (!(file instanceof File) || input.getAll('file').length !== 1) {
      throw new CmsError(ACTION_CODES.invalidInput, '請選擇一張照片。');
    }

    const fields = uploadPhotoSchema.parse({
      slug: input.get('slug'), requestId: input.get('requestId'),
      category: input.get('category'), summary: input.get('summary'),
    });
    const result = await uploadEventPhoto(actor, fields, file);

    if (result.photo) {
      revalidatePath('/');
      revalidatePath('/events/' + fields.slug);
    }

    return result;
  });
}

export async function editEventPhotoAction(raw: unknown) {
  return perform(async (actor) => {
    const input = editPhotoSchema.parse(raw);
    const result = await editEventPhoto(actor, input);

    revalidatePath('/');
    revalidatePath('/events/' + input.slug);

    return result;
  });
}

export async function removeEventPhotoAction(raw: unknown) {
  return perform(async (actor) => {
    const input = photoVersionSchema.parse(raw);
    const result = await removeEventPhoto(actor, input);

    revalidatePath('/');
    revalidatePath('/events/' + input.slug);

    return result;
  });
}

export async function reorderAlbumAction(raw: unknown) {
  return perform(async (actor) => {
    const input = reorderAlbumSchema.parse(raw);
    const result = await reorderAlbumPhotos(actor, input);

    if (result.saved) {
      revalidatePath('/');
      revalidatePath('/events/' + input.slug);
    }

    return result;
  });
}

export async function setEventPhotoFeaturedAction(raw: unknown) {
  return perform(async (actor) => {
    const result = await setEventPhotoFeatured(actor, raw);

    if (result.saved) revalidatePath('/');

    return result;
  });
}

export async function removePhotoCategoryAction(raw: unknown) {
  return perform((actor) => removePhotoCategory(actor, raw));
}
