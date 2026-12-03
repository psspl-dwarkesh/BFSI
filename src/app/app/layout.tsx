import Link from 'next/link';
import { signOut } from '@/app/sign-in/actions';
import styles from './workspace.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Workspace | Casefile', robots: { index: false, follow: false } };

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#workspace-main">Skip to workspace</a>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/app" className="brand-link">Casefile</Link>
          <nav aria-label="Workspace navigation">
            <Link href="/app">Workspaces</Link>
            <form action={signOut}><button className="button secondary">Sign out</button></form>
          </nav>
        </div>
      </header>
      <main className={styles.shell} id="workspace-main" tabIndex={-1}>{children}</main>
    </>
  );
}
