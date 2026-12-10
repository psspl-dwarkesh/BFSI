'use client';

import { useActionState } from 'react';
import { Alert, Input, Select, SubmitButton } from '@/ui';
import { proposeOwnerAction } from './actions';

export type OwnerOption = { id: string; name: string; title: string | null };

/**
 * Propose a new business owner. The owner belongs to a version, so this drafts a new version with the same content.
 * Someone else then tests and approves it, like any other change. The server checks who may propose it.
 */
export function OwnerChange({ kind, configKey, keys, currentId, options }: { kind: 'rule_set' | 'threshold' | 'template'; configKey: string; keys?: Array<{ key: string; ownerId: string | null }>; currentId: string | null; options: OwnerOption[] }) {
  const [error, submit] = useActionState(proposeOwnerAction, null);
  return (
    <details>
      <summary className="pg-small">Change the business owner</summary>
      <form action={submit} className="pg-stack pg-stack--tight">
        {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
        <input type="hidden" name="kind" value={kind} />
        {keys ? (
          <Select name="key" label="Template" defaultValue="">
            <option value="" disabled>Choose a template</option>
            {keys.map((k) => <option key={k.key} value={k.key}>{k.key}</option>)}
          </Select>
        ) : <input type="hidden" name="key" value={configKey} />}
        <Select name="businessOwnerId" label="New business owner" defaultValue="">
          <option value="" disabled>Choose a person</option>
          {options.filter((o) => o.id !== currentId).map((o) => <option key={o.id} value={o.id}>{o.name}{o.title ? `, ${o.title}` : ''}</option>)}
        </Select>
        <Input name="reason" label="Why the owner changes" maxLength={500} />
        <p className="pg-small pg-muted">This drafts a new version. It does not change who owns the live version until it is approved.</p>
        <SubmitButton variant="secondary" size="sm" pendingLabel="Drafting…">Draft the change</SubmitButton>
      </form>
    </details>
  );
}
