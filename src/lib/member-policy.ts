import { ROLES, ROLE_RANK } from '@/lib/constants';
import { z } from 'zod';

export const roleSchema = z.enum(ROLES);

export const normalizeEmail = (email: string) => z.email().parse(email.trim().toLowerCase());

export function hasRole(actual: string, required: ROLES) {
  return roleSchema.safeParse(actual).success && ROLE_RANK[actual as ROLES] >= ROLE_RANK[required];
}

export function parseMemberGroups(groups: Record<ROLES, string>) {
  const found = new Map<string, ROLES>();

  for (const role of Object.values(ROLES)) {
    for (const input of groups[role].split(',').filter((value) => value.trim())) {
      const email = normalizeEmail(input);

      if (found.has(email) && found.get(email) !== role) throw new Error(`${email} 出現在不同角色，請修正。`);
      found.set(email, role);
    }
  }

  return [...found].map(([email, role]) => ({ email, role }));
}

export function assertLocalMemberTarget(env: Record<string, string | undefined>) {
  if (!['localhost', '127.0.0.1'].includes(env.PGHOST ?? '') || env.PGPORT !== '5444' || env.PGDATABASE !== 'event_cms_dev') {
    throw new Error('會員新增僅允許本機 localhost:5444/event_cms_dev。');
  }
}

export function safeReturnPath(input: unknown) {
  if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//') || /[\\\r\n]/.test(input)) return '/';
  const parsed = new URL(input, 'http://localhost');

  const path = parsed.pathname.replace(/\/+$/, '') || '/';

  if (parsed.origin !== 'http://localhost' || parsed.pathname.startsWith('//') ||
      path === '/login' || path.startsWith('/api/auth') ||
      (path === '/member/profile' && parsed.searchParams.has('setup'))) return '/';

  return parsed.pathname + parsed.search + parsed.hash;
}

export function profileSetupPath(returnTo = '/') {
  return '/member/profile?' + new URLSearchParams({ setup: '1', returnTo: safeReturnPath(returnTo) });
}

export function formatMemberName(fullName: string | null, nickname: string | null) {
  const name = fullName?.trim();
  const alias = nickname?.trim();

  return name && alias ? name + '（' + alias + '）' : name || alias || null;
}
