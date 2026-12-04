import type { CSSProperties } from 'react';
import type { Locale } from '@/i18n';
import { Icon, type IconName } from '@/ui';
import styles from './welcome-decision-trail.module.css';

/*
 * Workflow-section art: one claim record, and every desk that touches it adds a signed entry to a
 * hash-chained trail. Entries arrive in the order of the PublicClaimFlow steps beside it, then the
 * outcome is written back to the record and the chain is shown as verified. Colours come from theme
 * tokens, so the art follows light and dark themes. The static frame (reduced motion) is the full trail.
 */

type Copy = { en: string; hi: string };

const ENTRIES: Array<{ icon: IconName; title: Copy; actor: Copy; time: string; hash: string }> = [
  { icon: 'file-text', title: { en: 'Claim reported', hi: 'क्लेम दर्ज' }, actor: { en: 'Policyholder', hi: 'पॉलिसीधारक' }, time: '10:02', hash: '#a91f' },
  { icon: 'clipboard', title: { en: 'Documents checked', hi: 'दस्तावेज़ जाँचे' }, actor: { en: 'Claims processor', hi: 'क्लेम प्रोसेसर' }, time: '11:40', hash: '#3c7e' },
  { icon: 'scale', title: { en: 'Coverage reviewed', hi: 'कवर की समीक्षा' }, actor: { en: 'Medical officer', hi: 'मेडिकल ऑफिसर' }, time: '14:15', hash: '#e05b' },
  { icon: 'check-circle', title: { en: 'Outcome recorded', hi: 'निर्णय दर्ज' }, actor: { en: 'Claims manager', hi: 'क्लेम मैनेजर' }, time: '16:30', hash: '#7d22' },
];

const ENTRY_X = 222;
const ENTRY_W = 258;
const ENTRY_H = 54;
const entryY = (i: number) => 34 + i * 68;
/* each route fans out from the record's right edge to one entry */
const route = (i: number) => {
  const y = entryY(i) + ENTRY_H / 2;
  return `M188 170C206 170 204 ${y} ${ENTRY_X} ${y}`;
};

export function WelcomeDecisionTrail({ locale }: { locale: Locale }) {
  const hi = locale === 'hi';
  return (
    <figure className={styles.figure}>
      <svg
        className={styles.scene}
        viewBox="0 0 500 340"
        width="500"
        height="340"
        role="img"
        fill="none"
        aria-label={hi
          ? 'नमूना क्लेम रिकॉर्ड: हर डेस्क एक हस्ताक्षरित प्रविष्टि जोड़ती है, निर्णय रिकॉर्ड में लिखा जाता है और हैश चेन सत्यापित होती है।'
          : 'Sample claim record: each desk adds a signed entry, the outcome is written back to the record, and the hash chain is verified.'}
      >
        {/* the claim record */}
        <g>
          <rect x="20" y="34" width="168" height="272" rx="14" className={styles.record} />
          <text x="36" y="60" className={styles.kicker}>{hi ? 'नमूना क्लेम' : 'SAMPLE CLAIM'}</text>
          <text x="36" y="82" className={styles.recordTitle}>HC-24017</text>
          <path d="M36 96h136" className={styles.rule} />
          {[120, 96, 110].map((w, i) => <rect key={w} x="36" y={110 + i * 14} width={w} height="6" rx="3" className={styles.skeleton} />)}
          {[36, 80, 124].map((x) => (
            <g key={x}>
              <path d={`M${x} 162h24l10 10v32h-34z`} className={styles.attachment} />
              <path d={`M${x + 24} 162v10h10`} className={styles.fold} />
              <path d={`M${x + 7} 182h20m-20 7h14`} className={styles.attachmentLine} />
            </g>
          ))}
          <g className={styles.outcome}>
            <rect x="36" y="222" width="136" height="66" rx="10" className={styles.outcomeBox} />
            <Icon name="check-circle" x={48} y={234} width={18} height={18} className={styles.accentIcon} strokeWidth={2} />
            <text x="72" y="248" className={styles.outcomeTitle}>{hi ? 'स्वीकृत' : 'Approved'}</text>
            <text x="48" y="273" className={styles.outcomeDetail}>{hi ? '₹48,200 देय' : '₹48,200 payable'}</text>
          </g>
        </g>

        {/* routes from the record to each entry, and the chain between entries */}
        {ENTRIES.map((entry, i) => (
          <g key={entry.hash}>
            <path d={route(i)} className={styles.route} />
            <path d={route(i)} pathLength={1} className={`${styles.trace} ${styles[`send${i + 1}`]}`} />
            <circle r="4" className={`${styles.dot} ${styles[`send${i + 1}`]}`} style={{ offsetPath: `path("${route(i)}")` } as CSSProperties} />
          </g>
        ))}
        {[1, 2, 3].map((i) => (
          <g key={i} className={styles[`step${i + 1}`]}>
            <path d={`M250 ${entryY(i) - 14}v14`} className={styles.chain} />
            <circle cx="250" cy={entryY(i) - 7} r="3" className={styles.chainDot} />
          </g>
        ))}

        {/* the trail */}
        {ENTRIES.map((entry, i) => {
          const y = entryY(i);
          return (
            <g key={entry.hash} className={styles[`step${i + 1}`]}>
              <rect x={ENTRY_X} y={y} width={ENTRY_W} height={ENTRY_H} rx="12" className={styles.entry} />
              <rect x={ENTRY_X + 12} y={y + 11} width="32" height="32" rx="8" className={styles.tile} />
              <Icon name={entry.icon} x={ENTRY_X + 19} y={y + 18} width={18} height={18} className={styles.accentIcon} strokeWidth={1.9} />
              <text x={ENTRY_X + 54} y={y + 24} className={styles.entryTitle}>{entry.title[locale]}</text>
              <text x={ENTRY_X + 54} y={y + 42} className={styles.entryMeta}>{entry.actor[locale]} · {entry.time}</text>
              <text x={ENTRY_X + ENTRY_W - 12} y={y + 24} textAnchor="end" className={styles.hash}>{entry.hash}</text>
            </g>
          );
        })}

        <g className={styles.sealed}>
          <rect x="272" y="308" width="158" height="26" rx="13" className={styles.sealBox} />
          <Icon name="lock" x={284} y={314} width={14} height={14} className={styles.accentIcon} strokeWidth={2.1} />
          <text x="304" y="325.5" className={styles.sealText}>{hi ? 'हैश चेन सत्यापित' : 'Hash chain verified'}</text>
        </g>
      </svg>
    </figure>
  );
}
