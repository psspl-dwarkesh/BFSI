import Link from 'next/link';
import styles from './page.module.css';
import { readPublicSite } from '@/features/site/read';
import { displayAmount } from '@/features/cases/presentation';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const site = await readPublicSite();
  const sample = site.sample;
  return (
    <>
      <header className={styles.header}>
        <Link href="/" className={styles.wordmark}>{site.brand}</Link>
        <nav className={styles.siteNav}><Link href="/demo">Open portal</Link><Link href="/sign-in">{site.signInLabel}</Link></nav>
      </header>
      <main className={styles.main}>
        <section className={styles.hero} aria-labelledby="intro">
          <div className={styles.copy}>
            <h1 id="intro">{site.headline}</h1>
            <p>{site.description}</p>
            <Link className={styles.action} href="/demo">{site.actionLabel}</Link>
          </div>
          <article id="sample" tabIndex={-1} className={styles.file} aria-labelledby="sample-heading">
            <div className={styles.fileHeader}><span>{sample.reference}</span><span>{sample.notice}</span></div>
            <h2 id="sample-heading">{sample.name}</h2>
            <dl>
              <div><dt>{sample.productLabel}</dt><dd>{sample.product}</dd></div>
              <div><dt>{sample.amountLabel}</dt><dd>{displayAmount(sample.amountMinor)}</dd></div>
              <div><dt>{sample.stageLabel}</dt><dd>{sample.stage}</dd></div>
            </dl>
            <p><strong>{sample.nextActionLabel}</strong> · {sample.nextAction}</p>
          </article>
        </section>
      </main>
    </>
  );
}
