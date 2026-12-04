// Isometric claim pipeline: Report → Documents → Coverage → Decide → Pay → Renew, with claim packets
// travelling along the tops and a dashed loop that carries the claim history back into the next policy year.

import type { Locale } from '@/i18n';
import s from './landing-art.module.css';
import { Box, P } from './iso';

type Copy = { en: string; hi: string };

const STEPS: Array<{ n: string; label: Copy; h: number; top: string; side: string; right: string }> = [
  { n: '01', label: { en: 'Report', hi: 'दर्ज' }, h: 30, top: '#e8f1f5', side: '#d3e3ea', right: '#c1d6df' },
  { n: '02', label: { en: 'Documents', hi: 'दस्तावेज़' }, h: 38, top: '#e3f2ef', side: '#cde5e0', right: '#b9d9d2' },
  { n: '03', label: { en: 'Coverage', hi: 'कवरेज' }, h: 46, top: '#e3f2ef', side: '#cde5e0', right: '#b9d9d2' },
  { n: '04', label: { en: 'Decide', hi: 'निर्णय' }, h: 40, top: '#e8eef1', side: '#d2dde2', right: '#c0cfd5' },
  { n: '05', label: { en: 'Pay', hi: 'भुगतान' }, h: 34, top: '#fff1dc', side: '#f3dcb8', right: '#e9cb9b' },
  { n: '06', label: { en: 'Renew', hi: 'रिन्यूअल' }, h: 42, top: '#d6eee9', side: '#b9ddd5', right: '#9ccbc1' },
];

const GAP = 78;
const SIZE = 42;

export function ClaimPipeline({ locale }: { locale: Locale }) {
  const hi = locale === 'hi';
  const centers = STEPS.map((st, i) => P(i * GAP + SIZE / 2, SIZE / 2, st.h));
  const line = centers.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const [fx, fy] = centers[0];
  const [lx, ly] = centers[centers.length - 1];
  const loop = `M${lx},${ly} C${lx + 10},${ly - 190} ${fx + 40},${fy - 170} ${fx},${fy}`;
  // Point at t = 0.5 on the loop, for its label.
  const mx = 0.125 * lx + 0.375 * (lx + 10) + 0.375 * (fx + 40) + 0.125 * fx;
  const my = 0.125 * ly + 0.375 * (ly - 190) + 0.375 * (fy - 170) + 0.125 * fy;
  const floor = [P(-20, -20), P(5 * GAP + SIZE + 20, -20), P(5 * GAP + SIZE + 20, SIZE + 20), P(-20, SIZE + 20)];

  return (
    <svg
      className={s.svg}
      viewBox="-80 -100 560 380"
      role="img"
      aria-label={hi
        ? 'क्लेम की राह: दर्ज, दस्तावेज़, कवरेज, निर्णय, भुगतान और रिन्यूअल। क्लेम का इतिहास अगले पॉलिसी वर्ष में साथ जाता है।'
        : 'Claim pipeline: report, documents, coverage, decision, payment and renewal. The claim history carries into the next policy year.'}
    >
      <path d={`M${floor.map((p) => p.join(',')).join('L')}Z`} className={s.floor} />

      <path d={loop} fill="none" stroke="#c27a12" strokeWidth={1.4} className={s.flowSlow} />
      <g transform={`translate(${mx.toFixed(1)} ${(my - 18).toFixed(1)})`}>
        <rect x={-92} y={-12} width={184} height={24} rx={12} fill="#fff8ec" stroke="#f0d9b5" />
        <text x={0} y={4} textAnchor="middle" fontSize={11} fontWeight={600} fill="#8a4b00">
          {hi ? 'क्लेम इतिहास · रिन्यूअल में साथ' : 'Claim history · carried into renewal'}
        </text>
      </g>

      {STEPS.map((st, i) => (
        <Box key={st.n} x={i * GAP} y={0} w={SIZE} d={SIZE} h={st.h} top={st.top} left={st.side} right={st.right} stroke="#8aa4a7" />
      ))}

      <path d={line} fill="none" stroke="#0e7c66" strokeWidth={1.6} className={s.flow} />

      <g className={s.packet}>
        {[0, 1.1, 2.2].map((b) => (
          <circle key={b} r={3.6} fill="#0e7c66" stroke="#fff" strokeWidth={1}>
            <animateMotion dur="3.3s" begin={`${b}s`} repeatCount="indefinite" path={line} />
          </circle>
        ))}
        <circle r={3.6} fill="#c27a12" stroke="#fff" strokeWidth={1}>
          <animateMotion dur="5s" begin="1.5s" repeatCount="indefinite" path={loop} />
        </circle>
      </g>

      {STEPS.map((st, i) => {
        const [x, y] = centers[i];
        const [tx, ty] = P(i * GAP + SIZE / 2, SIZE + 30, 0);
        return (
          <g key={`l${st.n}`}>
            <circle cx={x} cy={y} r={4} fill="#fff" stroke="#0e7c66" strokeWidth={1.6} />
            <text x={tx} y={ty + 4} textAnchor="middle" fontSize={10} letterSpacing="0.1em" className={`${s.mono} ${s.muted}`}>
              {st.n}
            </text>
            <text x={tx} y={ty + 18} textAnchor="middle" fontSize={12.5} fontWeight={650} className={s.ink}>
              {st.label[locale]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
