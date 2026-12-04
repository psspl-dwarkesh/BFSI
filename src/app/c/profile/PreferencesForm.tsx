'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Button, Select } from '@/ui';
import { savePreferences } from './actions';

export function PreferencesForm({ locale, current }: { locale: Locale; current: { language: string; preferredChannel: string } }) {
  const [error, submit, pending] = useActionState(savePreferences, null);
  const hi = locale === 'hi';
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <div className="pg-grid">
        <Select name="language" label={hi ? 'भाषा' : 'Language'} defaultValue={current.language}>
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
        </Select>
        <Select name="preferredChannel" label={hi ? 'पसंदीदा चैनल' : 'Preferred channel'} defaultValue={current.preferredChannel}>
          <option value="whatsapp">WhatsApp</option>
          <option value="sms">SMS</option>
          <option value="email">{hi ? 'ईमेल' : 'Email'}</option>
          <option value="app">{hi ? 'ऐप सूचना' : 'App notification'}</option>
          <option value="voice">{hi ? 'वॉइस कॉल' : 'Voice call'}</option>
        </Select>
      </div>
      <div className="pg-actions"><Button type="submit" variant="secondary" disabled={pending}>{pending ? (hi ? 'सहेजा जा रहा है…' : 'Saving…') : (hi ? 'सहेजें' : 'Save preferences')}</Button></div>
    </form>
  );
}
