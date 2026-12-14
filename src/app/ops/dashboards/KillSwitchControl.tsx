'use client';

// The type-to-confirm kill switch on the manager dashboard, with the server's answer shown under it when the switch
// was not changed (wrong phrase, missing role, or a refusal from the domain).
import { useState, type ReactNode } from 'react';
import { Alert } from '@/ui/Alert';
import { KillSwitchConfirm } from '@/ui';
import { setKillSwitchFromOpsAction } from './actions';

export function KillSwitchControl(props: {
  triggerLabel: string; triggerVariant: 'danger' | 'secondary'; title: string; description: ReactNode; confirmPhrase: string; confirmLabel: string;
  hiddenFields: Record<string, string>;
}) {
  const [error, setError] = useState<string | null>(null);
  async function action(form: FormData) {
    setError(await setKillSwitchFromOpsAction(form));
  }
  return (
    <span className="pg-stack pg-stack--tight">
      <KillSwitchConfirm {...props} action={action} />
      {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
    </span>
  );
}
