'use client';

import { useAdminActivityFilters } from './AdminActivityFilters';
import { useActivityResults } from '@/hooks/useActivityResults';
import {
  moreAdminActivities,
  searchAdminActivities,
} from '@/actions/activity-list';
import { useAppendPage } from '@/hooks/useAppendPage';
import { useEventFilters } from '@/hooks/useEventFilters';
import type { adminActivityPage } from '@/services/activity-list';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { DashboardLoading } from '@/components/DashboardLoading';
import { Input } from '@/components/ui/input';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { Table } from '@/components/ui/table';
import EventDate from '@/components/EventDate';
import ActivityEmptyState from '@/components/ActivityEmptyState';
import EventRowActions from './EventRowActions';

export default function EventsPanel({
  firstPage,
  counts: initialCounts,
}: {
  firstPage: Awaited<ReturnType<typeof adminActivityPage>>;
  counts: { matched: number; total: number };
}) {
  const { filters, setFilters } = useAdminActivityFilters();
  const controls = useEventFilters(filters, setFilters);
  const { first, counts, loading, failed, retry } = useActivityResults(
    firstPage,
    initialCounts,
    filters,
    searchAdminActivities,
  );
  const { rows, next, error, pending, more } = useAppendPage(first, (cursor) =>
    moreAdminActivities(filters, cursor),
  );
  const ready = !loading && !failed;

  return (
    <section className="flex flex-col gap-4">
      <div className="admin-section-heading">
        <h2>活動管理</h2>
        <Button asChild variant="primary">
          <Link prefetch={false} href="/admin/events/new">
            <Plus size={16} aria-hidden="true" />
            發起新活動
          </Link>
        </Button>
      </div>
      <div className="admin-event-filters" role="group" aria-label="活動篩選">
        <Input
          aria-label="搜尋活動"
          type="search"
          placeholder="搜尋活動名稱、關鍵字"
          value={controls.query}
          maxLength={200}
          onCompositionStart={controls.onCompositionStart}
          onCompositionEnd={(event) =>
            controls.onCompositionEnd(event.currentTarget.value)
          }
          onChange={(event) =>
            controls.change({ query: event.currentTarget.value })
          }
        />
        <NativeSelect
          aria-label="發布狀態"
          value={filters.published}
          onChange={(event) =>
            controls.change({ published: event.currentTarget.value })
          }
        >
          <NativeSelectOption value="">全部發布狀態</NativeSelectOption>
          <NativeSelectOption value="true">已發布</NativeSelectOption>
          <NativeSelectOption value="false">草稿</NativeSelectOption>
        </NativeSelect>
        <label className="admin-feature-filter">
          <Switch
            checked={filters.featured}
            onCheckedChange={(checked) =>
              controls.change({ featured: checked })
            }
          />
          活動精選
        </label>
      </div>
      {loading ? (
        <DashboardLoading inline label="活動載入中…" />
      ) : (
        ready && (
          <p role="status">
            顯示 {rows.length} 場，符合 {counts.matched} 場，共 {counts.total}{' '}
            場
          </p>
        )
      )}
      {ready &&
        (rows.length > 0 ? (
          <Table aria-label="活動清單">
            <thead>
              <tr>
                <th>活動名稱</th>
                <th>活動分類</th>
                <th>活動日期</th>
                <th>發布狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    <Link
                      prefetch={false}
                      href={`/admin/events/${row.slug}/edit`}
                    >
                      {row.title}
                    </Link>
                  </th>
                  <td>{row.category}</td>
                  <td>
                    <EventDate date={row.date} />
                  </td>
                  <td>{row.published ? '已發布' : '草稿'}</td>
                  <td>
                    <EventRowActions {...row} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <ActivityEmptyState
            onClear={
              Object.values(filters).some(Boolean) ? controls.reset : undefined
            }
          />
        ))}
      {failed && (
        <div className="flex items-center gap-3">
          <p role="alert">活動載入失敗。</p>
          <Button type="button" variant="outline" onClick={retry}>
            重試
          </Button>
        </div>
      )}
      {error && <p role="alert">活動載入失敗，請重試。</p>}
      {next && ready && (
        <Button
          className="self-center"
          type="button"
          disabled={pending}
          onClick={more}
        >
          {pending ? '載入中…' : '載入更多'}
        </Button>
      )}
    </section>
  );
}
