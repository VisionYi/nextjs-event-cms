'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table } from '@/components/ui/table';
import { ROLES, ROLE_NAMES } from '@/lib/constants';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useEffect, useState, useTransition } from 'react';
import { useAppendPage } from '@/hooks/useAppendPage';
import type { listMembers, MemberFilters } from '@/services/members';
import { useRouter } from 'next/navigation';
import {
  addMemberAction,
  membersPage,
  setMemberActiveAction,
  setMemberRoleAction,
} from '@/actions/cms';

export default function MembersPanel({ firstPage, filters, actorId, counts }: {
  firstPage: Awaited<ReturnType<typeof listMembers>>;
  filters: MemberFilters;
  actorId: string;
  counts: { matched: number; total: number };
}) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ROLES>(ROLES.member);
  const [draft, setDraft] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [searching, startSearch] = useTransition();
  const { rows, next, pending, error, more } = useAppendPage(firstPage, (cursor) => membersPage(filters, cursor));

  function navigate(patch: Partial<MemberFilters>, replace = false) {
    const values = new URLSearchParams(window.location.search);

    for (const [key, value] of Object.entries(patch)) {
      if (value) values.set(key, value);
      else values.delete(key);
    }
    const url = '/admin/members' + (values.size ? '?' + values : '');

    startSearch(() => replace ? router.replace(url, { scroll: false }) : router.push(url, { scroll: false }));
  }

  useEffect(() => {
    if (draft === null || composing || draft.trim() === filters.q) return;
    const timer = window.setTimeout(() => {
      const values = new URLSearchParams(window.location.search);

      if (draft.trim()) values.set('q', draft.trim());
      else values.delete('q');
      startSearch(() => router.replace('/admin/members' + (values.size ? '?' + values : ''), { scroll: false }));
    }, 800);

    return () => window.clearTimeout(timer);
  }, [draft, composing, filters.q, router]);

  useEffect(() => {
    const restore = () => { setDraft(null); setComposing(false); };

    window.addEventListener('popstate', restore);

    return () => window.removeEventListener('popstate', restore);
  }, []);

  async function run(
    work: () => ReturnType<typeof addMemberAction>,
    self = false,
  ) {
    setBusy(true);
    try {
      const r = await work();

      if (!r.ok) setMessage(r.message);
      else {
        setMessage('已完成。');
        if (self) router.push('/');
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (confirm(`新增 ${email}，角色：${ROLE_NAMES[role]}？`))
            void run(() => addMemberAction({ email, role }));
        }}
      >
        <h3>新增白名單</h3>
        <div className="admin-field-grid admin-field-grid--pair admin-member-fields">
          <label>
            Email
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            新增會員角色
            <NativeSelect
              value={role}
              onChange={(e) => setRole(e.target.value as ROLES)}
            >
              {Object.values(ROLES).map((r) => (
                <NativeSelectOption key={r} value={r}>
                  {ROLE_NAMES[r]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
        <Button type="submit" variant="primary" disabled={busy}>新增會員</Button>
      </form>
      <p role="status">{message}</p>
      <div className="admin-field-grid admin-member-fields">
        <label>
          搜尋會員
          <Input value={draft ?? filters.q} maxLength={200} onChange={(e) => setDraft(e.target.value)}
            onCompositionStart={() => setComposing(true)} onCompositionEnd={(e) => { setComposing(false); setDraft(e.currentTarget.value); }} />
        </label>
        <label>
          篩選角色
          <NativeSelect value={filters.role} onChange={(e) => navigate({ role: e.target.value })}>
            <NativeSelectOption value="">全部角色</NativeSelectOption>
            {Object.values(ROLES).map((r) => (
              <NativeSelectOption key={r} value={r}>
                {ROLE_NAMES[r]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label>
          篩選狀態
          <NativeSelect value={filters.status} onChange={(e) => navigate({ status: e.target.value })}>
            <NativeSelectOption value="">全部狀態</NativeSelectOption>
            <NativeSelectOption value="true">啟用</NativeSelectOption>
            <NativeSelectOption value="false">停權</NativeSelectOption>
          </NativeSelect>
        </label>
      </div>
      <p role="status">{searching ? '會員載入中…' : `顯示 ${rows.length} 位，符合 ${counts.matched} 位，共 ${counts.total} 位`}</p>
      <Table aria-label="會員清單">
          <thead>
            <tr>
              <th>會員</th>
              <th>角色</th>
              <th>狀態</th>
              <th>Google</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
                <tr key={m.id}>
                  <td>
                    {m.name}{m.nickname && `（${m.nickname}）`}
                    <br />
                    {m.email}
                  </td>
                  <td>
                    <NativeSelect
                      aria-label={`${m.email} 的角色`}
                      disabled={busy}
                      value={m.role}
                      onChange={(e) => {
                        const next = e.target.value as ROLES;

                        if (confirm(`${m.email}：${m.role} → ${next}？`))
                          void run(
                            () => setMemberRoleAction(m.id, next),
                            m.id === actorId && next !== ROLES.superAdmin,
                          );
                      }}
                    >
                      {Object.values(ROLES).map((r) => (
                        <NativeSelectOption key={r} value={r}>
                          {ROLE_NAMES[r]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </td>
                  <td>{m.active ? '啟用' : '停權'}</td>
                  <td>{m.bound ? '已綁定' : '未綁定'}</td>
                  <td>
                    <Button type="button" variant={m.active ? 'destructive' : 'outline'}
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(`${m.active ? '停權' : '恢復'} ${m.email}？`)
                        )
                          void run(
                            () => setMemberActiveAction(m.id, !m.active),
                            m.id === actorId && m.active,
                          );
                      }}
                    >
                      {m.active ? '停權' : '恢復'}
                    </Button>
                  </td>
                </tr>
              ))}
          </tbody>
        </Table>
      {!rows.length && !searching && <p>沒有符合條件的會員。</p>}
      {error && <p role="alert">會員載入失敗，請重試。</p>}
      {next && <Button disabled={pending || searching || busy} type="button" onClick={more}>{pending ? '載入中…' : '載入更多'}</Button>}
    </>
  );
}
