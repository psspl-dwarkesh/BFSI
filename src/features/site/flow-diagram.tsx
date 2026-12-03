import styles from './flow-diagram.module.css';

/* The lending case as a flow: one application moving desk to desk, each handoff
   recorded, with a dashed return path when evidence is sent back. Hand-authored
   inline SVG, single accent, reduced-motion safe. role="img" + title/desc. */

const STAGES = [
  { n: '01', label: 'Application', role: 'Intake officer', icon: 'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z M14 3v5h5' },
  { n: '02', label: 'Evidence', role: 'Documents verified', icon: 'M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5M3 17l9 5 9-5' },
  { n: '03', label: 'Analysis', role: 'Credit analyst', icon: 'M12 4v16M7 20h10M6 7h12M6 7l-3 6a3 3 0 0 0 6 0L6 7Zm12 0l-3 6a3 3 0 0 0 6 0l-3-6Z' },
  { n: '04', label: 'Decision', role: 'Approver', icon: 'M4 21h16M8 17h8l-1-4a4 4 0 1 0-6 0l-1 4Z' },
  { n: '05', label: 'Record', role: 'Auditor', icon: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z' },
];

const cx = (i: number) => 112 + i * 224;
const CY = 150;
const HALF = 88;

export function FlowDiagram({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return (
    <svg
      className={[styles.figure, onDark ? styles.onDark : '', className].filter(Boolean).join(' ')}
      viewBox="0 0 1120 392" role="img" aria-labelledby="flowTitle flowDesc"
    >
      <title id="flowTitle">How a lending case moves through Casefile</title>
      <desc id="flowDesc">An application passes from the intake officer to evidence review, credit analysis, an independent approver and the auditor. Each handoff is recorded, and evidence can be returned to an earlier desk.</desc>

      <defs>
        <marker id="flowArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M1 1 L9 5 L1 9" fill="none" stroke="var(--flow-accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>

      {/* connectors */}
      {STAGES.slice(0, -1).map((_, i) => {
        const x1 = cx(i) + HALF;
        const x2 = cx(i + 1) - HALF;
        return (
          <g key={`edge-${i}`}>
            <line className={styles.edge} x1={x1} y1={CY} x2={x2} y2={CY} strokeWidth="1.5" markerEnd="url(#flowArrow)" />
            <line className={styles.edgeFlow} x1={x1} y1={CY} x2={x2 - 6} y2={CY} strokeWidth="1.5" strokeLinecap="round" />
            <circle className={styles.packet} cx={x1 + 2} cy={CY} r="3.5" style={{ animationDelay: `${i * 0.6}s` }} />
          </g>
        );
      })}

      {/* return loop: analysis (i=2) back to application (i=0) */}
      <path className={styles.return} d="M560 214 C560 300 540 336 470 336 L202 336 C140 336 112 302 112 214"
        fill="none" strokeWidth="1.5" markerEnd="url(#flowArrow)" />
      <rect className={styles.returnPill} x="243" y="323" width="186" height="26" rx="13" strokeWidth="1" />
      <text className={styles.returnLabel} x="336" y="339" textAnchor="middle" fontSize="11">Returned for evidence</text>

      {/* stage cards */}
      {STAGES.map((s, i) => {
        const x = cx(i);
        return (
          <g key={s.label}>
            <text className={styles.num} x={x} y="70" textAnchor="middle" fontSize="11">{s.n}</text>
            <rect className={styles.card} x={x - HALF} y="86" width={HALF * 2} height="128" rx="16" strokeWidth="1.5" />
            <circle className={styles.iconRing} cx={x} cy="120" r="24" strokeWidth="1.5" />
            <svg x={x - 15} y="105" width="30" height="30" viewBox="0 0 24 24" fill="none"
              strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path className={styles.icon} d={s.icon} />
            </svg>
            <text className={styles.label} x={x} y="167" textAnchor="middle" fontSize="15">{s.label}</text>
            <text className={styles.role} x={x} y="188" textAnchor="middle" fontSize="11.5">{s.role}</text>
          </g>
        );
      })}
    </svg>
  );
}
