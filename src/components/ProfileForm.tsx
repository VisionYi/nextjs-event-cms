'use client';

import { Button } from '@/components/ui/button';
import { useActionState, type ReactNode } from 'react';
import type { ProfileActionState } from '@/actions/profile';

export default function ProfileForm({ action, label, icon, children }: {
  action: (state: ProfileActionState, form: FormData) => Promise<ProfileActionState>;
  label: string; icon?: ReactNode; children?: ReactNode;
}) {
  const [state, submit, pending] = useActionState(action, { message: '' });

  return <form action={submit}>
    {children}
    <Button type="submit" variant="primary" disabled={pending}>{icon}{pending ? '處理中…' : label}</Button>
    {state.message && <p role={state.ok ? 'status' : 'alert'}>{state.message}</p>}
  </form>;
}
