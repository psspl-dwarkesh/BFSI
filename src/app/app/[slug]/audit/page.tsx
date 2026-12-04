import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/features/workspaces/access';
import { readAudit } from '@/features/workspaces/overview';
import { canReadCases } from '@/features/workspaces/read';
import { displayDate } from '@/features/cases/presentation';
import { PageHeader } from '../page-header';
import { AuditExportButton } from './audit-export';
import styles from '../../workspace.module.css';

export const metadata = { title: 'Audit trail | Casefile' };

const actions: Record<string, string> = {
  createCase: 'Created case', saveDraft: 'Saved draft', submitIntake: 'Submitted intake', claimCase: 'Claimed review',
  addEvidence: 'Added evidence', requestEvidence: 'Requested evidence', verifyEvidence: 'Verified evidence', resubmitEvidence: 'Resubmitted evidence',
  saveAssessmentDraft: 'Saved assessment', submitAssessment: 'Submitted recommendation', claimDecision: 'Claimed decision', recordDecision: 'Recorded decision', returnForReassessment: 'Returned for reassessment',
};

export default async function AuditPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ case?: string }> }) {
  const { slug } = await params;
  const { db, membership } = await requireWorkspace(slug, `/app/${slug}/audit`);
  if (!canReadCases(membership) && !membership.roles.includes('auditor')) notFound();
  const query = await searchParams;
  const filter = typeof query.case === 'string' ? query.case.trim().toUpperCase().slice(0,30) : '';
  const all = await readAudit(db, slug);
  const filtered = filter ? all.filter((row) => row.caseRef.includes(filter)) : all;
  const rows = [...filtered].sort((a, b) => {
    const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (timeDiff !== 0) return timeDiff;
    const refDiff = b.caseRef.localeCompare(a.caseRef);
    return refDiff !== 0 ? refDiff : b.version - a.version;
  });
  return <>
    <PageHeader
      eyebrow="Accountability"
      title="Audit trail"
      subtitle="Latest 100 workspace events. Personal identifiers and document text are excluded."
      right={<AuditExportButton rows={rows} slug={slug} />}
    />
    <form className={styles.search} method="get"><label htmlFor="audit-case">Case reference</label>
      <input id="audit-case" name="case" defaultValue={filter} maxLength={30} placeholder="LC-1042" /><button className="button secondary">Filter</button></form>
    <ol className={styles.auditList}>{rows.map((row) => <li key={row.id}><div>
      {canReadCases(membership) ? <Link href={`/app/${slug}/cases/${row.caseRef}`}>{row.caseRef}</Link> : <strong>{row.caseRef}</strong>}
      <span>{actions[row.action] ?? 'Case updated'}</span></div><span>v{row.version} · {displayDate(row.createdAt)}</span></li>)}</ol>
    {!rows.length && <section className={styles.empty}><h2>No matching events</h2><p>Try another reference or clear the filter.</p></section>}
  </>;
}
