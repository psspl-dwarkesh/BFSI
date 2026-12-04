import Link from 'next/link';
import { readPublicSite } from '@/features/site/read';
import { PublicHeader } from '@/features/site/public-header';
import { PublicFooter } from '@/features/site/public-footer';
import { CaseConsole } from '@/features/site/case-console';
import { FlowDiagram } from '@/features/site/flow-diagram';
import { Icon, ArrowIcon, CheckIcon } from '@/features/site/icons';
import { steps, roles, controls } from '@/features/site/content';
import styles from '@/features/site/marketing.module.css';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const site = await readPublicSite();
  return (
    <div className={styles.page}>
      <PublicHeader />
      <main>
        {/* Hero */}
        <section className={styles.hero} aria-labelledby="intro">
          <div className={styles.heroInner}>
            <div>
              <p className={`${styles.kicker} ${styles.heroEyebrow}`}>Lending operations · Synthetic demo</p>
              <h1 id="intro" className={styles.heroTitle}>Lending decisions with a clear <span className="serif-accent">record</span>.</h1>
              <p className={styles.heroLede}>{site.description}</p>
              <div className={styles.heroActions}>
                <Link className={styles.btnPrimary} href="/demo">Explore the sample case<ArrowIcon /></Link>
                <Link className={styles.btnGhost} href="/sign-in">{site.signInLabel}</Link>
              </div>
              <dl className={styles.heroMeta}>
                <div><dt>{roles.length}</dt><dd>Roles</dd></div>
                <div><dt>7</dt><dd>Case stages</dd></div>
                <div><dt>100%</dt><dd>Audited actions</dd></div>
              </dl>
            </div>
            <CaseConsole />
          </div>
        </section>

        {/* Flow diagram */}
        <section className={styles.section} aria-labelledby="flow-heading">
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>The flow</p>
            <h2 id="flow-heading">How a case moves between desks</h2>
            <p>Each handoff is recorded. If a document is missing, the case goes back to an earlier desk, and that return is recorded too.</p>
          </div>
          <div className={styles.flowFrame}>
            <FlowDiagram />
          </div>
        </section>

        {/* Four-step story */}
        <section className={styles.section} aria-labelledby="story-heading">
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>The lifecycle</p>
            <h2 id="story-heading">From first draft to a recorded decision</h2>
            <p>Follow case {site.sample.reference} through four stages. Each stage names who is responsible, what they produce, and the rule that has to hold.</p>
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
            <h2 id="roles-heading">What each desk sees</h2>
            <p>Each role sees only the queue, context, and outcome that belongs to it. Switch desks in the demo to follow one case as it changes hands.</p>
          </div>
          <div className={styles.roleGrid}>
            {roles.map((role) => (
              <article key={role.id} className={styles.roleCard}>
                <h3 className={styles.roleName}><Icon name={role.icon} size={22} className={styles.roleIcon} />{role.name}</h3>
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
            <h2 id="controls-heading">Controls you can verify</h2>
            <p>Each control below is enforced in the database and covered by an automated test.</p>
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
            <p className={styles.kicker}>Try it yourself</p>
            <h2 id="cta-heading">Try the sample case</h2>
            <p>No sign-in needed. Pick a desk and follow a case from intake to decision.</p>
            <Link className={styles.btnOnAccent} href="/demo">Explore the sample case<ArrowIcon /></Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
