import Link from 'next/link';
import type { Metadata } from 'next';
import { PublicHeader } from '@/features/site/public-header';
import { PublicFooter } from '@/features/site/public-footer';
import { ArrowIcon, CheckIcon } from '@/features/site/icons';
import { BRAND, controls, sampleCase } from '@/features/site/content';
import styles from '@/features/site/marketing.module.css';

export const metadata: Metadata = {
  title: 'Trust | Casefile',
  description: 'What you can observe about role access, review separation, evidence versioning and the audit trail.',
};

const trace = [
  { title: 'Evidence verified', note: 'Analyst marks the current registration and inventory documents as verified.', ref: 'verifyEvidence · v6' },
  { title: 'Recommendation frozen', note: 'Submitting the assessment snapshots exactly the evidence versions it relied on.', ref: 'submitAssessment · v7' },
  { title: 'Independent claim', note: 'A different person — never the recommending analyst — claims the decision.', ref: 'claimDecision · v8' },
  { title: 'Decision recorded', note: 'The approver records a simulated outcome against the frozen snapshot.', ref: 'recordDecision · v9' },
];

export default function TrustPage() {
  return (
    <div className={styles.page}>
      <PublicHeader brand={BRAND} />
      <main>
        <section className={styles.pageHero} aria-labelledby="trust-title">
          <div className={styles.pageHeroInner}>
            <p className={styles.kicker}>What you can observe</p>
            <h1 id="trust-title">Trust is a trail you can follow.</h1>
            <p>This is a synthetic demonstration, so we publish only what the running system actually enforces. Below is what you can observe for yourself, and the decision trace that records it.</p>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.twoCol}>
            <div className={styles.prose}>
              <p>Four things hold across every case. Access is scoped to a role. The person who recommends a case is never the person who decides it. Replacing a document keeps the version it replaced. And every stage change is written to an audit trail in the same transaction as the change.</p>
              <p>None of this depends on the interface behaving. The rules live in the database, and each one is covered by an automated test that runs on every change. The trace beside this paragraph is the shape of the record a single decision leaves.</p>
              <p style={{ marginBlockStart: '1.5rem' }}>
                <Link className={styles.roleLink} href="/demo">See the decision trail in the demo<ArrowIcon /></Link>
              </p>
            </div>

            <div className={styles.traceCard}>
              <p><strong>{sampleCase.reference} · {sampleCase.name}</strong><br />Decision trace — illustrative</p>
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
            <h2 id="trust-controls">Every claim maps to a test.</h2>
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
      <PublicFooter brand={BRAND} />
    </div>
  );
}
