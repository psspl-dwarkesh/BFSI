'use client';
// ID and password sign-in, plus one-click role cards. A card fills the ID and password fields, then submits the
// same form, so a quick sign-in goes through exactly the same check as a typed one.
import { useActionState, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { signInWithPassword } from '@/server/actions/auth';
import type { ActionResult } from '@/server/command';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Form';

type Person = { id: string; name: string; roleLabel: string; portalLabel: string; loginId: string; persona: string };
type Copy = {
  idLabel: string; idPlaceholder: string; passwordLabel: string; show: string; hide: string;
  submit: string; submitting: string; peopleTitle: string; peopleSub: string; busy: string;
};

const TONES = ['teal', 'blue', 'violet', 'amber', 'slate', 'green'] as const;

function initials(name: string): string {
  const parts = name.replace(/^Dr\.?\s+/i, '').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function SignInPanel({ next, copy, people, rolePassword, preselect }: {
  next: string;
  copy: Copy;
  people: Person[];
  /** Present only while one-click sign-in is switched on. */
  rolePassword: string | null;
  preselect?: string;
}) {
  const [state, action, pending] = useActionState<ActionResult<null> | null, FormData>(signInWithPassword, null);
  const initial = rolePassword ? people.find((p) => p.persona === preselect) : undefined;
  const [identifier, setIdentifier] = useState(initial?.loginId ?? '');
  const [password, setPassword] = useState(initial && rolePassword ? rolePassword : '');
  const [picked, setPicked] = useState(initial?.id ?? '');
  const [show, setShow] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const error = state && !state.ok ? state.error : undefined;

  const quickSignIn = (person: Person) => {
    if (!rolePassword) return;
    // Fill the fields first so the submitted form carries them.
    flushSync(() => { setIdentifier(person.loginId); setPassword(rolePassword); setPicked(person.id); });
    formRef.current?.requestSubmit();
  };

  return (
    <>
      <form ref={formRef} action={action} className="signin-form" noValidate>
        <input type="hidden" name="next" value={next} />
        <Input
          name="identifier"
          label={copy.idLabel}
          placeholder={copy.idPlaceholder}
          autoComplete="username"
          required
          value={identifier}
          onChange={(e) => { setIdentifier(e.target.value); setPicked(''); }}
          prefix={<Icon name="mail" size={16} />}
        />
        <div className="signin__pw">
          <Input
            name="password"
            type={show ? 'text' : 'password'}
            label={copy.passwordLabel}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => { setPassword(e.target.value); setPicked(''); }}
            prefix={<Icon name="key" size={16} />}
            className="signin__pw-input"
          />
          <button type="button" className="signin__reveal" aria-label={show ? copy.hide : copy.show} aria-pressed={show} onClick={() => setShow((s) => !s)}>
            <Icon name={show ? 'eye-off' : 'eye'} size={16} />
          </button>
        </div>
        {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
        <Button type="submit" variant="primary" block disabled={pending} iconEnd={pending ? undefined : 'arrow-right'}>
          {pending ? copy.submitting : copy.submit}
        </Button>
      </form>
      {rolePassword && people.length > 0 ? (
        <section className="signin__people" aria-labelledby="signin-people-title">
          <h2 id="signin-people-title">{copy.peopleTitle}</h2>
          <p>{copy.peopleSub}</p>
          <ul>
            {people.map((person, i) => (
              <li key={person.id}>
                <button type="button" className="signin__person" aria-pressed={picked === person.id} disabled={pending} onClick={() => quickSignIn(person)}>
                  <span className="signin__avatar" data-tone={TONES[i % TONES.length]} aria-hidden="true">{initials(person.name)}</span>
                  <span className="signin__person-text">
                    <b>{person.name}</b>
                    <small>{pending && picked === person.id ? copy.busy : person.roleLabel}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
