// A · Plans and pricing: the live plan catalogue customers can buy, read only. Prices and cover come from the
// approved configuration (a rule set under maker-checker), so this page never invents a figure. Changing a plan is
// done by publishing a new catalogue version through configuration, where a second admin approves it.
import type { Metadata } from 'next';
import { formatINR } from '@/server/core/money';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { maybeLiveConfig } from '@/server/config';
import { DEFAULT_PLAN_CATALOGUE, PLAN_CATALOGUE_KEY, type Plan, type PlanCatalogue } from '@/server/domain/sales/catalogue';
import { Alert, Badge, Card, CardBody, CardHeader, DataTable, PageHeader, StatTile, type DataTableColumn } from '@/ui';

export const metadata: Metadata = { title: 'Plans and pricing' };
export const dynamic = 'force-dynamic';

const si = (p: number) => formatINR(p);

export default async function AdminPlansPage() {
  await requirePageRole('admin', 'rules_configurator', 'threshold_owner', 'model_owner');
  const { catalogue, version, live } = await read(async (db) => {
    const cfg = await maybeLiveConfig<PlanCatalogue>('rule_set', PLAN_CATALOGUE_KEY, db);
    return { catalogue: cfg?.body ?? DEFAULT_PLAN_CATALOGUE, version: cfg?.version ?? null, live: !!cfg };
  });
  const plans = catalogue.plans;
  const health = plans.filter((p): p is Extract<Plan, { line: 'health' }> => p.line === 'health');
  const motor = plans.filter((p): p is Extract<Plan, { line: 'motor' }> => p.line === 'motor');

  const healthCols: DataTableColumn<(typeof health)[number]>[] = [
    { key: 'name', header: 'Plan', rowHeader: true, render: (p) => <><strong>{p.name.en}</strong><br /><span className="pg-small pg-muted">{p.summary.en}</span></> },
    { key: 'cover', header: 'Cover', hideBelow: 'sm', render: (p) => <Badge tone="outline">{p.cover === 'floater' ? 'Family floater' : 'Individual'}</Badge> },
    { key: 'ref', header: 'Reference premium', align: 'end', render: (p) => <span className="pg-num">{si(p.baseRatePaise)}<span className="pg-small pg-muted"> / yr</span></span> },
    { key: 'si', header: 'Sum insured', align: 'end', hideBelow: 'md', render: (p) => <span className="pg-small">{si(p.sumInsuredOptionsPaise[0])} to {si(p.sumInsuredOptionsPaise[p.sumInsuredOptionsPaise.length - 1])}</span> },
    { key: 'addons', header: 'Add-ons', hideBelow: 'md', render: (p) => <span className="pg-small pg-muted">{p.addOns.length}</span> },
  ];
  const motorCols: DataTableColumn<(typeof motor)[number]>[] = [
    { key: 'name', header: 'Plan', rowHeader: true, render: (p) => <><strong>{p.name.en}</strong><br /><span className="pg-small pg-muted">{p.summary.en}</span></> },
    { key: 'cover', header: 'Cover', hideBelow: 'sm', render: (p) => <Badge tone="outline">{p.cover === 'comprehensive' ? 'Comprehensive' : 'Third party'}</Badge> },
    { key: 'od', header: 'Own-damage rate', align: 'end', render: (p) => <span className="pg-small">{p.odRatePercent.length ? `${p.odRatePercent[0].percent}% of IDV` : '—'}</span> },
    { key: 'tp', header: 'TP property limit', align: 'end', hideBelow: 'md', render: (p) => <span className="pg-num pg-small">{si(p.thirdPartyPropertyLimitPaise)}</span> },
    { key: 'addons', header: 'Add-ons', hideBelow: 'md', render: (p) => <span className="pg-small pg-muted">{p.addOns.length}</span> },
  ];

  return (
    <div className="pg">
      <PageHeader title="Plans and pricing" subtitle="The plans customers can buy and the reference prices they are quoted from." />
      <div className="ops-kpis">
        <StatTile label="Plans live" value={plans.length} icon="layers" />
        <StatTile label="Health plans" value={health.length} icon="heart-pulse" />
        <StatTile label="Motor plans" value={motor.length} icon="car" />
        <StatTile label="Quote valid for" value={`${catalogue.quoteValidityDays} days`} icon="clock" />
      </div>

      <Alert tone={live ? 'info' : 'warning'} compact icon={live ? 'info' : 'alert'}>
        {live
          ? `Catalogue version ${catalogue.version}, live as configuration version ${version}. To change a plan, publish a new catalogue version in configuration, where a second admin approves it.`
          : `Showing the built-in catalogue (version ${catalogue.version}). No catalogue has been published as configuration yet, so new business is quoted from this default.`}
      </Alert>

      <Card>
        <CardHeader title="Health plans" icon="heart-pulse" />
        <CardBody>
          <DataTable caption="Health plans" captionHidden rowKey={(p) => p.code} rows={health} columns={healthCols} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Motor plans" icon="car" />
        <CardBody>
          <DataTable caption="Motor plans" captionHidden rowKey={(p) => p.code} rows={motor} columns={motorCols} />
        </CardBody>
      </Card>

      <p className="pg-small pg-muted">The reference premium is the yearly price for the youngest age band at the reference sum insured. The price a customer sees is worked out from their age, members, sum insured and add-ons at quote time.</p>
    </div>
  );
}
