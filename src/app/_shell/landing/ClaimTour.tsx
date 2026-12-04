'use client';

// Claim tour: one health reimbursement (CLM-104210) followed from report to renewal. The wave shows every
// stop; the chips, arrows and Pause control drive the same state. The tour advances on its own until the
// visitor pauses it, hovers it or picks a stop. Reduced motion starts it paused.

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '@/i18n';
import { Icon, type IconName } from '@/ui';
import s from './landing-art.module.css';
import { signInHref, type Copy } from './screens';

const CLAIM = 'CLM-104210';

type Stop = {
  short: Copy;
  module: Copy;
  title: Copy;
  body: Copy;
  control: Copy;
  owner: Copy;
  status: Copy;
  ref: string;
  icon: IconName;
  cta: Copy;
  href: string;
};

const STOPS: Stop[] = [
  {
    short: { en: 'Report', hi: 'दर्ज' }, module: { en: 'Customer portal', hi: 'ग्राहक पोर्टल' }, icon: 'file-text',
    title: { en: 'Claim reported', hi: 'क्लेम दर्ज' },
    body: { en: 'Aarav Sharma files a day-care reimbursement for ₹54,000. He uploads the hospital bill, discharge summary and prescription.', hi: 'आरव शर्मा ₹54,000 का डे-केयर प्रतिपूर्ति क्लेम दर्ज करते हैं और अस्पताल का बिल, डिस्चार्ज सारांश और पर्चा अपलोड करते हैं।' },
    control: { en: 'Cover and waiting periods checked at filing', hi: 'दर्ज करते समय कवर और प्रतीक्षा अवधि की जाँच' },
    owner: { en: 'Aarav Sharma · Policyholder', hi: 'आरव शर्मा · पॉलिसीधारक' },
    status: { en: 'Registered', hi: 'दर्ज' }, ref: 'DOC × 3',
    cta: { en: `Open ${CLAIM} in the portal`, hi: `पोर्टल में ${CLAIM} खोलें` }, href: signInHref('c', 'cust-clean', `/c/claims/${CLAIM}`),
  },
  {
    short: { en: 'Documents', hi: 'दस्तावेज़' }, module: { en: 'Operations', hi: 'ऑपरेशंस' }, icon: 'clipboard',
    title: { en: 'Documents verified', hi: 'दस्तावेज़ सत्यापित' },
    body: { en: 'Sanjay Gupta checks each document against the health checklist. Nothing is missing, so no query goes to the customer.', hi: 'संजय गुप्ता हर दस्तावेज़ को हेल्थ चेकलिस्ट से मिलाते हैं। कुछ भी कम नहीं है, इसलिए ग्राहक को कोई प्रश्न नहीं भेजा जाता।' },
    control: { en: 'Missing items go out as one query with a 15-day clock', hi: 'कमी एक ही प्रश्न में, 15 दिन की समय-सीमा के साथ' },
    owner: { en: 'Sanjay Gupta · Claims processor', hi: 'संजय गुप्ता · क्लेम प्रोसेसर' },
    status: { en: 'Under validation', hi: 'सत्यापन में' }, ref: 'CHECKLIST',
    cta: { en: `Open ${CLAIM} in the portal`, hi: `पोर्टल में ${CLAIM} खोलें` }, href: signInHref('ops', 'ops-processor', `/ops/claims/${CLAIM}`),
  },
  {
    short: { en: 'Coverage', hi: 'कवरेज' }, module: { en: 'Coverage engine', hi: 'कवरेज इंजन' }, icon: 'scale',
    title: { en: 'Coverage applied', hi: 'कवरेज लागू' },
    body: { en: 'The engine applies the sum insured and the non-payable items. It deducts ₹3,000 and gives every line a reason code.', hi: 'इंजन बीमा राशि और गैर-देय मदें लागू करता है। ₹3,000 कटते हैं और हर पंक्ति के साथ कारण कोड दर्ज होता है।' },
    control: { en: 'Every deduction explained line by line', hi: 'हर कटौती पंक्ति-दर-पंक्ति समझाई गई' },
    owner: { en: 'Sanjay Gupta · Claims processor', hi: 'संजय गुप्ता · क्लेम प्रोसेसर' },
    status: { en: 'Under assessment', hi: 'आकलन में' }, ref: '−₹3,000',
    cta: { en: `Open ${CLAIM} in the portal`, hi: `पोर्टल में ${CLAIM} खोलें` }, href: signInHref('ops', 'ops-processor', `/ops/claims/${CLAIM}`),
  },
  {
    short: { en: 'Decide', hi: 'निर्णय' }, module: { en: 'Approvals', hi: 'मंज़ूरियाँ' }, icon: 'check-circle',
    title: { en: 'Approved for ₹51,000', hi: '₹51,000 स्वीकृत' },
    body: { en: 'The amount is above the processor’s ₹50,000 limit, so the claim goes to the claims manager to sign off.', hi: 'राशि प्रोसेसर की ₹50,000 की सीमा से ऊपर है, इसलिए क्लेम मंज़ूरी के लिए क्लेम मैनेजर के पास जाता है।' },
    control: { en: 'Authority limits and maker-checker', hi: 'अधिकार सीमा और मेकर-चेकर' },
    owner: { en: 'Arjun Reddy · Claims manager', hi: 'अर्जुन रेड्डी · क्लेम मैनेजर' },
    status: { en: 'Approved', hi: 'स्वीकृत' }, ref: 'LIMIT ₹50,000',
    cta: { en: `Open ${CLAIM} in the portal`, hi: `पोर्टल में ${CLAIM} खोलें` }, href: signInHref('ops', 'ops-manager', `/ops/claims/${CLAIM}`),
  },
  {
    short: { en: 'Pay', hi: 'भुगतान' }, module: { en: 'Payments', hi: 'भुगतान' }, icon: 'bank',
    title: { en: 'Paid to Axis Bank ••2468', hi: 'एक्सिस बैंक ••2468 में भुगतान' },
    body: { en: 'Pooja Agarwal releases the payout to the verified account. The bank reference is stored on the claim.', hi: 'पूजा अग्रवाल सत्यापित खाते में भुगतान जारी करती हैं। बैंक रेफ़रेंस क्लेम पर दर्ज होता है।' },
    control: { en: 'Account verified by penny-drop before release', hi: 'जारी करने से पहले पेनी-ड्रॉप से खाता सत्यापित' },
    owner: { en: 'Pooja Agarwal · Finance officer', hi: 'पूजा अग्रवाल · फ़ाइनेंस ऑफिसर' },
    status: { en: 'Paid', hi: 'भुगतान हुआ' }, ref: '₹51,000',
    cta: { en: 'Open payment operations', hi: 'भुगतान ऑपरेशंस खोलें' }, href: signInHref('ops', 'ops-finance', '/ops/payments'),
  },
  {
    short: { en: 'Letter', hi: 'पत्र' }, module: { en: 'Customer portal', hi: 'ग्राहक पोर्टल' }, icon: 'mail',
    title: { en: 'Decision letter sent', hi: 'निर्णय पत्र भेजा गया' },
    body: { en: 'The letter shows the approved amount, the ₹3,000 deduction, who decided and how to appeal. A copy goes by SMS and email.', hi: 'पत्र में स्वीकृत राशि, ₹3,000 की कटौती, निर्णय किसने लिया और अपील कैसे करें, सब लिखा होता है। एक प्रति SMS और ईमेल से जाती है।' },
    control: { en: 'Every letter names the decider and the appeal route', hi: 'हर पत्र में निर्णयकर्ता और अपील का रास्ता' },
    owner: { en: 'Claims team', hi: 'क्लेम टीम' },
    status: { en: 'Paid', hi: 'भुगतान हुआ' }, ref: 'SMS · EMAIL',
    cta: { en: `Open ${CLAIM} in the portal`, hi: `पोर्टल में ${CLAIM} खोलें` }, href: signInHref('c', 'cust-clean', `/c/claims/${CLAIM}`),
  },
  {
    short: { en: 'Renew', hi: 'रिन्यूअल' }, module: { en: 'Renewals', hi: 'रिन्यूअल' }, icon: 'refresh',
    title: { en: 'Renewal explained', hi: 'रिन्यूअल समझाया गया' },
    body: { en: 'At renewal the claim feeds the risk score. Aarav sees what changed in his premium, and why, before he pays by UPI.', hi: 'रिन्यूअल पर यह क्लेम जोखिम स्कोर में जुड़ता है। UPI से भुगतान से पहले आरव देखते हैं कि प्रीमियम में क्या बदला और क्यों।' },
    control: { en: 'Premium change shown before payment', hi: 'भुगतान से पहले प्रीमियम का बदलाव दिखाया जाता है' },
    owner: { en: 'Aarav Sharma · Policyholder', hi: 'आरव शर्मा · पॉलिसीधारक' },
    status: { en: 'Renewal due', hi: 'रिन्यूअल बाकी' }, ref: 'UPI',
    cta: { en: 'Open the renewal', hi: 'रिन्यूअल खोलें' }, href: signInHref('c', 'cust-clean', '/c/renew'),
  },
];

/* Wave geometry (viewBox units). Stops alternate high and low; labels sit on the open side. */
const W = 1400;
const H = 230;
const YS = [150, 70, 112, 168, 74, 128, 92];
const PAD = 70;
const r2 = (n: number) => Math.round(n * 100) / 100;
const POINTS: Array<[number, number]> = YS.map((y, i) => [r2(PAD + (i * (W - 2 * PAD)) / (YS.length - 1)), y]);

/** Catmull-Rom through the stops, as one cubic segment per gap. */
function segment(i: number): string {
  const p0 = POINTS[Math.max(0, i - 1)];
  const p1 = POINTS[i];
  const p2 = POINTS[i + 1];
  const p3 = POINTS[Math.min(POINTS.length - 1, i + 2)];
  const t = 6;
  const c1: [number, number] = [r2(p1[0] + (p2[0] - p0[0]) / t), r2(p1[1] + (p2[1] - p0[1]) / t)];
  const c2: [number, number] = [r2(p2[0] - (p3[0] - p1[0]) / t), r2(p2[1] - (p3[1] - p1[1]) / t)];
  return `C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
}
const FULL = `M${POINTS[0][0]},${POINTS[0][1]}${POINTS.slice(1).map((_, i) => segment(i)).join('')}`;
const upTo = (n: number) => `M${POINTS[0][0]},${POINTS[0][1]}${Array.from({ length: n }, (_, i) => segment(i)).join('')}`;
const lastSeg = (n: number) => `M${POINTS[n - 1][0]},${POINTS[n - 1][1]}${segment(n - 1)}`;
const labelAbove = (y: number) => y < 115;

export function ClaimTour({ locale }: { locale: Locale }) {
  const hi = locale === 'hi';
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount; the server cannot know
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing || held) return;
    const id = setInterval(() => setActive((a) => (a + 1) % STOPS.length), 5500);
    return () => clearInterval(id);
  }, [playing, held, active]);

  const go = useCallback((i: number) => setActive((i + STOPS.length) % STOPS.length), []);
  const pick = (i: number) => { go(i); setPlaying(false); };
  const stop = STOPS[active];
  const n = STOPS.length;

  return (
    <div
      className={s.tour}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false); }}
    >
      <svg className={s.wave} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
        <path d={FULL} className={s.waveBase} />
        {active > 1 ? <path d={upTo(active - 1)} className={s.waveDone} /> : null}
        {active > 0 ? <path key={active} d={lastSeg(active)} pathLength={1} className={`${s.waveDone} ${s.waveDraw}`} /> : null}
        {POINTS.map(([x, y], i) => {
          const above = labelAbove(y);
          const state = i === active ? s.stopOn : i < active ? s.stopDone : s.stopNext;
          return (
            <g key={i} className={`${s.stop} ${state}`} onClick={() => pick(i)}>
              {i === active ? <circle cx={x} cy={y} r={24} className={s.stopHalo} /> : null}
              <circle cx={x} cy={y} r={12} className={s.stopRing} />
              <circle cx={x} cy={y} r={5} className={s.stopDot} />
              <text x={x} y={above ? y - 30 : y + 42} textAnchor="middle" className={s.stopLabel}>{STOPS[i].short[locale]}</text>
            </g>
          );
        })}
      </svg>

      <div className={s.tourChips} role="group" aria-label={hi ? 'क्लेम के पड़ाव' : 'Claim stops'}>
        {STOPS.map((st, i) => (
          <button key={st.short.en} type="button" className={s.tourChip} aria-pressed={i === active} onClick={() => pick(i)}>
            <span className={s.mono}>{String(i + 1).padStart(2, '0')}</span> {st.short[locale]}
          </button>
        ))}
      </div>

      <div className={s.tourBody} aria-live={playing && !held ? 'off' : 'polite'}>
        <div className={s.tourCopy}>
          <p className={s.tourTags}>
            <span className={s.tourModule}><Icon name={stop.icon} size={14} /> {stop.module[locale]}</span>
            <span className={`${s.mono} ${s.tourId}`}>{CLAIM}</span>
          </p>
          <h3 className={s.tourTitle}>{stop.title[locale]}</h3>
          <p className={s.tourText}>{stop.body[locale]}</p>
          <div className={s.tourFacts}>
            <div className={s.tourFact}>
              <Icon name="shield-check" size={16} />
              <div><strong>{hi ? 'नियंत्रण' : 'Control'}</strong><span>{stop.control[locale]}</span></div>
            </div>
            <div className={s.tourFact}>
              <Icon name="user" size={16} />
              <div><strong>{hi ? 'ज़िम्मेदार' : 'Owner'}</strong><span>{stop.owner[locale]}</span></div>
            </div>
          </div>
        </div>
        <div className={s.tourSide}>
          <div className={s.tourCard}>
            <div className={s.tourCardHead}>
              <span className={`${s.mono} ${s.tourCardId}`}>{CLAIM}</span>
              <span className={s.tourStatus}><i aria-hidden="true" />{stop.status[locale]}</span>
            </div>
            <p className={s.tourCardTitle}>{stop.title[locale]}</p>
            <p className={s.tourCardRefs}>
              <span className={s.mono}>{CLAIM}</span>
              <span className={s.mono}>{stop.ref}</span>
            </p>
            <div className={s.tourBar}><span style={{ width: `${((active + 1) / n) * 100}%` }} /></div>
            <p className={s.tourCardFoot}>
              {hi ? `पड़ाव ${active + 1} / ${n} · एक ही क्लेम रिकॉर्ड` : `Stop ${active + 1} of ${n} · one claim record`}
            </p>
          </div>
          <Link href={stop.href} className={`ui-btn ${s.tourCta}`}>
            {stop.cta[locale]} <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      </div>

      <div className={s.tourControls}>
        <button type="button" className={s.tourBtn} onClick={() => go(active - 1)} aria-label={hi ? 'पिछला पड़ाव' : 'Previous stop'}>
          <Icon name="chevron-left" size={16} />
        </button>
        <button type="button" className={`${s.tourBtn} ${s.tourPlay}`} onClick={() => setPlaying((p) => !p)}>
          <Icon name={playing ? 'pause' : 'play'} size={14} />
          {playing ? (hi ? 'टूर रोकें' : 'Pause tour') : (hi ? 'टूर चलाएँ' : 'Play tour')}
        </button>
        <button type="button" className={s.tourBtn} onClick={() => go(active + 1)} aria-label={hi ? 'अगला पड़ाव' : 'Next stop'}>
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </div>
  );
}
