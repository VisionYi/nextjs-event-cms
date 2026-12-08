import 'server-only';
import { getDb } from '@/prisma/db';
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

export async function auditLogPage(
  days: AuditRange,
  requestedPage = 1,
  until = new Date(),
) {
  const since = new Date(until.getTime() - days * 24 * 60 * 60 * 1000);
  const db = getDb();
  const { total: count } = await db.orm.public.AdminAuditLogs.where((a) =>
    a.createdAt.gte(since),
  ).where((a) => a.createdAt.lte(until)).aggregate((agg) => ({ total: agg.count() }));

  const total = Number(count);
  const page = Math.min(
    requestedPage,
    Math.max(1, Math.ceil(total / auditPageSize)),
  );
  const nullableText = { codecId: 'pg/text@1', nullable: true } as const;
  const rows = await db.query(
    db.raw.sql`
    SELECT a.*, m.full_name AS actor_full_name, m.nickname AS actor_nickname,
      t.full_name AS target_full_name, t.nickname AS target_nickname,
      COALESCE(CASE WHEN a.target_type = 'event' THEN
        CASE WHEN jsonb_typeof(a.summary->'title') = 'string' THEN a.summary->>'title'
          WHEN jsonb_typeof(a.summary#>'{title,after}') = 'string' THEN a.summary#>>'{title,after}' END
        END, e.title) AS target_name
    FROM (
      SELECT * FROM admin_audit_logs a WHERE a.created_at >= ${since.toISOString()}::timestamptz AND a.created_at <= ${until.toISOString()}::timestamptz
      ORDER BY a.created_at DESC, a.id DESC LIMIT ${auditPageSize} OFFSET ${(page - 1) * auditPageSize}
    ) a
    LEFT JOIN members m ON m.id = a.actor_id
    LEFT JOIN members t ON a.target_type = 'member' AND t.id = a.target_id
    LEFT JOIN events e ON e.id = CASE WHEN a.target_type = 'event' THEN a.target_id ELSE a.summary->>'eventId' END
    ORDER BY a.created_at DESC, a.id DESC
    `.returnsRow({
      id: 'pg/text@1',
      actor_id: 'pg/text@1',
      action: 'pg/text@1',
      target_type: 'pg/text@1',
      target_id: 'pg/text@1',
      created_at: 'pg/timestamptz-date@1',
      summary: 'pg/jsonb@1',
      target_name: nullableText,
      actor_full_name: nullableText,
      actor_nickname: nullableText,
      target_full_name: nullableText,
      target_nickname: nullableText,
    })
    .build(),
  );

  const displayRows: AuditRow[] = rows.map(
    ({
      actor_full_name,
      actor_nickname,
      target_full_name,
      target_nickname,
      ...row
    }) => ({
      ...row,
      actor_name: formatMemberName(actor_full_name, actor_nickname),
      target_name:
        row.target_type === 'member'
          ? (formatMemberName(target_full_name, target_nickname) ?? '會員')
          : row.target_name,
    }),
  );

  return { days, page, total, rows: displayRows, until: until.toISOString() };
}
