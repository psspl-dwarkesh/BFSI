import Link from 'next/link';
import type { Metadata } from 'next';
import { PublicHeader } from '@/features/site/public-header';
import { PublicFooter } from '@/features/site/public-footer';
import { ArrowIcon } from '@/features/site/icons';
import { BRAND, roles, sampleCase } from '@/features/site/content';
import styles from '@/features/site/marketing.module.css';

export const metadata: Metadata = {
  title: 'Roles | Casefile',
  description: 'How intake, analyst, approver and auditor each see the same lending case differently.',
};

export default function RolesPage() {
  return (
    <div className={styles.page}>
      <PublicHeader brand={BRAND} />
      <main>
        <section className={styles.pageHero} aria-labelledby="roles-title">
          <div className={styles.gridlines} aria-hidden="true" />
          <div className={styles.pageHeroInner}>
            <p className={styles.kicker}>Perspectives</p>
            <h1 id="roles-title">Four desks, one case, no overlap.</h1>
            <p>Access follows the job. Each role is shown the queue it owns, the context it needs and the outcome it is accountable for — and nothing from another desk. Watch case {sampleCase.reference} change hands in the demo.</p>
          </div>
        </section>

        <section className={styles.section} aria-label="Roles">
          <div className={styles.roleGrid}>
            {roles.map((role) => (
              <article key={role.id} className={styles.roleCard}>
                <h2 className={styles.roleName}>{role.name}</h2>
                <p className={styles.roleTagline}>{role.tagline}</p>
                <dl>
                  <div><dt>Queue</dt><dd>{role.queue}</dd></div>
                  <div><dt>Context they see</dt><dd>{role.context}</dd></div>
                  <div><dt>Good outcome</dt><dd>{role.outcome}</dd></div>
                </dl>
                <Link className={styles.roleLink} href="/demo">Open this desk in the demo<ArrowIcon /></Link>
              </article>
            ))}
          </div>

          <div className={styles.note}>
            <h2>Administration is separate from case work</h2>
            <p>An administrator can manage a workspace and its membership but holds no operational case role by default. Reading or acting on a case always requires an explicit operational role — intake, analyst, approver or auditor — checked at the database before any row is reached.</p>
          </div>

          <p style={{ marginBlockStart: '2rem' }}>
            <Link className={styles.btnPrimary} href="/demo">Choose a desk<ArrowIcon /></Link>
          </p>
        </section>
      </main>
      <PublicFooter brand={BRAND} />
    </div>
  );
}
