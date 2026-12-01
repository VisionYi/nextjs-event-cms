'use server';

import { z } from 'zod';
import { auditRanges, type AuditRange } from '@/lib/audit-range';
import { ROLES } from '@/lib/constants';
import { auditLogPage } from '@/services/audit-log';
import { authorizeRole } from '@/services/auth';

export async function loadAuditLog(days: AuditRange, page: number, snapshot?: string) {
  const auth = await authorizeRole(ROLES.superAdmin);

  if (!auth.ok || !auditRanges.includes(days) || !Number.isSafeInteger(page) || page < 1) return null;
  const now = new Date();
  const parsed = z.iso.datetime().safeParse(snapshot);
  const until = parsed.success ? new Date(parsed.data) : now;

  return auditLogPage(days, page, until <= now ? until : now);
}
