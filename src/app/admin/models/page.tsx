// A5 Model registry: every model with its stage (shadow/challenger/champion/retired), owner, headline metrics,
// PSI drift trend and risk tier. Read-only this pass.
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminModels, modelStageTone, riskTierTone, type AdminModelRow } from '@/server/read/admin';
import { Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, Sparkline, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { ModelActions } from './ModelActions';

export const metadata: Metadata = { title: 'Model registry' };
export const dynamic = 'force-dynamic';

export default async function AdminModelsPage() {
  await requirePageRole('admin', 'model_owner');
  const rows = await read((db) => adminModels(db));

  const champions = rows.filter((r) => r.stage === 'champion').length;
  const shadow = rows.filter((r) => r.stage === 'shadow' || r.stage === 'challenger').length;
  const highRisk = rows.filter((r) => r.riskTier === 'high').length;

  return (
    <div className="pg">
      <PageHeader title="Model registry" subtitle="Every scoring model, its stage, owner, metrics and drift. Every model logs its decisions." />

      <section aria-label="Model summary" className="pg-grid pg-grid--wide">
        <StatTile label="Registered models" value={rows.length} icon="activity" />
        <StatTile label="In production (champion)" value={champions} tone="good" icon="check-circle" />
        <StatTile label="Shadow / challenger" value={shadow} tone="info" icon="layers" />
        <StatTile label="High risk tier" value={highRisk} tone={highRisk ? 'warning' : 'neutral'} icon="alert-circle" />
      </section>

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
      <p className="pg-sample">Sample data · the models, metrics and drift figures are invented for the demo.</p>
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
