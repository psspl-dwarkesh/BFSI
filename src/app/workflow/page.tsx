import Link from 'next/link';
import type { Metadata } from 'next';
import { PublicHeader } from '@/features/site/public-header';
import { PublicFooter } from '@/features/site/public-footer';
import { ArrowIcon } from '@/features/site/icons';
import { steps } from '@/features/site/content';
import { readPublicSite } from '@/features/site/read';
import styles from '@/features/site/marketing.module.css';

export const metadata: Metadata = {
  title: 'Workflow | Casefile',
  description: 'How a lending case moves from intake through evidence and assessment to an independent decision.',
};

export const dynamic = 'force-dynamic';

export default async function WorkflowPage() {
  const site = await readPublicSite();
  return (
    <div className={styles.page}>
      <PublicHeader />
      <main>
        <section className={styles.pageHero} aria-labelledby="wf-title">
          <div className={styles.gridlines} aria-hidden="true" />
          <div className={styles.pageHeroInner}>
            <p className={styles.kicker}>The lifecycle</p>
            <h1 id="wf-title">The four stages</h1>
            <p>Case {site.sample.reference} starts as a draft and ends as a recorded decision. At each handover the system records who acted, what they produced, and the rule that had to hold.</p>
          </div>
        </section>

        <section className={styles.section} aria-label="Lifecycle stages">
          <div className={styles.lifecycle}>
            {steps.map((step) => (
              <article key={step.id} className={styles.lifeStage}>
                <div className={styles.lifeMeta}>
                  <span className={styles.lifeNumber}>{step.index}<small>{step.id}</small></span>
                  <span className={styles.lifeActor}>{step.actor}</span>
                </div>
                <div className={styles.lifeBody}>
                  <h2>{step.title}</h2>
                  <p>{step.summary}</p>
                  <dl className={styles.lifeDetails}>
                    <div className={`${styles.lifeDetail} ${styles.artifact}`}><dt>Artifact</dt><dd>{step.artifact}</dd></div>
                    <div className={`${styles.lifeDetail} ${styles.transition}`}><dt>Transition</dt><dd>{step.transition}</dd></div>
                    <div className={`${styles.lifeDetail} ${styles.exception}`}><dt>Valid exception</dt><dd>{step.exception}</dd></div>
                  </dl>
                </div>
              </article>
            ))}
          </div>

          <div className={styles.note}>
            <h2>All of this is recorded</h2>
            <p>Each transition writes a single audit event inside the same database transaction as the change itself. The <Link className={styles.roleLink} href="/trust">audit trail</Link> shows those events in order, with personal identifiers and document text left out.</p>
          </div>

          <p style={{ marginBlockStart: '2rem' }}>
            <Link className={styles.btnPrimary} href="/demo">Explore the sample case<ArrowIcon /></Link>
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
