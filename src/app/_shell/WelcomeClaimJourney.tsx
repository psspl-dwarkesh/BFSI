import type { CSSProperties } from 'react';
import type { Locale } from '@/i18n';
import { Icon, type IconName } from '@/ui';
import styles from './welcome-claim-journey.module.css';

/*
 * Welcome hero: the "trust core". A shield floats over a lit podium, wrapped in tilted orbit rings.
 * The policyholder and hospital send a sample claim in, the core reviews and decides, and the payout
 * travels to the bank and back round the ring to the policyholder. One CSS cycle (--cycle) drives the
 * story and the stage list under the art. Every element settles to the "approved" frame when motion
 * is reduced or the Animate switch is off. The SVG has no backdrop: it sits on the hero gradient.
 */

type Copy = { en: string; hi: string };
const t = (copy: Copy, locale: Locale) => copy[locale];

const STAGES: Array<{ icon: IconName; label: Copy }> = [
  { icon: 'file-text', label: { en: 'Report', hi: 'दर्ज' } },
  { icon: 'shield-check', label: { en: 'Review', hi: 'समीक्षा' } },
  { icon: 'check-circle', label: { en: 'Decide', hi: 'निर्णय' } },
  { icon: 'rupee', label: { en: 'Pay', hi: 'भुगतान' } },
];

const STATUS: Array<{ title: Copy; detail: Copy; done?: boolean }> = [
  { title: { en: 'Claim filed', hi: 'क्लेम दर्ज' }, detail: { en: '3 documents received', hi: '3 दस्तावेज़ मिले' } },
  { title: { en: 'Coverage checked', hi: 'कवरेज जाँचा गया' }, detail: { en: 'Policy rules applied', hi: 'पॉलिसी नियम लागू' } },
  { title: { en: 'Approved ₹48,200', hi: 'स्वीकृत ₹48,200' }, detail: { en: 'Reason recorded', hi: 'कारण दर्ज' }, done: true },
  { title: { en: 'Paid via UPI', hi: 'UPI से भुगतान' }, detail: { en: 'Policyholder notified', hi: 'पॉलिसीधारक को सूचना' }, done: true },
];

const TRUST: Array<{ icon: IconName; label: Copy; x: number; width: number }> = [
  { icon: 'scale', label: { en: 'Coverage rules', hi: 'कवरेज नियम' }, x: 131, width: 150 },
  { icon: 'user-check', label: { en: 'Maker-checker', hi: 'मेकर-चेकर' }, x: 293, width: 146 },
  { icon: 'link', label: { en: 'Audit sealed', hi: 'ऑडिट सील' }, x: 451, width: 138 },
];

/* Geometry. The rings share one centre; each is drawn twice, clipped to its back and front half,
   so the podium and shield sit between the two halves. */
const CX = 360;
const CY = 338;
const ellipse = (rx: number, ry: number) =>
  `M${CX + rx} ${CY}A${rx} ${ry} 0 1 1 ${CX - rx} ${CY}A${rx} ${ry} 0 1 1 ${CX + rx} ${CY}Z`;
const RING_INNER = ellipse(150, 60);
const RING_MID = ellipse(220, 88);
const RING_OUTER = ellipse(292, 117);

const PATH = {
  policyIn: 'M133 386C205 384 284 344 340 306',
  hospitalIn: 'M113 292C190 252 276 258 336 294',
  garage: 'M607 292C530 252 444 258 384 294',
  bankOut: 'M380 306C436 344 515 384 587 386',
  /* the payout returns along the front of the outer ring */
  payout: 'M613 396.5A292 117 0 0 1 107 396.5',
};

type NodeSpec = { id: string; x: number; y: number; icon: IconName; tone: string; label: Copy; bob: string; ping?: string[] };

const NODES: NodeSpec[] = [
  { id: 'policy', x: 107, y: 396, icon: 'user', tone: '#7ee0c7', label: { en: 'Policyholder', hi: 'पॉलिसीधारक' }, bob: '0s', ping: [styles.pingPolicy, styles.pingPolicyPaid] },
  { id: 'hospital', x: 86, y: 298, icon: 'hospital', tone: '#8ec5ff', label: { en: 'Hospital', hi: 'अस्पताल' }, bob: '-2.4s', ping: [styles.pingHospital] },
  { id: 'garage', x: 634, y: 298, icon: 'car', tone: '#f3c27a', label: { en: 'Garage', hi: 'गैराज' }, bob: '-4.1s' },
  { id: 'bank', x: 613, y: 396, icon: 'bank', tone: '#b4adff', label: { en: 'Bank · UPI', hi: 'बैंक · UPI' }, bob: '-1.3s', ping: [styles.pingBank] },
];

const offset = (path: string): CSSProperties => ({ offsetPath: `path("${path}")` });

function Rings({ clip }: { clip: string }) {
  return (
    <g clipPath={`url(#${clip})`} fill="none" strokeLinecap="round">
      <path d={RING_OUTER} pathLength={100} stroke="#7fa9cc" strokeOpacity=".4" strokeWidth="1.3" strokeDasharray=".12 .88" className={`${styles.flow} ${styles.flowSlow}`} />
      <path d={RING_MID} stroke="#5f7fbf" strokeOpacity=".3" />
      <path d={RING_INNER} pathLength={100} stroke="#8de3cf" strokeOpacity=".5" strokeWidth="1.2" strokeDasharray=".15 1.05" className={`${styles.flow} ${styles.flowReverse}`} />
      <g filter="url(#hto-glow)">
        <path d={RING_MID} pathLength={100} stroke="url(#hto-arc)" strokeWidth="3" strokeDasharray="16 84" className={styles.flow} />
        <path d={RING_MID} pathLength={100} stroke="#a59bff" strokeWidth="2" strokeDasharray="6 94" strokeDashoffset="50" className={`${styles.flow} ${styles.flowReverse} ${styles.flowMedium}`} />
        <path d={RING_INNER} pathLength={100} stroke="#9ff5dd" strokeWidth="2.5" strokeDasharray="9 91" className={`${styles.flow} ${styles.flowFast}`} />
        <path d={RING_OUTER} pathLength={100} stroke="#67d8f0" strokeOpacity=".75" strokeWidth="1.6" strokeDasharray="5 95" strokeDashoffset="30" className={`${styles.flow} ${styles.flowMedium}`} />
      </g>
      {/* Rule engines orbit the podium on the inner ring. */}
      {[0, 1, 2].map((i) => (
        <g key={i} className={styles.satellite} style={{ ...offset(RING_INNER), ['--sat' as string]: i }}>
          <circle r="7" fill="#9ff5dd" fillOpacity=".18" />
          <circle r="3.4" fill="#d8fff4" />
        </g>
      ))}
    </g>
  );
}

function Podium() {
  return (
    <g strokeLinejoin="round">
      {/* light pool under the podium */}
      <ellipse cx={CX} cy={CY + 6} rx="190" ry="76" fill="url(#hto-pool)" />
      {/* base tier */}
      <path d="M228 330v18a132 53 0 0 0 264 0v-18a132 53 0 0 1-264 0Z" fill="url(#hto-side)" stroke="#3f6a8f" />
      <ellipse cx={CX} cy="330" rx="132" ry="53" fill="url(#hto-top)" stroke="#5f93b8" strokeWidth="1.2" />
      <ellipse cx={CX} cy="330" rx="116" ry="46" stroke="#8de3cf" strokeOpacity=".28" strokeDasharray="2 6" fill="none" />
      {/* middle tier */}
      <path d="M260 314v16a100 40 0 0 0 200 0v-16a100 40 0 0 1-200 0Z" fill="url(#hto-side)" stroke="#3f6a8f" />
      <ellipse cx={CX} cy="314" rx="100" ry="40" fill="url(#hto-top)" stroke="#6ea3c6" strokeWidth="1.2" />
      <ellipse cx={CX} cy="314" rx="100" ry="40" pathLength={100} fill="none" stroke="#a6f7e2" strokeWidth="2" strokeDasharray="22 78" strokeLinecap="round" className={styles.rim} />
      {/* top tier and its lit pad */}
      <path d="M292 300v14a68 27 0 0 0 136 0v-14a68 27 0 0 1-136 0Z" fill="url(#hto-side)" stroke="#4a7aa0" />
      <ellipse cx={CX} cy="300" rx="68" ry="27" fill="#18405f" stroke="#86c1dc" strokeWidth="1.2" />
      <ellipse cx={CX} cy="300" rx="54" ry="21" fill="url(#hto-pad)" className={styles.pad} />
    </g>
  );
}

function Shield() {
  const outline = 'M360 104c24 16 48 23 62 25v53c0 40-24 66-62 82-38-16-62-42-62-82v-53c14-2 38-9 62-25Z';
  return (
    <g>
      <ellipse cx={CX} cy="182" rx="128" ry="112" fill="url(#hto-halo)" className={styles.halo} />
      <path d="M298 300 330 196h60l32 104a62 24 0 0 1-124 0Z" fill="url(#hto-beam)" className={styles.beam} />
      <g className={styles.float}>
        {/* extrusion, face, inset */}
        <path d={outline} transform="translate(7 6)" fill="#1d3f6e" stroke="#3a679a" strokeWidth="1.2" />
        <path d={outline} fill="url(#hto-shield)" stroke="#dcfff6" strokeWidth="2" strokeLinejoin="round" />
        <path d="M360 121c19 12 37 18 48 20v41c0 32-18 54-48 68-30-14-48-36-48-68v-41c11-2 29-8 48-20Z" fill="url(#hto-inset)" stroke="#9fd7ea" strokeOpacity=".7" strokeWidth="1.2" />
        <g clipPath="url(#hto-shield-clip)">
          <path d="M290 98h70l-62 170h-8Z" fill="#fff" fillOpacity=".1" />
          <rect x="296" y="96" width="128" height="14" fill="url(#hto-scan)" className={styles.scan} />
        </g>
        <path d={outline} fill="none" stroke="#a6f7e2" strokeWidth="6" filter="url(#hto-blur)" className={styles.shieldGlow} />
        {/* processing ring, then the decision mark */}
        <g className={styles.processing}>
          <circle cx={CX} cy="184" r="22" fill="none" stroke="#9fd7ea" strokeOpacity=".25" strokeWidth="4" />
          <circle cx={CX} cy="184" r="22" fill="none" stroke="#c9fff1" strokeWidth="4" strokeLinecap="round" strokeDasharray="34 104" className={styles.spinner} />
        </g>
        <path d="M337 185l16 16 32-35" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" className={styles.check} />
        <circle cx={CX} cy="184" r="70" fill="none" stroke="#a6f7e2" strokeWidth="2" className={styles.burst} />
      </g>
    </g>
  );
}

function Node({ x, y, icon, tone, label, bob, ping = [] }: Omit<NodeSpec, 'id' | 'label'> & { label: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={styles.nodeBob} style={{ animationDelay: bob }}>
        {ping.map((cls) => (
          <circle key={cls} r="30" fill="none" stroke={tone} strokeWidth="2" className={`${styles.ping} ${cls}`} />
        ))}
        <circle r="35" fill="none" stroke={tone} strokeOpacity=".22" />
        <circle r="27" fill="url(#hto-node)" stroke={tone} strokeWidth="2" />
        <Icon name={icon} x={-12} y={-12} width={24} height={24} color="#eaf6ff" strokeWidth={1.7} />
        <text y="52" className={styles.nodeLabel}>{label}</text>
      </g>
    </g>
  );
}

function Packet({ path, className }: { path: string; className: string }) {
  return (
    <g className={`${styles.packet} ${className}`} style={offset(path)}>
      <circle r="13" fill="#9ff5dd" fillOpacity=".2" />
      <rect x="-7" y="-9" width="14" height="18" rx="2.5" fill="#eafff8" stroke="#7fe3cb" strokeWidth="1.4" />
      <path d="M-3.5-4h7m-7 4h7m-7 4h4" stroke="#1b5f63" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
}

function Payout({ path, className }: { path: string; className: string }) {
  return (
    <g className={`${styles.packet} ${className}`} style={offset(path)}>
      <circle r="15" fill="#b4adff" fillOpacity=".22" />
      <circle r="10" fill="#cfcaff" stroke="#efeaff" strokeWidth="1.4" />
      <Icon name="rupee" x={-6.5} y={-6.5} width={13} height={13} color="#2b2470" strokeWidth={2.4} />
    </g>
  );
}

function Chip({ x, y, width, icon, text, className }: { x: number; y: number; width: number; icon: IconName; text: string; className: string }) {
  return (
    <g className={className} transform={`translate(${x} ${y})`}>
      <rect width={width} height="34" rx="17" fill="url(#hto-card)" stroke="#8de3cf" strokeOpacity=".45" />
      <circle cx="18" cy="17" r="10" fill="#8de3cf" fillOpacity=".16" />
      <Icon name={icon} x={11} y={10} width={14} height={14} color="#9ff5dd" strokeWidth={2.2} />
      <text x="35" y="21.5" className={styles.chipText}>{text}</text>
    </g>
  );
}

function TrustScene({ locale, label }: { locale: Locale; label: string }) {
  return (
    <svg className={styles.scene} viewBox="0 0 720 520" width="720" height="520" role="img" aria-label={label} fill="none">
      <defs>
        <linearGradient id="hto-arc" x1="140" y1="0" x2="580" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#67e8f9" /><stop offset="1" stopColor="#8b8cff" />
        </linearGradient>
        <linearGradient id="hto-shield" x1="304" y1="104" x2="420" y2="262" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b4f7e8" /><stop offset=".45" stopColor="#4fb0d0" /><stop offset="1" stopColor="#3459b8" />
        </linearGradient>
        <linearGradient id="hto-inset" x1="330" y1="121" x2="392" y2="250" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2a6f95" /><stop offset="1" stopColor="#15315e" />
        </linearGradient>
        <linearGradient id="hto-top" x1="0" y1="270" x2="0" y2="390" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2b5f86" /><stop offset="1" stopColor="#163a5b" />
        </linearGradient>
        <linearGradient id="hto-side" x1="228" y1="0" x2="492" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0d2440" /><stop offset=".38" stopColor="#1d4a70" /><stop offset="1" stopColor="#0c2139" />
        </linearGradient>
        <linearGradient id="hto-beam" x1="0" y1="300" x2="0" y2="196" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9ff5dd" stopOpacity=".42" /><stop offset="1" stopColor="#9ff5dd" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hto-scan" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#d8fff4" stopOpacity="0" /><stop offset=".5" stopColor="#d8fff4" stopOpacity=".85" /><stop offset="1" stopColor="#d8fff4" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hto-card" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#17385b" stopOpacity=".95" /><stop offset="1" stopColor="#0d243d" stopOpacity=".95" />
        </linearGradient>
        <linearGradient id="hto-progress" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#8de3cf" /><stop offset="1" stopColor="#67d8f0" />
        </linearGradient>
        <radialGradient id="hto-node" cx=".35" cy=".3" r=".9">
          <stop stopColor="#24507a" /><stop offset="1" stopColor="#0c2139" />
        </radialGradient>
        <radialGradient id="hto-pad">
          <stop stopColor="#c9fff1" stopOpacity=".9" /><stop offset=".55" stopColor="#7fe3cb" stopOpacity=".35" /><stop offset="1" stopColor="#7fe3cb" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hto-pool">
          <stop stopColor="#3aa7b0" stopOpacity=".32" /><stop offset="1" stopColor="#3aa7b0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hto-halo">
          <stop stopColor="#5fd3c7" stopOpacity=".32" /><stop offset=".6" stopColor="#4e7fd8" stopOpacity=".1" /><stop offset="1" stopColor="#4e7fd8" stopOpacity="0" />
        </radialGradient>
        <filter id="hto-glow" x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="hto-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <clipPath id="hto-back"><rect width="720" height={CY} /></clipPath>
        <clipPath id="hto-front"><rect y={CY} width="720" height={520 - CY} /></clipPath>
        <clipPath id="hto-shield-clip">
          <path d="M360 104c24 16 48 23 62 25v53c0 40-24 66-62 82-38-16-62-42-62-82v-53c14-2 38-9 62-25Z" />
        </clipPath>
      </defs>

      {/* a few stars, no backdrop */}
      <g stroke="#9fd7ea" strokeLinecap="round" strokeWidth="1.6">
        <path d="M262 64v12m-6-6h12" className={styles.twinkle} />
        <path d="M476 52v10m-5-5h10" className={styles.twinkle} style={{ animationDelay: '-1.6s' }} />
        <path d="M676 214v10m-5-5h10" className={styles.twinkle} style={{ animationDelay: '-3.1s' }} />
        <path d="M30 214v8m-4-4h8" className={styles.twinkle} style={{ animationDelay: '-2.2s' }} />
      </g>

      <Rings clip="hto-back" />
      <Podium />
      <Shield />
      <Rings clip="hto-front" />
      <ellipse cx={CX} cy={CY} rx="140" ry="56" stroke="#a6f7e2" strokeWidth="2" className={styles.ripple} />

      {/* routes into and out of the core */}
      <g strokeLinecap="round">
        {[PATH.policyIn, PATH.hospitalIn, PATH.garage, PATH.bankOut].map((d) => (
          <path key={d} d={d} stroke="#8fb9d6" strokeOpacity=".45" strokeDasharray="2 6" />
        ))}
        <path d={PATH.policyIn} pathLength={1} stroke="#9ff5dd" strokeWidth="3" className={`${styles.trace} ${styles.atPolicyIn}`} />
        <path d={PATH.hospitalIn} pathLength={1} stroke="#9ff5dd" strokeWidth="3" className={`${styles.trace} ${styles.atHospitalIn}`} />
        <path d={PATH.bankOut} pathLength={1} stroke="#c9c3ff" strokeWidth="3" className={`${styles.trace} ${styles.atBankOut}`} />
        <path d={PATH.payout} pathLength={1} stroke="#c9c3ff" strokeWidth="3" className={`${styles.trace} ${styles.atPayout}`} />
      </g>

      {NODES.map(({ id, label, ...node }) => <Node key={id} {...node} label={t(label, locale)} />)}

      <Packet path={PATH.policyIn} className={styles.atPolicyIn} />
      <Packet path={PATH.hospitalIn} className={styles.atHospitalIn} />
      <Payout path={PATH.bankOut} className={styles.atBankOut} />
      <Payout path={PATH.payout} className={styles.atPayout} />

      {/* sample claim card */}
      <g className={styles.card}>
        <rect x="16" y="36" width="222" height="96" rx="14" fill="url(#hto-card)" stroke="#4f7aa0" strokeOpacity=".8" />
        <path d="M30 37h194" stroke="#fff" strokeOpacity=".08" />
        <text x="34" y="62" className={styles.kicker}>{locale === 'hi' ? 'नमूना क्लेम' : 'SAMPLE CLAIM'}</text>
        <text x="220" y="62" textAnchor="end" className={styles.mono}>HC-24017</text>
        <text x="34" y="88" className={styles.cardTitle}>{locale === 'hi' ? 'स्वास्थ्य प्रतिपूर्ति' : 'Health reimbursement'}</text>
        <rect x="34" y="104" width="186" height="6" rx="3" fill="#24476a" />
        <rect x="34" y="104" width="186" height="6" rx="3" fill="url(#hto-progress)" className={styles.progress} />
        {[80.5, 127, 173.5].map((x) => <rect key={x} x={x} y="103" width="3" height="8" fill="#13304f" />)}
      </g>

      {/* live status card */}
      <g className={`${styles.card} ${styles.minor}`}>
        <rect x="482" y="90" width="222" height="88" rx="14" fill="url(#hto-card)" stroke="#4f7aa0" strokeOpacity=".8" />
        <path d="M496 91h194" stroke="#fff" strokeOpacity=".08" />
        <text x="500" y="116" className={styles.kicker}>{locale === 'hi' ? 'स्थिति' : 'STATUS'}</text>
        <circle cx="684" cy="112" r="4" fill="#9ff5dd" className={styles.live} />
        {STATUS.map((status, i) => (
          <g key={status.title.en} className={`${styles.status} ${styles[`status${i + 1}`]}`}>
            <text x="500" y="143" className={status.done ? `${styles.statusTitle} ${styles.statusDone}` : styles.statusTitle}>{t(status.title, locale)}</text>
            <text x="500" y="163" className={styles.statusDetail}>{t(status.detail, locale)}</text>
          </g>
        ))}
      </g>

      {/* controls that light up as the claim passes them */}
      <g className={styles.minor}>
        {TRUST.map((control, i) => (
          <Chip key={control.icon} x={control.x} y={474} width={control.width} icon={control.icon} text={t(control.label, locale)} className={styles[`trust${i + 1}`]} />
        ))}
      </g>
    </svg>
  );
}

export function WelcomeClaimJourney({ locale }: { locale: Locale }) {
  return (
    <figure className={styles.figure}>
      <TrustScene
        locale={locale}
        label={locale === 'hi'
          ? 'नमूना क्लेम: पॉलिसीधारक और अस्पताल दस्तावेज़ भेजते हैं, बीमा कोर कवरेज जाँचकर ₹48,200 स्वीकृत करता है, और भुगतान बैंक से पॉलिसीधारक तक पहुँचता है।'
          : 'Sample claim: the policyholder and hospital send documents, the insurer checks coverage and approves ₹48,200, and the payout travels through the bank to the policyholder.'}
      />
      <figcaption className={styles.caption}>
        <ol className={styles.stages} aria-label={locale === 'hi' ? 'नमूना क्लेम के चरण' : 'Sample claim stages'}>
          {STAGES.map((stage, i) => (
            <li className={styles.stage} key={stage.icon} style={{ ['--stage' as string]: i }}>
              <span className={styles.stageIcon}><Icon name={stage.icon} size={16} /></span>
              <span>{t(stage.label, locale)}</span>
            </li>
          ))}
        </ol>
        <label className={styles.motionControl}>
          <input type="checkbox" role="switch" defaultChecked />
          <span>{locale === 'hi' ? 'एनीमेशन' : 'Animate'}</span>
        </label>
      </figcaption>
    </figure>
  );
}
