// A5 Model registry: every model with its stage (shadow/challenger/champion/retired), model owner, named business
// owner, headline metrics, PSI drift trend and risk tier, and below it every automated decision maker the code uses
// with the exact reference records carry and how many records carry it. Metrics and drift are figures the owner typed
// in, and say so. Stage changes go through the actions beside this page.
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminModels, modelStageTone, riskTierTone, type AdminModelRow } from '@/server/read/admin';
import { decisionMakerRegister, type DecisionMakerRow } from '@/server/read/decision-makers';
import { REF_SOURCE_LABELS, noRecordsText } from '@/server/read/decision-refs';
import { Badge, BarChart, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, Sparkline, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { ModelActions } from './ModelActions';

export const metadata: Metadata = { title: 'Model registry' };
export const dynamic = 'force-dynamic';

export default async function AdminModelsPage() {
  await requirePageRole('admin', 'model_owner');
  const [rows, register] = await read(async (db, at) => Promise.all([adminModels(db), decisionMakerRegister(db, at)]));
  const withRecords = register.makers.filter((m) => (m.headline ?? 0) > 0).length;
  const unregistered = register.makers.filter((m) => m.maker.kind === 'model' && m.registry.length === 0).length;
  const noOwner = register.makers.filter((m) => !m.ownerName).length;

  const champions = rows.filter((r) => r.stage === 'champion').length;
  const shadow = rows.filter((r) => r.stage === 'shadow' || r.stage === 'challenger').length;
  const highRisk = rows.filter((r) => r.riskTier === 'high').length;
  const pct = (n: number) => (rows.length ? Math.round((n / rows.length) * 100) : 0);
  const logging = rows.filter((r) => r.decisionLogging).length;
  const validated = rows.filter((r) => r.validationReport).length;
  const stages = ['champion', 'challenger', 'shadow', 'retired']
    .map((st) => ({ label: st.charAt(0).toUpperCase() + st.slice(1), value: rows.filter((r) => r.stage === st).length }))
    .filter((x) => x.value > 0);
  const tiers = ['low', 'medium', 'high']
    .map((t) => ({ label: t.charAt(0).toUpperCase() + t.slice(1), value: rows.filter((r) => r.riskTier === t).length }))
    .filter((x) => x.value > 0);
  const latestPsi = rows
    .map((r) => {
      const pts = (r.drift ?? []).map((d) => d.psi).filter((n): n is number => typeof n === 'number');
      return pts.length ? { label: `${r.modelKey} ${r.version}`, value: pts[pts.length - 1] } : null;
    })
    .filter((x): x is { label: string; value: number } => x !== null)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  return (
    <div className="pg">
      <PageHeader title="Model registry" subtitle="Every scoring model, its stage, owner, metrics and drift. Every model logs its decisions." />

      <section aria-label="Model summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Registered models" value={rows.length} icon="activity" />
        <StatTile label="In production (champion)" value={champions} tone="good" icon="check-circle" />
        <StatTile label="Shadow / challenger" value={shadow} tone="info" icon="layers" />
        <StatTile label="High risk tier" value={highRisk} tone={highRisk ? 'warning' : 'neutral'} icon="alert-circle" />
        <StatTile label="Decision logging on" value={`${logging} of ${rows.length}`} tone={logging === rows.length ? 'good' : 'warning'} icon="history" />
        <StatTile label="Decision makers in the code" value={register.makers.length} icon="zap" hint={`${withRecords} with records in the last ${register.windowDays} days`} />
        <StatTile label="Without a named owner" value={noOwner} tone={noOwner || unregistered ? 'warning' : 'good'} icon="user-check" hint={unregistered ? `${unregistered} scoring ${unregistered === 1 ? 'model is' : 'models are'} not in the register` : 'Every scoring model is registered'} />
      </section>

      <div className="pg-split ad-split pg-flow">
      <div className="pg-stack">
      <Card>
        <CardHeader title="Models" icon="activity" subtitle="Accuracy and drift are figures the model owner reported. They are not computed here yet." />
        <CardBody>
          <DataTable
            caption="Model registry"
            captionHidden
            rowKey={(r) => r.id}
            rows={rows}
            empty={<EmptyState title="No models registered" icon="activity" compact />}
            columns={[
              {
                key: 'model', header: 'Model', rowHeader: true,
                render: (r) => (
                  <div className="pg-stack pg-stack--tight">
                    <strong>{r.modelKey} <span className="pg-num pg-muted">{r.version}</span></strong>
                    <span className="pg-small pg-muted">{r.purpose}</span>
                  </div>
                ),
              },
              { key: 'stage', header: 'Stage', render: (r) => <StatusChip tone={modelStageTone(r.stage)} size="sm">{r.stage}</StatusChip> },
              { key: 'owner', header: 'Model owner', hideBelow: 'md', render: (r) => r.ownerName ?? <span className="pg-muted">Not assigned</span> },
              { key: 'business', header: 'Business owner', hideBelow: 'md', render: (r) => r.businessOwnerName ?? <span className="pg-muted">Not assigned</span> },
              { key: 'metrics', header: <HeaderNote title="Metrics" />, render: (r) => <Metrics metrics={r.metrics} /> },
              { key: 'drift', header: <HeaderNote title="PSI drift" />, render: (r) => <Drift model={r} /> },
              { key: 'risk', header: 'Risk tier', render: (r) => <StatusChip tone={riskTierTone(r.riskTier)} size="sm">{r.riskTier}</StatusChip> },
              { key: 'registered', header: 'Registered', align: 'end', hideBelow: 'md', render: (r) => <span className="pg-num pg-muted">{formatDate(r.registeredAt)}</span> },
              { key: 'actions', header: 'Actions', render: (r) => <ModelActions id={r.id} stage={r.stage} /> },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Decision makers in the code" icon="zap"
          subtitle={`Each reference is exactly what the code writes on a record. Counts are records carrying it in the last ${register.windowDays} days.`} />
        <CardBody>
          <DataTable
            caption="Automated decision makers, the reference they store and the records that carry it"
            captionHidden
            rowKey={(r) => r.maker.ref}
            rows={register.makers}
            empty={<EmptyState title="No decision makers listed" icon="zap" compact />}
            columns={[
              {
                key: 'maker', header: 'Decision maker', rowHeader: true,
                render: (r) => (
                  <div className="pg-stack pg-stack--tight">
                    <strong>{r.maker.name}</strong>
                    <span className="pg-num pg-small">{r.maker.ref}</span>
                    <span className="pg-small pg-muted">{r.maker.decides}</span>
                  </div>
                ),
              },
              { key: 'records', header: 'Records carrying it', render: (r) => <Carrying row={r} /> },
              { key: 'register', header: 'In the register', hideBelow: 'md', render: (r) => <RegisterCell row={r} /> },
              { key: 'owner', header: 'Business owner', hideBelow: 'sm', render: (r) => <OwnerCell row={r} /> },
            ] satisfies DataTableColumn<DecisionMakerRow>[]}
          />
          {register.unmatched.length ? (
            <div className="pg-stack pg-stack--tight">
              <h3 className="pg-section-title">Stored references no decision maker above writes</h3>
              <ul className="pg-stack pg-stack--tight">
                {register.unmatched.map((u) => (
                  <li key={`${u.source}-${u.ref}`} className="pg-small">
                    <span className="pg-num">{u.ref}</span> on {u.records} {REF_SOURCE_LABELS[u.source].toLowerCase()}
                    {u.registry.length ? <span className="pg-muted"> (register: {u.registry.map((x) => `${x.modelKey} ${x.version}`).join(', ')})</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardBody>
      </Card>
      </div>

      <aside className="ad-side" aria-label="Model summaries">
        <Card>
          <CardBody>
            <Donut
              title="Models by stage"
              description="Where each registered model sits in its lifecycle."
              segments={stages}
              centerLabel="Models"
              labels={{ part: 'Stage', value: 'Models', share: 'Share' }}
            />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            {latestPsi.length ? (
              <BarChart
                title="Latest PSI drift"
                description="Most recent drift reading per model. Higher means more drift."
                data={latestPsi}
                format="number"
                categoryLabel="Model"
                valueLabel="PSI"
              />
            ) : <EmptyState title="No drift readings" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Governance coverage" icon="shield-check" />
          <CardBody className="ad-meters">
            <Meter value={pct(logging)} label="Models logging decisions" tone={logging === rows.length ? 'good' : 'warning'} bands={[{ upTo: 100, label: `${logging} of ${rows.length}` }]} />
            <Meter value={pct(validated)} label="Models with a validation report" tone={validated === rows.length ? 'good' : 'warning'} bands={[{ upTo: 100, label: `${validated} of ${rows.length}` }]} />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <Donut
              title="Models by risk tier"
              segments={tiers}
              centerLabel="Models"
              labels={{ part: 'Tier', value: 'Models', share: 'Share' }}
            />
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}

function Metrics({ metrics }: { metrics: Record<string, number> }) {
  const entries = Object.entries(metrics ?? {});
  if (!entries.length) return <span className="pg-muted">—</span>;
  return (
    <span className="pg-actions">
      {entries.map(([k, v]) => <Badge key={k} tone="outline">{k} {v}</Badge>)}
    </span>
  );
}

function Drift({ model }: { model: AdminModelRow }) {
  const points = (model.drift ?? []).map((d) => d.psi).filter((n): n is number => typeof n === 'number');
  if (points.length < 2) return <span className="pg-muted">not enough data</span>;
  const last = points[points.length - 1];
  return (
    <span className="pg-cluster" style={{ gap: '0.5rem' }}>
      <Sparkline data={points} label={`PSI drift for ${model.modelKey} ${model.version}`} width={80} height={26} />
      <span className="pg-num pg-small">PSI {last}</span>
    </span>
  );
}

/** A column heading with a note that the figures below were typed in by the model owner. */
function HeaderNote({ title }: { title: string }) {
  return (
    <span className="pg-stack pg-stack--tight">
      <span>{title}</span>
      <span className="pg-small pg-muted">Reported by the owner</span>
    </span>
  );
}

function Carrying({ row }: { row: DecisionMakerRow }) {
  if (!row.counts.length) return <span className="pg-muted pg-small">{noRecordsText(row.maker)}</span>;
  return (
    <div className="pg-stack pg-stack--tight">
      <strong className="pg-num">{row.headline}</strong>
      <span className="pg-small pg-muted">
        {row.counts.map((c) => `${REF_SOURCE_LABELS[c.source]} ${c.records}`).join(' · ')}
      </span>
      {row.variants.length ? (
        <span className="pg-small pg-muted">Also stored as {row.variants.map((v) => v.ref).join(', ')}</span>
      ) : null}
    </div>
  );
}

function RegisterCell({ row }: { row: DecisionMakerRow }) {
  if (row.registry.length) {
    return (
      <span className="pg-stack pg-stack--tight">
        {row.registry.map((r) => (
          <span key={r.id} className="pg-small">{r.modelKey} <span className="pg-num">{r.version}</span> <StatusChip tone={modelStageTone(r.stage)} size="sm">{r.stage}</StatusChip></span>
        ))}
      </span>
    );
  }
  if (row.maker.kind === 'model' || row.maker.kind === 'assistant') return <StatusChip tone="warning" size="sm">Not in the register</StatusChip>;
  return <span className="pg-small pg-muted">Rule, not a model</span>;
}

function OwnerCell({ row }: { row: DecisionMakerRow }) {
  if (!row.ownerName) return <span className="pg-muted pg-small">Not assigned</span>;
  return (
    <span className="pg-stack pg-stack--tight">
      <span>{row.ownerName}</span>
      <span className="pg-small pg-muted">{row.ownerVia === 'register' ? 'From the register' : 'From the live configuration'}</span>
    </span>
  );
}
