import styles from '../../workspace.module.css';

export default function LoadingCases() {
  return <section className={styles.panel} role="status" aria-live="polite">
    <h1>Opening case workspace…</h1>
    <p className={styles.muted}>Loading your workspace records.</p>
  </section>;
}
