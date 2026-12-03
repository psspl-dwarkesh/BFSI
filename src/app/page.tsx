import Link from 'next/link';
import styles from './page.module.css';

export default function Home() {
  return (
    <>
      <header className={styles.header}>
        <Link href="/" className={styles.wordmark}>Casefile</Link>
        <Link href="/sign-in">Sign in</Link>
      </header>
      <main className={styles.main}>
        <section className={styles.hero} aria-labelledby="intro">
          <div className={styles.copy}>
            <h1 id="intro">Every decision has a record.</h1>
            <p>Prepare a lending case and pass it to credit review. Each handoff records who moved the case and when.</p>
            <a className={styles.action} href="#sample">Inspect the sample case</a>
          </div>
          <article id="sample" tabIndex={-1} className={styles.file} aria-labelledby="sample-heading">
            <div className={styles.fileHeader}><span>LC-1042</span><span>Sample data</span></div>
            <h2 id="sample-heading">Tamarind Office Supply</h2>
            <dl>
              <div><dt>Product</dt><dd>Working capital</dd></div>
              <div><dt>Request</dt><dd>₹18,00,000</dd></div>
              <div><dt>Stage</dt><dd>Ready for review</dd></div>
            </dl>
            <p><strong>Next action</strong> · Credit analyst claims the case.</p>
          </article>
        </section>
      </main>
    </>
  );
}
