'use client';

import { useActionState } from 'react';
import { enterDemo } from './actions';
import styles from '../app/workspace.module.css';

const roles = [
  { id: 'intake', name: 'Intake officer', description: 'Create applications and supply requested evidence.' },
  { id: 'analyst', name: 'Credit analyst', description: 'Review documents and prepare a recommendation.' },
  { id: 'approver', name: 'Approver', description: 'Review recommendations and record simulated decisions.' },
  { id: 'auditor', name: 'Auditor', description: 'Inspect workspace activity and case pipeline reports.' },
];

export function DemoForm() {
  const [error, action, pending] = useActionState(enterDemo, '');
  return <form action={action}>
    <div className={styles.demoRoles}>{roles.map((role) => <button name="role" value={role.id} key={role.id} disabled={pending}>
      <strong>{role.name}<span aria-hidden="true">↗</span></strong><span>{role.description}</span><em>{pending ? 'Opening…' : 'Open workspace'}</em>
    </button>)}</div>
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>;
}
