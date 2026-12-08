// Core policy system (adapters/core-policy.ts) on the system health page: whether it is connected, and how the last
// week's coverage checks were answered. The API key is never shown.

import 'server-only';
import { formatDateTime } from '@/i18n';
import type { Db } from '@/server/db';
import { corePolicyConfig } from '@/server/adapters/core-policy';
import { Alert, Card, CardBody, CardHeader, KeyValueList } from '@/ui';

export type CorePolicyHealth = {
  config: { host: string; timeoutMs: number } | null;
  week: { core: number; core_unavailable: number; portal: number };
  lastUnavailable: { at: string; claimNo: string; reason: string } | null;
};

export async function corePolicyHealth(db: Db, at: Date): Promise<CorePolicyHealth> {
  const config = corePolicyConfig();
  const since = new Date(at.getTime() - 7 * 86_400_000).toISOString();
  const [counts, last] = await Promise.all([
    db.query<{ source: string; n: number }>(
      `select coalesce(payload->>'policySource', 'portal') as source, count(*)::int as n
         from insure.domain_events where type = 'claim.coverage.evaluated' and occurred_at >= $1 group by 1`, [since]),
    db.maybe<{ at: string; claimNo: string; reason: string }>(
      `select cs.created_at::text as at, c.claim_no as "claimNo", cs.summary->'policySource'->>'reason' as reason
         from insure.coverage_sheets cs join insure.claims c on c.id = cs.claim_id
        where cs.summary->'policySource'->>'system' = 'core_unavailable'
        order by cs.created_at desc limit 1`),
  ]);
  const week = { core: 0, core_unavailable: 0, portal: 0 };
  for (const row of counts) if (row.source in week) week[row.source as keyof typeof week] = row.n;
  return { config: config ? { host: new URL(config.baseUrl).host, timeoutMs: config.timeoutMs } : null, week, lastUnavailable: last };
}

export function CorePolicyPanel({ data }: { data: CorePolicyHealth }) {
  const total = data.week.core + data.week.core_unavailable + data.week.portal;
  return (
    <Card>
      <CardHeader title="Core policy system" subtitle="The live policy behind every coverage check." icon="shield-check" />
      <CardBody className="pg-stack">
        {data.config ? (
          <KeyValueList items={[{ label: 'Address', value: data.config.host }, { label: 'Timeout', value: `${data.config.timeoutMs.toLocaleString('en-IN')} ms` }]} />
        ) : (
          <Alert tone="info" compact title="Not connected">
            Coverage checks use Abhaya policy records. Set CORE_POLICY_API_URL and CORE_POLICY_API_KEY to check every claim against the core system.
          </Alert>
        )}
        <KeyValueList items={[
          { label: 'Coverage checks, last 7 days', value: total },
          { label: 'Checked live', value: data.week.core },
          { label: 'Core system did not answer', value: data.week.core_unavailable, hint: data.week.core_unavailable ? 'Each of these claims went to a person.' : undefined },
          { label: 'Checked on portal records', value: data.week.portal },
        ]} />
        {data.lastUnavailable ? (
          <p className="pg-small pg-muted">
            Last time it did not answer: {data.lastUnavailable.reason.replace(/_/g, ' ')} on {data.lastUnavailable.claimNo}, {formatDateTime(data.lastUnavailable.at)}.
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
