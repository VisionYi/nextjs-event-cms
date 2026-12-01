import 'server-only';
import { getPool } from '@/prisma/db';
import { formatMemberName } from '@/lib/member-policy';
import { auditPageSize, type AuditRange } from '@/lib/audit-range';

type AuditRow = {
  id: string;
  created_at: Date;
  actor_name: string | null;
  target_name: string | null;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  summary: unknown;
};

export async function auditLogPage(days: AuditRange, requestedPage = 1, until = new Date()) {
  const since = new Date(until.getTime() - days * 24 * 60 * 60 * 1000);
  const range = 'a.created_at >= $1 AND a.created_at <= $2';
  const db = getPool();
  const { rows: [{ total }] } = await db.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM admin_audit_logs a WHERE ${range}`, [since, until],
  );
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / auditPageSize)));
  const { rows } = await db.query<Omit<AuditRow, 'actor_name'> & {
    actor_full_name: string | null; actor_nickname: string | null;
    target_full_name: string | null; target_nickname: string | null;
  }>(
    `SELECT a.*, m.full_name AS actor_full_name, m.nickname AS actor_nickname,
      t.full_name AS target_full_name, t.nickname AS target_nickname,
      COALESCE(CASE WHEN a.target_type = 'event' THEN
        CASE WHEN jsonb_typeof(a.summary->'title') = 'string' THEN a.summary->>'title'
          WHEN jsonb_typeof(a.summary#>'{title,after}') = 'string' THEN a.summary#>>'{title,after}' END
        END, e.title) AS target_name
    FROM (
      SELECT * FROM admin_audit_logs a WHERE ${range}
      ORDER BY a.created_at DESC, a.id DESC LIMIT $3 OFFSET $4
    ) a
    LEFT JOIN members m ON m.id = a.actor_id
    LEFT JOIN members t ON a.target_type = 'member' AND t.id = a.target_id
    LEFT JOIN events e ON e.id = CASE WHEN a.target_type = 'event' THEN a.target_id ELSE a.summary->>'eventId' END
    ORDER BY a.created_at DESC, a.id DESC`,
    [since, until, auditPageSize, (page - 1) * auditPageSize],
  );

  const displayRows: AuditRow[] = rows.map(({ actor_full_name, actor_nickname, target_full_name, target_nickname, ...row }) => ({
    ...row,
    actor_name: formatMemberName(actor_full_name, actor_nickname),
    target_name: row.target_type === 'member' ? formatMemberName(target_full_name, target_nickname) ?? '會員' : row.target_name,
  }));

  return { days, page, total, rows: displayRows, until: until.toISOString() };
}
