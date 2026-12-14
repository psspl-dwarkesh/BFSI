// A5 Model registry: every model with its stage (shadow/challenger/champion/retired), model owner, named business
// owner, headline metrics, PSI drift trend and risk tier, and below it every automated decision with the exact
// reference its records carry and how many carry it. Metrics and drift are figures the owner reported, and say so.
// Stage changes go through the actions in each row. Governance gaps show as one warning, only when there is one.
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminModels, modelStageTone, riskTierTone, type AdminModelRow } from '@/server/read/admin';
import { decisionMakerRegister, type DecisionMakerRow } from '@/server/read/decision-makers';
import { REF_SOURCE_LABELS, noRecordsText } from '@/server/read/decision-refs';
import { Alert, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, Sparkline, StatusChip, type DataTableColumn } from '@/ui';
import { ModelActions } from './ModelActions';

export const metadata: Metadata = { title: 'Model registry' };
export const dynamic = 'force-dynamic';

export default async function AdminModelsPage() {
  await requirePageRole('admin', 'model_owner');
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
      <PageHeader title="Model registry" subtitle="Every scoring model, its stage, owner, metrics and drift. Every model logs its decisions." />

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
        <CardHeader title="Automated decisions" icon="zap"
          subtitle={`The reference each one stores on a record, and how many records carry it in the last ${register.windowDays} days.`} />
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
              <h3 className="pg-section-title">References on records that none of the decisions above writes</h3>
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
