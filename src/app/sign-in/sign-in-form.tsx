'use client';

import { useActionState, useState } from 'react';
import { signIn } from './actions';

export function SignInForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(signIn, '');
  const [email, setEmail] = useState('');
  return (
    <form action={action} className="form-stack">
      <input type="hidden" name="next" value={next} />
      <label>Email address<input name="email" type="email" autoComplete="username" value={email}
        onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={1024} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}
