/* Casefile mark: a case page with a folded corner and an emerald approval check —
   "every decision has a record". Recurs in logo, favicon, hero and login. */

export function Mark({ size = 28, tone = 'ink' }: { size?: number; tone?: 'ink' | 'emerald' | 'inverse' }) {
  const tile = tone === 'emerald' ? 'var(--emerald-600)' : tone === 'inverse' ? '#ffffff' : 'var(--slate-900)';
  const page = tone === 'inverse' ? 'var(--slate-900)' : '#ffffff';
  const check = tone === 'inverse' ? 'var(--emerald-600)' : 'var(--emerald-glow)';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" role="img" aria-label="Casefile" style={{ flex: 'none' }}>
      <rect x="0.5" y="0.5" width="31" height="31" rx="7" fill={tile} />
      {/* case page with a folded top-right corner */}
      <path d="M9 7h9l5 5v13a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" stroke={page} strokeWidth="1.6" strokeLinejoin="round" opacity="0.9" />
      <path d="M18 7v4a1 1 0 0 0 1 1h4" stroke={page} strokeWidth="1.6" strokeLinejoin="round" opacity="0.9" />
      <path d="M11.5 15.5h5M11.5 18.5h8" stroke={page} strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      {/* approval check stamp */}
      <path d="m12 21.4 2.3 2.3 5-5.3" stroke={check} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ tone = 'ink', sub }: { tone?: 'ink' | 'emerald' | 'inverse'; sub?: string }) {
  const markTone = tone === 'inverse' ? 'inverse' : 'ink';
  const color = tone === 'inverse' ? '#ffffff' : 'var(--fg-default)';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem', color }}>
      <Mark size={28} tone={markTone} />
      <span style={{ display: 'grid', lineHeight: 1.05 }}>
        <span style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: '1.2rem', letterSpacing: '-0.01em' }}>Casefile</span>
        {sub && <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.6rem', letterSpacing: '0.1em', textTransform: 'uppercase', color: tone === 'inverse' ? 'var(--fg-inverse-muted)' : 'var(--fg-subtle)' }}>{sub}</span>}
      </span>
    </span>
  );
}
