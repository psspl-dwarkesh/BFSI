'use client';

import { useActionState, useState } from 'react';
import { signIn } from '@/app/sign-in/actions';
import { enterDemo } from '@/app/demo/actions';
import { Icon } from './icons';
import type { DemoRole } from './demo-roles';
import styles from './marketing.module.css';

/* Combined workspace sign-in + demo role entry. A role card visibly fills the
   email/password fields and then dispatches the enterDemo action; the real
   password is resolved server-side inside enterDemo and never reaches the client,
   so the filled password field is a placeholder mask only. */

export function AuthPanel({
  next, roles, supabaseReady, variant = 'signin',
}: { next: string; roles: DemoRole[]; supabaseReady: boolean; variant?: 'signin' | 'demo' }) {
  const [signInError, signInAction, signingIn] = useActionState(signIn, '');
  const [demoError, demoAction, enteringDemo] = useActionState(enterDemo, '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activeRole, setActiveRole] = useState<string | null>(null);
  const [arming, setArming] = useState(false);

  const locked = arming || enteringDemo || signingIn;

  const pickRole = (role: DemoRole) => {
    if (locked || !supabaseReady) return;
    setActiveRole(role.id);
    setArming(true);
    setEmail(role.email);
    setPassword('demo-workspace-access');       // placeholder shown as dots; never submitted
    window.setTimeout(() => {
      setArming(false);
      const payload = new FormData();
      payload.set('role', role.id);
      demoAction(payload);
    }, 640);
  };

  const manualForm = (
    <form action={signInAction} className="form-stack">
      <input type="hidden" name="next" value={next} />
      <label>Email address
        <input name="email" type="email" autoComplete="username" value={email}
          onChange={(e) => setEmail(e.target.value)} required maxLength={254} disabled={locked} placeholder="you@workspace.example" />
      </label>
      <label>Password
        <input name="password" type="password" autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} required maxLength={1024} disabled={locked} placeholder="Your workspace password" />
      </label>
      {signInError && <p className="form-error" role="alert">{signInError}</p>}
      <button className="button" disabled={locked || !supabaseReady}>
        {signingIn ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );

  const roleCards = (
    <div>
      <div className={styles.rolePicker}>
        {roles.map((role) => {
          const busy = activeRole === role.id && (arming || enteringDemo);
          return (
            <button type="button" key={role.id} className={styles.rolePick}
              onClick={() => pickRole(role)} disabled={locked || !supabaseReady} aria-busy={busy}>
              <span className={styles.rolePickIcon}><Icon name={role.icon} size={22} /></span>
              <span className={styles.rolePickText}>
                <strong>{role.name}</strong>
                <span>{busy ? 'Filling credentials — signing in…' : role.blurb}</span>
              </span>
              <span className={styles.rolePickGo} aria-hidden="true">
                <Icon name={busy ? 'check' : 'arrowRight'} size={18} />
              </span>
            </button>
          );
        })}
      </div>
      {demoError && <p className="form-error" role="alert" style={{ marginBlockStart: '0.75rem' }}>{demoError}</p>}
      <p className={styles.authHint}>Demo credentials fill in automatically. Passwords are resolved on the server and never sent to your browser.</p>
    </div>
  );

  if (variant === 'demo') {
    return (
      <div className={styles.authStack}>
        {roleCards}
        <div className={styles.authDivider}><span>or sign in with a workspace account</span></div>
        {manualForm}
      </div>
    );
  }
  return (
    <div className={styles.authStack}>
      {manualForm}
      <div className={styles.authDivider}><span>or open a demo desk instantly</span></div>
      {roleCards}
    </div>
  );
}
