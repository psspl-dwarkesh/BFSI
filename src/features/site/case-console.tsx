import { Icon } from './icons';
import styles from './marketing.module.css';

/* A live simulated product window for the hero — the actual case-review surface,
   composed to a complete, decided state with small signs of life. aria-hidden decorative. */

const feed = [
  { who: 'A. Rao', act: 'verified November inventory statement', tag: 'v6' },
  { who: 'A. Rao', act: 'submitted recommendation · approve', tag: 'v7' },
  { who: 'M. Shah', act: 'claimed the decision', tag: 'v8' },
  { who: 'M. Shah', act: 'recorded a simulated approval', tag: 'v9' },
];

export function CaseConsole() {
  return (
    <div className={styles.console} aria-hidden="true">
      <div className={styles.consoleBar}>
        <span className={styles.tl} data-c="r" /><span className={styles.tl} data-c="y" /><span className={styles.tl} data-c="g" />
        <span className={styles.consoleUrl}>casefile.app / sample / LC-1042</span>
        <span className={styles.liveBadge}><span className={styles.livePulse} />Live</span>
      </div>

      <div className={styles.consoleBody}>
        <div className={styles.consoleHead}>
          <div>
            <span className={styles.consoleRef}>LC-1042</span>
            <strong className={styles.consoleName}>Tamarind Office Supply</strong>
          </div>
          <span className={styles.consoleAmount}>₹18,00,000</span>
        </div>

        {/* lifecycle stepper */}
        <ol className={styles.stepper}>
          {['Intake', 'Evidence', 'Review', 'Decision'].map((s, i) => (
            <li key={s} className={i < 3 ? styles.stepDone : styles.stepActive}>
              <span className={styles.stepDot}>{i < 3 ? <Icon name="check" size={11} strokeWidth={2.4} /> : null}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>

        {/* evidence checklist */}
        <div className={styles.consolePanel}>
          <span className={styles.panelLabel}>Evidence</span>
          <ul className={styles.checklist}>
            <li><span className={styles.checkDone}><Icon name="check" size={12} strokeWidth={2.6} /></span>Business registration <em>v2 · verified</em></li>
            <li><span className={styles.checkDone}><Icon name="check" size={12} strokeWidth={2.6} /></span>November inventory statement <em>v6 · verified</em></li>
          </ul>
        </div>

        {/* recommendation + decision stamp */}
        <div className={styles.decisionRow}>
          <div className={styles.recoChip}>
            <span className={styles.panelLabel}>Recommendation</span>
            <strong>Approve · 2 verified documents</strong>
          </div>
          <div className={styles.stamp}>
            <Icon name="stamp" size={16} />
            <span>Approved<em>simulated · independent</em></span>
          </div>
        </div>

        {/* audit feed */}
        <div className={styles.feed}>
          <span className={styles.panelLabel}>Audit trail</span>
          {feed.map((f) => (
            <div key={f.tag} className={styles.feedItem}>
              <span className={styles.feedDot} />
              <span className={styles.feedText}><strong>{f.who}</strong> {f.act}</span>
              <span className={styles.feedTag}>{f.tag}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
