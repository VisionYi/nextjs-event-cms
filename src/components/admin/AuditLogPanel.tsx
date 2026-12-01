'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/table';
import { loadAuditLog } from '@/actions/audit-log';
import { auditPageSize, auditRanges, type AuditRange } from '@/lib/audit-range';
import { auditTargetLabel, describeAuditAction } from '@/lib/audit-display';
import type { auditLogPage } from '@/services/audit-log';

export default function AuditLogPanel({ initial }: { initial: Awaited<ReturnType<typeof auditLogPage>> }) {
  const [log, setLog] = useState(initial);
  const [request, setRequest] = useState<{ days: AuditRange; page: number; snapshot?: string }>();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function load(days: AuditRange, page: number, snapshot?: string) {
    setRequest({ days, page, snapshot });
    setFailed(false);
    startTransition(async () => {
      const result = await loadAuditLog(days, page, snapshot).catch(() => null);

      if (result) setLog(result);
      else setFailed(true);
    });
  }

  const selected = pending ? request?.days : log.days;
  const lastPage = Math.ceil(log.total / auditPageSize);

  return (
    <section className="flex flex-col gap-4" aria-labelledby="audit-heading">
      <h2 id="audit-heading">操作紀錄</h2>
      <p>僅記 CMS 成功變更，不提供版本還原。</p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="操作紀錄期間">
          {auditRanges.map((days) => (
            <Button key={days} type="button" variant={selected === days ? 'primary' : 'outline'}
              aria-pressed={selected === days} disabled={pending} onClick={() => load(days, 1)}>
              近期 {days} 天
            </Button>
          ))}
        </div>
        <p role="status">{pending ? '紀錄載入中…' : `這段期間共 ${log.total} 筆操作`}</p>
      </div>
      {failed && request && <div className="flex items-center gap-3">
        <p role="alert">操作紀錄載入失敗。</p>
        <Button type="button" variant="outline" onClick={() => load(request.days, request.page, request.snapshot)}>重試</Button>
      </div>}
      <div aria-busy={pending}>
        {log.rows.length === 0 ? <p>這段期間沒有操作紀錄。</p> : <Table aria-label="操作紀錄">
          <thead>
            <tr><th>時間／操作者</th><th>操作／對象</th><th>變更摘要</th></tr>
          </thead>
          <tbody>
            {log.rows.map((row) => {
              const { label, change } = describeAuditAction(row.action, row.summary);
              const time = new Date(row.created_at);

              return <tr key={row.id}>
                <td className="align-top">
                  <time className="block" dateTime={time.toISOString()}>{time.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}</time>
                  <span className="break-all text-sm text-gray-700">
                    {row.actor_name ?? '未知操作者'}
                  </span>
                </td>
                <td className="align-top">
                  <strong className="block">{label}</strong>
                  <span className="text-sm text-gray-700">{row.target_name ?? auditTargetLabel(row.target_type)}</span>
                </td>
                <td className="align-top">
                  {change && <p>{change}</p>}
                  <details className="mt-1">
                    <summary className="cursor-pointer text-sm text-primary-500">查看原始明細</summary>
                    <pre className="mt-2 whitespace-pre-wrap break-all text-xs">{JSON.stringify({
                      action: row.action,
                      target: { type: row.target_type, id: row.target_id },
                      actorId: row.actor_id,
                      summary: row.summary,
                    }, null, 2)}</pre>
                  </details>
                </td>
              </tr>;
            })}
          </tbody>
        </Table>}
      </div>
      {lastPage > 1 && <nav aria-label="操作紀錄分頁" className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={pending || log.page === 1}
          onClick={() => load(log.days, log.page - 1, log.until)}>上一頁</Button>
        <span>第 {log.page} 頁，共 {lastPage} 頁</span>
        <Button type="button" variant="outline" disabled={pending || log.page === lastPage}
          onClick={() => load(log.days, log.page + 1, log.until)}>下一頁</Button>
      </nav>}
    </section>
  );
}
