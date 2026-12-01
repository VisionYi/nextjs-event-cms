'use client';

import { useState } from 'react';
import ActivityImage from '@/components/ActivityImage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { editEventPhotoAction } from '@/actions/event-photos';
import { storedPhotoAsset, type StoredEventPhoto } from '@/contracts/event-photos';
import PhotoMetadataFields from './PhotoMetadataFields';

export default function PhotoEditDialog({ slug, photo, choices, close, onSaved }: {
  slug: string;
  photo: StoredEventPhoto;
  choices: string[];
  close: () => void;
  onSaved: (photo: StoredEventPhoto) => void;
}) {
  const [value, setValue] = useState({ category: photo.category, summary: photo.summary });
  const [draftCategories, setDraftCategories] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setSaving(true);
    setError('');
    const input = { slug, id: photo.id, ...value };

    try {
      const result = await editEventPhotoAction({ ...input, version: photo.version });

      if (!result.ok) {
        setError(result.message);

        return;
      }
      onSaved(result.data);
      close();
    } catch {
      setError('無法確認儲存結果，請重新載入再操作。');
    } finally {
      setSaving(false);
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !saving) close(); }}>
    <DialogContent showCloseButton={!saving} className="photo-edit-dialog dashboard-form-fields">
      <DialogTitle asChild><h3 className="photo-dialog-title">編輯照片</h3></DialogTitle>
      <DialogDescription className="sr-only">修改照片的分類與摘要。</DialogDescription>
      <div className="photo-edit-dialog__layout">
        <ActivityImage className="photo-edit-dialog__preview" image={storedPhotoAsset(photo)} priority />
        <fieldset disabled={saving}>
          <PhotoMetadataFields value={value} choices={[...choices, ...draftCategories]} onChange={setValue}
            onCreate={(name) => setDraftCategories((current) => [...current, name])} />
        </fieldset>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="photo-dialog-actions">
        <Button type="button" variant="outline" disabled={saving} onClick={close}>取消</Button>
        <Button type="button" variant="primary" disabled={saving || !value.category.trim()} onClick={save}>儲存變更</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
