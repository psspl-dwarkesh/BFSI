'use client';
// C1 Login / verify: mobile (or work email) → one-time code → signed in. The demo shows the code on screen.
import { useActionState, useState } from 'react';
import { requestLoginCode, verifyLoginCode, type CodeState } from '@/server/actions/auth';
import type { ActionResult } from '@/server/command';
import { Alert } from '@/ui/Alert';
import { Input } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { Button } from '@/ui/Button';

type Portal = 'c' | 'p' | 'ops' | 'admin';
type Copy = {
  idLabel: string; idHint: string; idPlaceholder: string; send: string; sending: string; codeLabel: string; codeHint: string;
  verify: string; verifying: string; demoCode: string; demoNote: string; change: string; genericSent: string;
};

export function SignInForm({ portal, next, copy }: { portal: Portal; next: string; copy: Copy }) {
  const [requestState, requestAction] = useActionState<ActionResult<CodeState> | null, FormData>(requestLoginCode, null);
  const [verifyState, verifyAction] = useActionState<ActionResult<null> | null, FormData>(verifyLoginCode, null);
  const [editing, setEditing] = useState(false);
  const challenge = !editing && requestState?.ok ? requestState.data : null;

  if (challenge && challenge.challengeId) {
    return (
      <div className="signin-step">
        <Alert tone="info" title={copy.demoCode} role="status">
          <span className="signin-code" aria-label={challenge.demoCode.split('').join(' ')}>{challenge.demoCode}</span>
          <span className="signin-code-note">{copy.demoNote}</span>
        </Alert>
        <form action={verifyAction} className="signin-form" noValidate>
          <input type="hidden" name="challengeId" value={challenge.challengeId} />
          <input type="hidden" name="next" value={next} />
          <Input
            autoFocus
            name="code"
            label={copy.codeLabel}
            hint={copy.codeHint.replace('{to}', challenge.sentTo)}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            error={verifyState && !verifyState.ok ? verifyState.error : undefined}
          />
          <SubmitButton pendingLabel={copy.verifying} block>{copy.verify}</SubmitButton>
        </form>
        <div className="signin-secondary">
          <Button variant="link" size="sm" onClick={() => setEditing(true)}>{copy.change}</Button>
        </div>
      </div>
    );
  }

  return (
    <form action={(fd) => { setEditing(false); requestAction(fd); }} className="signin-form" noValidate>
      <input type="hidden" name="portal" value={portal} />
      <Input
        name="identifier"
        label={copy.idLabel}
        hint={copy.idHint}
        placeholder={copy.idPlaceholder}
        autoComplete={portal === 'c' ? 'tel' : 'username'}
        inputMode={portal === 'c' ? 'tel' : 'email'}
        required
        error={requestState && !requestState.ok ? requestState.error : undefined}
      />
      {requestState?.ok && !requestState.data?.challengeId && !editing ? (
        <Alert tone="info" role="status" compact>{copy.genericSent}</Alert>
      ) : null}
      <SubmitButton pendingLabel={copy.sending} block>{copy.send}</SubmitButton>
    </form>
  );
}
