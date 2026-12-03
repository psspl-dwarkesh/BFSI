'use client';

import Link from 'next/link';
import styles from './workspace.module.css';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section className={styles.empty}>
      <h1>Workspace temporarily unavailable</h1>
      <p>If retrying does not restore access, contact your workspace administrator.</p>
      <div className={styles.actions}>
        <button className="button" onClick={reset}>Retry</button>
        <Link href="/" className="button secondary">Return home</Link>
      </div>
    </section>
  );
}
