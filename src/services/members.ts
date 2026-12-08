import 'server-only';
import { type ROLES, MEMBER_ADD_STATUS } from '@/lib/constants';
import { randomUUID } from 'node:crypto';
import { getDb } from '@/prisma/db';
import { ADMIN_PAGE_SIZE, type ListCursor } from '@/lib/list-page';
import { normalizeEmail, roleSchema } from '@/lib/member-policy';

export function findMember(email: string) {
  return getDb()
    .orm.public.Members.where({ email: normalizeEmail(email) })
    .first();
}

export async function addMembers(input: { email: string; role: ROLES }[]) {
  const values = input.map((value) => ({
    email: normalizeEmail(value.email),
    role: roleSchema.parse(value.role),
  }));

  // Unique races roll back the entire batch; retry is safe because this operation only inserts absent emails.
  for (let attempt = 0; ; attempt++) {
    try {
      return await getDb().transaction(async (tx) => {
        const result: {
          email: string;
          role: string;
          status: MEMBER_ADD_STATUS;
        }[] = [];

        for (const value of values) {
          const old = await tx.orm.public.Members.where({
            email: value.email,
          }).first();

          if (old) {
            result.push({
              email: old.email,
              role: old.role,
              status: MEMBER_ADD_STATUS.exists,
            });
            continue;
          }
          await tx.orm.public.Members.create({
            ...value,
            id: randomUUID(),
            active: true,
            userId: null,
          });
          result.push({ ...value, status: MEMBER_ADD_STATUS.created });
        }

        return result;
      });
    } catch (error) {
      const e = error as {
        code?: string;
        sqlState?: string;
        cause?: { code?: string; sqlState?: string };
      };

      if (
        attempt >= 2 ||
        ![e.code, e.sqlState, e.cause?.code, e.cause?.sqlState].includes('23505')
      )
        throw error;
    }
  }
}

export type MemberFilters = { q: string; role: string; status: string };

const memberRow = {
  id: 'pg/text@1',
  email: 'pg/text@1',
  role: 'pg/text@1',
  active: 'pg/bool@1',
  name: 'pg/text@1',
  nickname: 'pg/text@1',
  bound: 'pg/bool@1',
} as const;

function filteredMembers(
  db: ReturnType<typeof getDb>,
  { q, role, status }: MemberFilters,
) {
  return db.raw.sql`
    SELECT m.id, m.email, m.role, m.active, m.user_id IS NOT NULL AS bound,
      COALESCE(m.full_name, CASE WHEN m.user_id IS NULL THEN '尚未登入' ELSE '尚未設定姓名' END) AS name,
      COALESCE(NULLIF(m.nickname,''),u.name,'') AS nickname
    FROM members m LEFT JOIN auth_users u ON u.id=m.user_id
    WHERE (${q}='' OR strpos(lower(concat_ws(' ',m.email,
      COALESCE(m.full_name,CASE WHEN m.user_id IS NULL THEN '尚未登入' ELSE '尚未設定姓名' END),
      COALESCE(NULLIF(m.nickname,''),u.name,''))),lower(${q})) > 0)
      AND (${role}='' OR m.role=${role}) AND (${status}='' OR m.active::text=${status})
  `.returnsRow(memberRow);
}

export async function listMembers(filters: MemberFilters, after?: ListCursor) {
  const db = getDb();
  const rows = await db.query(
    db.raw.sql`
    SELECT * FROM (${filteredMembers(db, filters)}) AS m
    WHERE (NOT ${!!after} OR (m.email,m.id) > (${after?.value ?? ''},${after?.id ?? ''}))
    ORDER BY m.email,m.id LIMIT ${ADMIN_PAGE_SIZE + 1}
  `.returnsRow(memberRow).build());

  const last = rows[ADMIN_PAGE_SIZE - 1];

  return { rows: rows.slice(0, ADMIN_PAGE_SIZE), next: rows.length > ADMIN_PAGE_SIZE ? { value: last.email, id: last.id } : null };
}

export async function countMembers(filters: MemberFilters) {
  const db = getDb();
  const [counts] = await db.query(db.raw.sql`
    SELECT count(*)::int AS matched, (SELECT count(*)::int FROM members) AS total
    FROM (${filteredMembers(db, filters)}) AS m
  `.returnsRow({ matched: 'pg/int4@1', total: 'pg/int4@1' }).build());

  return counts;
}
