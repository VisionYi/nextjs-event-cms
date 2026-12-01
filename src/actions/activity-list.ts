'use server';

import { z } from 'zod';
import { readActivityFilters } from '@/lib/activity-list';
import { ROLES } from '@/lib/constants';
import { authorizeRole } from '@/services/auth';
import { activityCounts, adminActivityPage, publicActivityPage } from '@/services/activity-list';

const cursorSchema = z.object({ value: z.iso.date(), id: z.string().min(1).max(200) });

export async function morePublicActivities(raw: Record<string, unknown>, after: unknown) {
  const cursor = cursorSchema.safeParse(after);

  if (!cursor.success || !raw || typeof raw !== 'object') return null;

  return publicActivityPage(readActivityFilters(raw, false), new Date().toISOString(), cursor.data);
}

export async function moreAdminActivities(raw: Record<string, unknown>, after: unknown) {
  const auth = await authorizeRole(ROLES.admin);
  const cursor = cursorSchema.safeParse(after);

  if (!auth.ok || !cursor.success || !raw || typeof raw !== 'object') return null;

  return adminActivityPage(readActivityFilters(raw, true), new Date().toISOString(), cursor.data);
}

export async function searchPublicActivities(raw: Record<string, unknown>) {
  if (!raw || typeof raw !== 'object') return null;
  const filters = readActivityFilters(raw, false);
  const now = new Date().toISOString();
  const [page, counts] = await Promise.all([publicActivityPage(filters, now), activityCounts(filters, false, now)]);

  return { page, counts };
}

export async function searchAdminActivities(raw: Record<string, unknown>) {
  const auth = await authorizeRole(ROLES.admin);

  if (!auth.ok || !raw || typeof raw !== 'object') return null;
  const filters = readActivityFilters(raw, true);
  const now = new Date().toISOString();
  const [page, counts] = await Promise.all([adminActivityPage(filters, now), activityCounts(filters, true, now)]);

  return { page, counts };
}
