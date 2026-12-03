import Link from 'next/link';
import { DemoForm } from './demo-form';
import styles from '../app/workspace.module.css';

export const metadata = { title: 'Open the portal | Casefile', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function DemoPage() {
  return <main className={styles.demoPage}>
    <Link href="/" className="brand-link">Casefile</Link>
    <div className={styles.demoIntro}><p className={styles.context}>The lending operations workspace</p><h1>Choose your desk.</h1>
      <p>Follow a case from intake and evidence review to an independent decision. Each role has its own queue and actions.</p>
      <p className={styles.demoWarning}>Shared demo · Synthetic data only. Changes are visible to other demo visitors. Every approval is simulated.</p>
    </div>
    <DemoForm />
    <p><Link href="/sign-in">Sign in with your own workspace account</Link></p>
  </main>;
}
