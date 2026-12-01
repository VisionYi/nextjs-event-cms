'use client';

import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

export type PhotoMetadata = { category: string; summary: string };

export function PhotoCategoryField({ label = '照片分類', choices, value, onChange, onCreate }: {
  label?: string;
  choices: string[];
  value: string;
  onChange: (name: string) => void;
  onCreate: (name: string) => void;
}) {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  function create() {
    const name = draft.trim();

    if (!name) return;
    onCreate(name);
    onChange(name);
    setAdding(false);
    setDraft('');
  }

  return <div className="photo-metadata">
    <label htmlFor={id}>{label}</label>
    <div className="photo-metadata__category">
      <NativeSelect id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <NativeSelectOption value="" disabled>請選擇分類</NativeSelectOption>
        {[...new Set([...choices, value].filter(Boolean))].map((option) => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}
      </NativeSelect>
      <Button type="button" variant="outline" aria-label="新增分類" aria-expanded={adding} title="新增分類" onClick={() => setAdding(!adding)}>
        <Plus size={18} aria-hidden="true" />
      </Button>
    </div>
    {adding && <div className="photo-metadata__add">
      <label>新增照片分類
        <Input autoFocus maxLength={200} placeholder="例如：美食紀錄" value={draft} onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); create(); } }} />
      </label>
      <div className="photo-dialog-actions">
        <Button type="button" variant="outline" onClick={() => { setAdding(false); setDraft(''); }}>取消新增</Button>
        <Button type="button" variant="primary" disabled={!draft.trim()} onClick={create}>建立並選取</Button>
      </div>
    </div>}
  </div>;
}

export default function PhotoMetadataFields({ value, choices, onChange, onCreate }: {
  value: PhotoMetadata;
  choices: string[];
  onChange: (next: PhotoMetadata) => void;
  onCreate: (name: string) => void;
}) {
  return <div className="photo-metadata">
    <PhotoCategoryField choices={choices} value={value.category} onCreate={onCreate} onChange={(category) => onChange({ ...value, category })} />
    <label>照片摘要（選填）
      <Textarea rows={4} maxLength={500} value={value.summary} onChange={(event) => onChange({ ...value, summary: event.target.value })} />
    </label>
  </div>;
}
