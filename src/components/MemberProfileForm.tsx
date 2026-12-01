'use client';

import { Input } from '@/components/ui/input';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { profileAction } from '@/actions/profile';
import { normalizeName } from '@/lib/profile';
import ProfileForm from './ProfileForm';

export default function MemberProfileForm({ fullName, nickname, returnTo }: { fullName: string; nickname: string; returnTo?: string }) {
  const router = useRouter();
  const [draftFullName, setFullName] = useState(fullName);
  const [draftNickname, setNickname] = useState(nickname);

  return <ProfileForm label="儲存資料" action={
    async (state, form) => {
      const result = await profileAction(state, form);

      if (result.ok) {
        setNickname(normalizeName(String(form.get('nickname'))));
        setFullName(normalizeName(String(form.get('fullname'))));
        if (returnTo) router.replace(returnTo);
      }

      return result;
    }}>
    <label>姓名 <Input name="fullname" value={draftFullName} onChange={event => setFullName(event.target.value)} required maxLength={80} /></label>
    <label>暱稱 <Input name="nickname" value={draftNickname} onChange={event => setNickname(event.target.value)} required maxLength={80} /></label>
  </ProfileForm>;
}
