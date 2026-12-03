'use client';

import { useActionState } from 'react';
import { enterDemo } from './actions';
import { Icon } from '@/features/site/icons';
import styles from '@/features/site/marketing.module.css';

const roles = [
  { id: 'intake', icon: 'file', name: 'Intake officer', description: 'Open applications and supply requested evidence.' },
  { id: 'analyst', icon: 'scale', name: 'Credit analyst', description: 'Review documents and prepare a recommendation.' },
  { id: 'approver', icon: 'stamp', name: 'Approver', description: 'Review recommendations and record a simulated decision.' },
  { id: 'auditor', icon: 'eye', name: 'Auditor', description: 'Inspect workspace activity and pipeline reports.' },
];

export function DemoForm() {
  const [error, action, pending] = useActionState(enterDemo, '');
  return (
    <form action={action}>
      <div className={styles.rolePicker}>
        {roles.map((role) => (
          <button name="role" value={role.id} key={role.id} disabled={pending} className={styles.rolePick}>
            <span className={styles.rolePickIcon}><Icon name={role.icon} size={22} /></span>
            <span className={styles.rolePickText}>
              <strong>{role.name}</strong>
              <span>{pending ? 'Opening…' : role.description}</span>
            </span>
            <span className={styles.rolePickGo} aria-hidden="true"><Icon name="arrowRight" size={18} /></span>
          </button>
        ))}
      </div>
      {error && <p className="form-error" role="alert" style={{ marginBlockStart: '1rem', maxInlineSize: '42rem' }}>{error}</p>}
    </form>
  );
}
