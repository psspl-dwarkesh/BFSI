import Link from 'next/link';
import { notFound } from 'next/navigation';
import { workspaceSlug } from '@/features/cases/http';
import { requireWorkspace } from '@/features/workspaces/access';
import { CaseForm } from '../case-form';
import styles from '../../../workspace.module.css';

export const metadata = { title: 'New case | Casefile' };

export default async function NewCasePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!workspaceSlug.safeParse(slug).success) notFound();
  const queue = `/app/${slug}/cases`;
  const { membership } = await requireWorkspace(slug, `${queue}/new`);
  if (!membership.roles.includes('intake')) notFound();
  return (
    <>
      <Link className={styles.back} href={queue}>← Case queue</Link>
      <div className={styles.heading}><div><p className={styles.context}>{membership.name}</p><h1>New case</h1>
        <p className={styles.muted}>Working capital · INR. You can save an incomplete draft.</p></div></div>
      <section className={`${styles.panel} ${styles.narrow}`} aria-label="Draft details">
        <CaseForm slug={slug} reference={null} version={null} retryKey={crypto.randomUUID()} values={{ name: '', amount: '', purpose: '' }} />
      </section>
    </>
  );
}
