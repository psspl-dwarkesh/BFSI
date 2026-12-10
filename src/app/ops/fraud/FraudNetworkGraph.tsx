'use client';

// Fraud network graph: a deterministic radial layout, no simulation. Entities sit on a circle; each claim sits at
// the average position of the entities it shares, nudged by a stable per-claim offset so overlapping claims stay
// apart. Read-only SVG. Entities are squares, claims are circles coloured by fraud band.
import Link from 'next/link';
import type { FraudEdge, FraudNode } from '@/server/read/fraud-network';
import './fraud-network.css';

const W = 820;
const H = 540;
const CX = W / 2;
const CY = H / 2;

type Pt = { x: number; y: number };

export function FraudNetworkGraph({ nodes, edges }: { nodes: FraudNode[]; edges: FraudEdge[] }) {
  const entities = nodes.filter((n) => n.kind !== 'claim');
  const claims = nodes.filter((n) => n.kind === 'claim');
  const pos = new Map<string, Pt>();

  // Entities evenly on an inner circle, in a stable order.
  const er = Math.min(W, H) * 0.3;
  const ents = [...entities].sort((a, b) => a.id.localeCompare(b.id));
  ents.forEach((e, i) => {
    const a = (i / Math.max(1, ents.length)) * Math.PI * 2 - Math.PI / 2;
    pos.set(e.id, { x: CX + Math.cos(a) * er, y: CY + Math.sin(a) * er });
  });

  // Each claim at the average of the entities it links to, pushed outward, with a stable offset per claim.
  const claimEntities = new Map<string, string[]>();
  for (const e of edges) {
    const arr = claimEntities.get(e.from) ?? [];
    if (!arr.includes(e.to)) arr.push(e.to);
    claimEntities.set(e.from, arr);
  }
  const sortedClaims = [...claims].sort((a, b) => a.id.localeCompare(b.id));
  sortedClaims.forEach((c, i) => {
    const ids = claimEntities.get(c.id) ?? [];
    const pts = ids.map((id) => pos.get(id)).filter((p): p is Pt => !!p);
    const avg = pts.length ? { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length } : { x: CX, y: CY };
    // Direction from centre, with a per-claim angle offset so shared-entity claims fan out.
    const dx = avg.x - CX;
    const dy = avg.y - CY;
    const base = Math.atan2(dy, dx);
    const spread = ((i % 5) - 2) * 0.22;
    const dist = (pts.length > 1 ? er * 0.45 : er * 0.95) + (i % 3) * 22;
    const a = base + spread;
    pos.set(c.id, { x: CX + Math.cos(a) * dist, y: CY + Math.sin(a) * dist });
  });

  const bandClass = (n: Extract<FraudNode, { kind: 'claim' }>) => `fn__claim fn__claim--${n.band ?? (n.flagged ? 'low' : 'none')}`;

  return (
    <div className="fn">
      <svg className="fn__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Fraud network with ${claims.length} claims and ${entities.length} shared entities`}>
        <g>
          {edges.map((e, i) => {
            const a = pos.get(e.from);
            const b = pos.get(e.to);
            if (!a || !b) return null;
            return <line key={i} className="fn__edge" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
          })}
        </g>
        <g>
          {entities.map((n) => {
            const p = pos.get(n.id);
            if (!p) return null;
            const label = n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label;
            return (
              <g key={n.id}>
                <rect className="fn__entity-shape" x={p.x - 9} y={p.y - 9} width={18} height={18} rx={3} transform={`rotate(45 ${p.x} ${p.y})`} />
                <text className="fn__label--muted" x={p.x} y={p.y + 24} textAnchor="middle"><title>{n.label}</title>{label}</text>
              </g>
            );
          })}
        </g>
        <g>
          {claims.map((n) => {
            if (n.kind !== 'claim') return null;
            const p = pos.get(n.id);
            if (!p) return null;
            return (
              <g key={n.id}>
                <circle className={bandClass(n)} cx={p.x} cy={p.y} r={11}>
                  <title>{`${n.label} · ${n.holder}${n.score != null ? ` · score ${n.score}` : ''}`}</title>
                </circle>
                <text className="fn__label" x={p.x} y={p.y - 16} textAnchor="middle">{n.label}</text>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="fn-legend" aria-hidden="true">
        <span className="fn-legend__item"><span className="fn-legend__dot fn-legend__dot--high" />High band</span>
        <span className="fn-legend__item"><span className="fn-legend__dot fn-legend__dot--medium" />Medium band</span>
        <span className="fn-legend__item"><span className="fn-legend__dot fn-legend__dot--low" />Low or linked</span>
        <span className="fn-legend__item"><span className="fn-legend__dot fn-legend__dot--entity" />Shared entity</span>
      </div>
      <p className="pg-small pg-muted">Claims open in the claim file. Each square is a policyholder, hospital, garage or bank account shared by two or more claims.</p>
      <ul className="pg-cluster" role="list" aria-label="Claims in the network">
        {claims.map((n) => n.kind === 'claim' ? <li key={n.id}><Link href={`/ops/claims/${n.id}`} className="pg-num pg-small">{n.id}</Link></li> : null)}
      </ul>
    </div>
  );
}
