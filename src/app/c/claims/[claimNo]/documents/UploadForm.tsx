'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Button, Select } from '@/ui';
import { uploadClaimDocument } from './upload-actions';

type ChecklistOption = { code: string; label: string; why: string; mandatory: boolean };

export function UploadForm({ claimNo, checklist, locale }: { claimNo: string; checklist: ChecklistOption[]; locale: Locale }) {
  const [error, submit, pending] = useActionState(uploadClaimDocument, null);
  const hi = locale === 'hi';
  const options: ChecklistOption[] = [
    ...checklist,
    { code: 'other', label: hi ? 'अन्य दस्तावेज़' : 'Another document', why: '', mandatory: false },
  ];

  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      <input type="hidden" name="claimNo" value={claimNo} />
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="checklistCode" label={hi ? 'यह दस्तावेज़ क्या है?' : 'What is this document?'} required defaultValue={options[0]?.code}>
        {options.map((o) => <option key={o.code} value={o.code}>{o.label}{o.mandatory ? (hi ? ' (ज़रूरी)' : ' (required)') : ''}</option>)}
      </Select>
      <label className="ui-field">
        <span className="ui-field__label">{hi ? 'फ़ाइल चुनें' : 'Choose a file'}</span>
        <input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf,text/plain" className="ui-input" />
        <span className="ui-field__hint">{hi ? 'फ़ोटो (JPG/PNG), PDF या टेक्स्ट · 5 MB तक' : 'Photo (JPG/PNG), PDF or text · up to 5 MB'}</span>
      </label>
      <div className="pg-actions">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? (hi ? 'अपलोड हो रहा है…' : 'Uploading…') : (hi ? 'दस्तावेज़ अपलोड करें' : 'Upload document')}</Button>
      </div>
    </form>
  );
}
