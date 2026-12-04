import Link from 'next/link';
import type { Metadata } from 'next';
import { PublicHeader } from '@/features/site/public-header';
import { PublicFooter } from '@/features/site/public-footer';
import { ArrowIcon, CheckIcon } from '@/features/site/icons';
import { controls } from '@/features/site/content';
import { readPublicSite } from '@/features/site/read';
import styles from '@/features/site/marketing.module.css';

export const metadata: Metadata = {
  title: 'Trust | Casefile',
  description: 'What you can observe about role access, review separation, evidence versioning and the audit trail.',
};

export const dynamic = 'force-dynamic';

const trace = [
  { title: 'Evidence verified', note: 'The analyst marks the current registration and inventory documents as verified.', ref: 'verifyEvidence · v6' },
  { title: 'Recommendation locked', note: 'Submitting the assessment records the exact evidence versions it relied on.', ref: 'submitAssessment · v7' },
  { title: 'Independent claim', note: 'A second person, not the recommending analyst, claims the decision.', ref: 'claimDecision · v8' },
  { title: 'Decision recorded', note: 'The approver records a simulated outcome against the locked snapshot.', ref: 'recordDecision · v9' },
];

export default async function TrustPage() {
  const site = await readPublicSite();
  return (
    <div className={styles.page}>
      <PublicHeader />
      <main>
        <section className={styles.pageHero} aria-labelledby="trust-title">
          <div className={styles.pageHeroInner}>
            <p className={styles.kicker}>What you can observe</p>
            <h1 id="trust-title">What you can verify</h1>
            <p>This is a synthetic demonstration, so we show only what the running system enforces. Here is what you can check for yourself, and the record a single decision leaves.</p>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.twoCol}>
            <div className={styles.prose}>
              <p>Four rules hold on every case. Access is scoped to a role. The person who recommends a case is not the person who decides it. Replacing a document keeps the version it replaced. And every stage change is written to the audit trail in the same transaction as the change itself.</p>
              <p>These rules live in the database, not the interface, and each one has an automated test that runs on every change. The trace on the right shows the record a single decision leaves.</p>
              <p style={{ marginBlockStart: '1.5rem' }}>
                <Link className={styles.roleLink} href="/demo">See the decision trail in the demo<ArrowIcon /></Link>
              </p>
            </div>

            <div className={styles.traceCard}>
              <p><strong>{site.sample.reference} · {site.sample.name}</strong><br />Decision trace (sample)</p>
              <div className={styles.trace}>
                {trace.map((item) => (
                  <div key={item.ref} className={styles.traceStep}>
                    <h3>{item.title}</h3>
                    <p>{item.note} <code>{item.ref}</code></p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="trust-controls">
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Controls with proof</p>
            <h2 id="trust-controls">Each control has a test</h2>
          </div>
          <div className={styles.controlGrid}>
            {controls.map((control) => (
              <article key={control.title} className={styles.controlCard}>
                <h3><CheckIcon className={styles.check} />{control.title}</h3>
                <p>{control.body}</p>
                <span className={styles.controlProof}>{control.proof}</span>
              </article>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
