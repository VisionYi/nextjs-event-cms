import 'server-only';
import { type ROLES, MEMBER_ADD_STATUS } from '@/lib/constants';
import { randomUUID } from 'node:crypto';
import { getDb, getPool } from '@/prisma/db';
import { ADMIN_PAGE_SIZE, type ListCursor } from '@/lib/list-page';
import { normalizeEmail, roleSchema } from '@/lib/member-policy';

export function findMember(email: string) {
  return getDb().orm.public.Members.where({ email: normalizeEmail(email) }).first();
}

export async function addMembers(input: { email: string; role: ROLES }[]) {
  const values = input.map((value) => ({ email: normalizeEmail(value.email), role: roleSchema.parse(value.role) }));

  // Unique races roll back the entire batch; retry is safe because this operation only inserts absent emails.
  for (let attempt = 0; ; attempt++) {
    try {
      return await getDb().transaction(async (tx) => {
        const result: { email: string; role: string; status: MEMBER_ADD_STATUS }[] = [];

        for (const value of values) {
          const old = await tx.orm.public.Members.where({ email: value.email }).first();

          if (old) {
            result.push({ email: old.email, role: old.role, status: MEMBER_ADD_STATUS.exists });
            continue;
          }
          await tx.orm.public.Members.create({ ...value, id: randomUUID(), active: true, userId: null });
          result.push({ ...value, status: MEMBER_ADD_STATUS.created });
        }

        return result;
      });
    } catch (error) {
      const e = error as { code?: string; sqlState?: string; cause?: { code?: string; sqlState?: string } };

      if (attempt >= 2 || ![e.code, e.sqlState, e.cause?.code, e.cause?.sqlState].includes('23505')) throw error;
    }
  }
}

export type MemberFilters = { q: string; role: string; status: string };

const memberSearch = `FROM members m LEFT JOIN auth_users u ON u.id=m.user_id
  WHERE strpos(lower(concat_ws(' ',m.email,COALESCE(m.full_name,CASE WHEN m.user_id IS NULL THEN '尚未登入' ELSE '尚未設定姓名' END),
    COALESCE(NULLIF(m.nickname,''),u.name,''))),lower($1)) > 0 OR $1 = ''`;

function listMembersFrom() {
  return `FROM (SELECT m.id,m.email,m.role,m.active,m.user_id,
    COALESCE(m.full_name,CASE WHEN m.user_id IS NULL THEN '尚未登入' ELSE '尚未設定姓名' END) AS name,
    COALESCE(NULLIF(m.nickname,''),u.name,'') AS nickname ${memberSearch}) AS m
    WHERE ($2='' OR m.role=$2) AND ($3='' OR m.active::text=$3)`;
}

export async function listMembers(filters: MemberFilters, after?: ListCursor) {
  const { rows } = await getPool().query<{ id: string; email: string; role: string; active: boolean; name: string; nickname: string; bound: boolean }>(`
    SELECT m.id,m.email,m.role,m.active,m.name,m.nickname,m.user_id IS NOT NULL AS bound ${listMembersFrom()}
      AND ($4::text IS NULL OR (m.email,m.id) > ($4::text,$5::text))
    ORDER BY m.email,m.id LIMIT $6`, [filters.q, filters.role, filters.status, after?.value ?? null, after?.id ?? null, ADMIN_PAGE_SIZE + 1]);
  const last = rows[ADMIN_PAGE_SIZE - 1];

  return { rows: rows.slice(0, ADMIN_PAGE_SIZE), next: rows.length > ADMIN_PAGE_SIZE ? { value: last.email, id: last.id } : null };
}

export async function countMembers(filters: MemberFilters) {
  const { rows: [counts] } = await getPool().query<{ matched: number; total: number }>(
    `SELECT count(*)::int AS matched,(SELECT count(*)::int FROM members) AS total ${listMembersFrom()}`, [filters.q, filters.role, filters.status],
  );

  return counts;
}
