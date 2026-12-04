// A5 Model registry: every model with its stage (shadow/challenger/champion/retired), owner, headline metrics,
// PSI drift trend and risk tier. Read-only this pass.
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminModels, modelStageTone, riskTierTone, type AdminModelRow } from '@/server/read/admin';
import { Badge, BarChart, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, Sparkline, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { ModelActions } from './ModelActions';

export const metadata: Metadata = { title: 'Model registry' };
export const dynamic = 'force-dynamic';

export default async function AdminModelsPage() {
  await requirePageRole('admin', 'model_owner');
  const rows = await read((db) => adminModels(db));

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
      </section>

      <div className="pg-split ad-split pg-flow">
      <Card>
        <CardHeader title="Models" icon="activity" />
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
              { key: 'owner', header: 'Owner', hideBelow: 'md', render: (r) => r.ownerName ?? <span className="pg-muted">—</span> },
              { key: 'metrics', header: 'Metrics', render: (r) => <Metrics metrics={r.metrics} /> },
              { key: 'drift', header: 'PSI drift', render: (r) => <Drift model={r} /> },
              { key: 'risk', header: 'Risk tier', render: (r) => <StatusChip tone={riskTierTone(r.riskTier)} size="sm">{r.riskTier}</StatusChip> },
              { key: 'registered', header: 'Registered', align: 'end', hideBelow: 'md', render: (r) => <span className="pg-num pg-muted">{formatDate(r.registeredAt)}</span> },
              { key: 'actions', header: 'Actions', render: (r) => <ModelActions id={r.id} stage={r.stage} /> },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
        </CardBody>
      </Card>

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
