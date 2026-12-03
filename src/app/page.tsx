import Link from 'next/link';
import { readPublicSite } from '@/features/site/read';
import { displayAmount } from '@/features/cases/presentation';
import { PublicHeader } from '@/features/site/public-header';
import { PublicFooter } from '@/features/site/public-footer';
import { ArrowIcon, CheckIcon } from '@/features/site/icons';
import { steps, roles, controls } from '@/features/site/content';
import styles from '@/features/site/marketing.module.css';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const site = await readPublicSite();
  const sample = site.sample;
  return (
    <div className={styles.page}>
      <PublicHeader brand={site.brand} />
      <main>
        {/* Hero */}
        <section className={styles.hero} aria-labelledby="intro">
          <div className={styles.gridlines} aria-hidden="true" />
          <div className={styles.heroInner}>
            <div>
              <p className={styles.eyebrow}>Lending operations · Synthetic demo</p>
              <h1 id="intro" className={styles.heroTitle}>Every decision has a&nbsp;<em>record</em>.</h1>
              <p className={styles.heroLede}>{site.description}</p>
              <div className={styles.heroActions}>
                <Link className={styles.btnPrimary} href="/demo">Explore the sample case<ArrowIcon /></Link>
                <Link className={styles.btnGhost} href="/sign-in">{site.signInLabel}</Link>
              </div>
              <dl className={styles.heroMeta}>
                <div><dt>4</dt><dd>Roles</dd></div>
                <div><dt>7</dt><dd>Case stages</dd></div>
                <div><dt>100%</dt><dd>Audited actions</dd></div>
              </dl>
            </div>

            <article className={styles.caseFile} aria-labelledby="sample-heading">
              <span className={styles.caseTab}>{sample.notice}</span>
              <div className={styles.caseFileHead}>
                <span className={styles.caseRef}>{sample.reference}</span>
                <span className={styles.pill}>{sample.stage}</span>
              </div>
              <h2 id="sample-heading" className={styles.caseName}>{sample.name}</h2>
              <dl className={styles.caseRows}>
                <div><dt>{sample.productLabel}</dt><dd>{sample.product}</dd></div>
                <div><dt>{sample.amountLabel}</dt><dd data-mono="">{displayAmount(sample.amountMinor)}</dd></div>
                <div><dt>{sample.stageLabel}</dt><dd>{sample.stage}</dd></div>
              </dl>
              <p className={styles.caseNext}>
                <span aria-hidden="true">▸</span>
                <span><strong>{sample.nextActionLabel}</strong> · {sample.nextAction}</span>
              </p>
            </article>
          </div>
        </section>

        {/* Four-step story */}
        <section className={styles.section} aria-labelledby="story-heading">
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>The lifecycle</p>
            <h2 id="story-heading">One file, from first draft to a decision someone signed.</h2>
            <p>Follow case {sample.reference} through four stages. Each one names the person responsible, the artifact they leave behind, and the rule that keeps the next step honest.</p>
          </div>
          <ol className={styles.story}>
            {steps.map((step) => (
              <li key={step.id} className={styles.step}>
                <div className={styles.stepTop}>
                  <span className={styles.stepIndex}>{step.index}</span>
                  <span className={styles.stepActor}>{step.actor}</span>
                </div>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepSummary}>{step.summary}</p>
                <p className={styles.stepArtifact}>{step.artifact}</p>
                <span className={styles.stepTransition}>{step.transition}</span>
                <p className={styles.stepException}><strong>Exception.</strong> {step.exception}</p>
              </li>
            ))}
          </ol>
          <p style={{ marginBlockStart: '1.75rem' }}>
            <Link className={styles.roleLink} href="/workflow">Read the full workflow<ArrowIcon /></Link>
          </p>
        </section>

        {/* Roles */}
        <section className={styles.section} aria-labelledby="roles-heading">
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Perspectives</p>
            <h2 id="roles-heading">The same case looks different from every desk.</h2>
            <p>Each role sees only the queue, context and outcome that belongs to it. Switch desks in the demo to watch one case change hands.</p>
          </div>
          <div className={styles.roleGrid}>
            {roles.map((role) => (
              <article key={role.id} className={styles.roleCard}>
                <h3 className={styles.roleName}>{role.name}</h3>
                <p className={styles.roleTagline}>{role.tagline}</p>
                <dl>
                  <div><dt>Queue</dt><dd>{role.queue}</dd></div>
                  <div><dt>Context</dt><dd>{role.context}</dd></div>
                  <div><dt>Good outcome</dt><dd>{role.outcome}</dd></div>
                </dl>
                <Link className={styles.roleLink} href="/demo">Open this desk<ArrowIcon /></Link>
              </article>
            ))}
          </div>
        </section>

        {/* Controls / proof */}
        <section className={styles.section} aria-labelledby="controls-heading">
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Controls with proof</p>
            <h2 id="controls-heading">Claims you can check against a test.</h2>
            <p>Each control below is enforced at the database boundary and covered by an automated check, not a screenshot.</p>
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
          <p style={{ marginBlockStart: '1.75rem' }}>
            <Link className={styles.roleLink} href="/trust">See how trust is demonstrated<ArrowIcon /></Link>
          </p>
        </section>

        {/* Final CTA */}
        <section className={styles.finalCta} aria-labelledby="cta-heading">
          <div className={styles.finalInner}>
            <p className={styles.kicker} style={{ color: 'color-mix(in srgb, var(--on-accent) 80%, transparent)' }}>Try it yourself</p>
            <h2 id="cta-heading">Walk the sample case from intake to a signed decision.</h2>
            <p>No credentials needed. Pick a desk, follow the work, and see the record it leaves behind.</p>
            <Link className={styles.btnOnAccent} href="/demo">Explore the sample case<ArrowIcon /></Link>
          </div>
        </section>
      </main>
      <PublicFooter brand={site.brand} />
    </div>
  );
}
