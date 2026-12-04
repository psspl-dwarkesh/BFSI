import Link from 'next/link';
import { notFound } from 'next/navigation';
import { queryCases, workspaceSlug } from '@/features/cases/http';
import { displayAmount, displayDate, nextSteps, stageLabels } from '@/features/cases/presentation';
import { requireWorkspace } from '@/features/workspaces/access';
import { canReadCases, roleLabels } from '@/features/workspaces/read';
import { Icon } from '@/features/site/icons';
import styles from '../../workspace.module.css';

export const metadata = { title: 'Case queue | Casefile' };

type Query = { stage?: string | string[]; cursor?: string | string[]; q?: string | string[] };
const filters = [
  ['', 'All cases'], ['draft', 'Drafts'], ['review_ready', 'Ready for review'], ['in_review', 'In review'], ['needs_evidence', 'Needs evidence'],
  ['decision_ready', 'Decisions'], ['approved', 'Approved'], ['declined', 'Declined'],
] as const;

export default async function CasesPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Query>;
}) {
  const { slug } = await params;
  if (!workspaceSlug.safeParse(slug).success) notFound();
  const path = `/app/${slug}/cases`;
  const { db, membership } = await requireWorkspace(slug, path);
  if (!canReadCases(membership)) return <section className={styles.empty}>
    <h1>{membership.name}</h1><p>Your current workspace role does not include access to the case queue.</p>
    <Link href="/app" className="button secondary">Choose a workspace</Link>
  </section>;

  const query = await searchParams;
  const stage = typeof query.stage === 'string' ? query.stage : '';
  const selected = filters.some(([value]) => value === stage) ? stage : '';
  const cursor = typeof query.cursor === 'string' ? query.cursor : '';
  const search = typeof query.q === 'string' ? query.q.trim().slice(0,100) : '';
  const filterUrl = (value: string) => `${path}?${new URLSearchParams({ ...(value && { stage: value }), ...(search && { q: search }) })}`;
  const request = new URLSearchParams();
  if (selected) request.set('stage', selected);
  if (cursor) request.set('cursor', cursor);
  if (search) request.set('q', search);
  const result = await queryCases(db, slug, request);
  if (result instanceof Response && result.status === 404) notFound();
  if (result instanceof Response && result.status === 422) return <section className={styles.empty}>
    <h1>Case queue</h1><p>This queue link has expired or has an invalid filter.</p>
    <Link href={path} className="button">Restart queue</Link>
  </section>;
  if (result instanceof Response) throw new Error('Case queue unavailable');

  const canCreate = membership.roles.includes('intake');
  return (
    <>
      <div className={styles.heading}>
        <div><p className={styles.context}>{membership.name} · {membership.roles.map((role) => roleLabels[role]).join(' · ')}</p>
          <h1>Case queue</h1><p className={styles.muted}>Open a case to see who has the next action.</p></div>
        {canCreate && <Link className="button" href={`${path}/new`}><Icon name="plus" size={16} />New case</Link>}
      </div>
      <form className={styles.search} method="get"><label htmlFor="case-search">Find a case</label>
        <input id="case-search" name="q" placeholder="Name or case reference" defaultValue={search} maxLength={100} />
        {selected && <input type="hidden" name="stage" value={selected} />}<button className="button secondary">Search</button>
        {search && <Link href={path}>Clear</Link>}
      </form>
      <nav aria-label="Filter case queue" className={styles.filters}>
        {filters.map(([value, label]) => <Link href={filterUrl(value)}
          key={value} aria-current={selected === value ? 'page' : undefined}>{label}</Link>)}
      </nav>
      {result.items.length ? <ul className={styles.queue} aria-label="Cases">
        {result.items.map((item) => <li key={item.caseRef}>
          <div><small>{item.caseRef}</small><Link href={`${path}/${item.caseRef}`}>{item.applicantName ?? 'Untitled case'}</Link></div>
          <div><span className={styles.status} data-stage={item.stage}>{stageLabels[item.stage]}</span><small>{nextSteps[item.stage]}</small></div>
          <div className={styles.queueMeta}><strong>{displayAmount(item.amountMinor)}</strong>
            <small>{item.dueAt ? `Due ${displayDate(item.dueAt)}` : 'No review deadline'}</small></div>
        </li>)}
      </ul> : <section className={styles.empty}><h2>{selected ? 'No cases in this stage' : 'No cases in this workspace'}</h2>
        {selected ? <Link href={path}>View all cases</Link>
          : <p>{canCreate ? 'Create a case to begin intake.' : 'Intake cases will appear here as they are created.'}</p>}
      </section>}
      <div className={styles.actions}>
        {cursor && <Link className="button secondary" href={filterUrl(selected)}>First page</Link>}
        {result.nextCursor && <Link className="button secondary" href={`${path}?${new URLSearchParams({
          ...(selected && { stage: selected }), ...(search && { q: search }), cursor: result.nextCursor,
        })}`}>Next page</Link>}
      </div>
    </>
  );
}
