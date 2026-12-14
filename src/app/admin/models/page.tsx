// A5 Model registry: every model with its stage (shadow/challenger/champion/retired), model owner, named business
// owner, headline metrics, PSI drift trend, risk tier and latest endorsement. Metrics and drift are figures the owner
// reported, and say so. A model owner changes the stage; the compliance auditor (read only otherwise) or another model
// owner endorses a promotion. Governance gaps show as one warning, only when there is one.
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminModels, modelStageTone, riskTierTone, type AdminModelRow } from '@/server/read/admin';
import { decisionMakerRegister } from '@/server/read/decision-makers';
import { Alert, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, Sparkline, StatusChip, type DataTableColumn } from '@/ui';
import { sentence } from '../labels';
import { ModelActions } from './ModelActions';

export const metadata: Metadata = { title: 'Model registry' };
export const dynamic = 'force-dynamic';

export default async function AdminModelsPage() {
  const actor = await requirePageRole('admin', 'model_owner', 'compliance_auditor');
  const isOwnerRole = actor.roles.includes('model_owner');
  const isAuditor = actor.roles.includes('compliance_auditor');
  const [rows, register] = await read(async (db, at) => Promise.all([adminModels(db), decisionMakerRegister(db, at)]));
  const unregistered = register.makers.filter((m) => m.maker.kind === 'model' && m.registry.length === 0).length;
  const noOwner = register.makers.filter((m) => !m.ownerName).length;
  const notLogging = rows.filter((r) => !r.decisionLogging).length;
  const notValidated = rows.filter((r) => !r.validationReport).length;
  const gaps = [
    notValidated ? `${notValidated} of ${rows.length} models have no validation report` : null,
    notLogging ? `${notLogging} of ${rows.length} models do not log their decisions` : null,
    noOwner ? `${noOwner} automated ${noOwner === 1 ? 'decision has' : 'decisions have'} no business owner` : null,
    unregistered ? `${unregistered} scoring ${unregistered === 1 ? 'model is' : 'models are'} not in the register` : null,
  ].filter((g): g is string => g !== null);

  return (
    <div className="pg">
      <PageHeader title="Model registry" subtitle={isOwnerRole ? 'Every scoring model, its stage, owner, metrics and drift.' : 'Every scoring model, its stage, owner, metrics and drift. You can endorse a promotion; everything else is read only.'} />

      {gaps.length ? <Alert tone="warning" title="Governance gaps">{gaps.join('. ')}.</Alert> : null}

      <div className="pg-stack">
      <Card>
        <CardHeader title="Models" icon="activity" subtitle="Accuracy and drift are as reported by the model owner." />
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
              { key: 'stage', header: 'Stage', render: (r) => <StatusChip tone={modelStageTone(r.stage)} size="sm">{sentence(r.stage)}</StatusChip> },
              { key: 'owner', header: 'Model owner', hideBelow: 'md', render: (r) => r.ownerName ?? <span className="pg-muted">Not assigned</span> },
              { key: 'business', header: 'Business owner', hideBelow: 'md', render: (r) => r.businessOwnerName ?? <span className="pg-muted">Not assigned</span> },
              { key: 'metrics', header: <HeaderNote title="Metrics" />, render: (r) => <Metrics metrics={r.metrics} /> },
              { key: 'drift', header: <HeaderNote title="PSI drift" />, render: (r) => <Drift model={r} /> },
              { key: 'risk', header: 'Risk tier', render: (r) => <StatusChip tone={riskTierTone(r.riskTier)} size="sm">{sentence(r.riskTier)}</StatusChip> },
              {
                key: 'endorsed', header: 'Endorsement', hideBelow: 'md',
                render: (r) => r.endorsedBy
                  ? <span className="pg-stack pg-stack--tight"><span>{r.endorsedBy}</span><span className="pg-small pg-muted pg-num">{formatDate(r.endorsedAt!)}</span></span>
                  : <span className="pg-muted pg-small">None yet</span>,
              },
              {
                key: 'validation', header: 'Validation report', hideBelow: 'md',
                render: (r) => r.validationReport ? <span className="pg-small">{r.validationReport}</span> : <StatusChip tone="warning" size="sm">None on file</StatusChip>,
              },
              { key: 'registered', header: 'Registered', align: 'end', hideBelow: 'md', render: (r) => <span className="pg-num pg-muted">{formatDate(r.registeredAt)}</span> },
              { key: 'actions', header: 'Actions', render: (r) => <ModelActions id={r.id} stage={r.stage} canChangeStage={isOwnerRole} canEndorse={(isAuditor || isOwnerRole) && r.ownerId !== actor.id} /> },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
        </CardBody>
      </Card>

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
