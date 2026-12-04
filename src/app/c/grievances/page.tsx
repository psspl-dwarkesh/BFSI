import { now as clockNow } from '@/server/clock';
// C14 Grievance centre: raise and track complaints, 14-day clock, GRO → Bima Bharosa → Ombudsman ladder.
import type { Metadata } from 'next';
import { getLocale, formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerGrievances } from '@/server/read/customer';
import { Card, CardBody, CardHeader, PageHeader, StatusChip, EmptyState, Alert, ProgressSteps, type StatusTone } from '@/ui';
import { GrievanceForm } from './GrievanceForm';

export const metadata: Metadata = { title: 'Complaints' };
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, StatusTone> = { open: 'warning', acknowledged: 'info', investigating: 'info', awaiting_customer: 'warning', resolved: 'good', closed: 'neutral', escalated: 'critical' };
const LADDER = ['gro', 'bima_bharosa', 'ombudsman'] as const;

export default async function GrievancesPage() {
  const actor = await requirePortal('customer');
  const [locale, grievances] = await Promise.all([getLocale(), read((db) => customerGrievances(db, actor))]);
  const hi = locale === 'hi';
  const now = (await clockNow()).getTime();

  return (
    <div className="pg">
      <PageHeader title={hi ? 'शिकायत केंद्र' : 'Complaints'} subtitle={hi ? 'शिकायत दर्ज करें और उसकी प्रगति देखें। हम 14 दिनों में जवाब देते हैं।' : 'Raise a complaint and track it. We respond within 14 days, and you can escalate if needed.'} />

      <div className="pg-split">
        <div className="pg-stack">
          {grievances.length ? grievances.map((g) => {
            const overdue = g.dueAt && !g.resolvedAt && Date.parse(g.dueAt) < now;
            const ladderIdx = LADDER.indexOf(g.level as (typeof LADDER)[number]);
            return (
              <Card key={g.complaintNo}>
                <CardHeader
                  title={<span className="pg-num">{g.complaintNo}</span>}
                  subtitle={categoryLabel(g.category, hi)}
                  actions={<StatusChip tone={STATUS_TONE[g.status] ?? 'neutral'} size="sm">{statusLabel(g.status, hi)}</StatusChip>}
                  level={3}
                />
                <CardBody className="pg-stack">
                  <p className="pg-muted">{g.description}</p>
                  <div className="pg-cluster pg-small pg-muted">
                    <span>{hi ? 'दर्ज' : 'Raised'}: {formatDate(g.raisedAt, locale)}</span>
                    {g.dueAt && !g.resolvedAt ? (
                      <StatusChip tone={overdue ? 'critical' : 'info'} size="sm" icon="clock">
                        {overdue ? (hi ? 'जवाब की समयसीमा पार' : 'Response overdue') : `${hi ? 'जवाब' : 'Response'} ${formatRelative(g.dueAt, locale, now)}`}
                      </StatusChip>
                    ) : null}
                    {g.resolvedAt ? <span>{hi ? 'हल' : 'Resolved'}: {formatDate(g.resolvedAt, locale)}</span> : null}
                  </div>
                  {g.resolution ? <Alert tone="success" title={hi ? 'समाधान' : 'Resolution'}>{g.resolution}</Alert> : null}
                  <div>
                    <p className="pg-small pg-muted" style={{ marginBottom: 'var(--space-2)' }}>{hi ? 'एस्केलेशन सीढ़ी' : 'Escalation ladder'}</p>
                    <ProgressSteps
                      current={ladderIdx < 0 ? 0 : ladderIdx}
                      steps={[
                        { label: hi ? 'शिकायत अधिकारी (GRO)' : 'Grievance officer (GRO)', description: hi ? '14 दिन' : 'Within 14 days' },
                        { label: 'Bima Bharosa', description: hi ? 'IRDAI पोर्टल' : 'IRDAI portal' },
                        { label: hi ? 'बीमा लोकपाल' : 'Insurance Ombudsman', description: hi ? 'सीमा ₹50 लाख' : 'Up to ₹50 lakh' },
                      ]}
                      locale={locale}
                      label={hi ? 'एस्केलेशन सीढ़ी' : 'Escalation ladder'}
                    />
                  </div>
                </CardBody>
              </Card>
            );
          }) : <EmptyState title={hi ? 'कोई शिकायत नहीं' : 'No complaints yet'} body={hi ? 'अगर कुछ ठीक नहीं है, तो हमें बताएँ — हम उसे ठीक करेंगे।' : 'If something is not right, tell us and we will put it right.'} icon="gavel" headingLevel={3} />}
        </div>

        <Card as="aside">
          <CardHeader title={hi ? 'नई शिकायत दर्ज करें' : 'Raise a complaint'} level={3} />
          <CardBody><GrievanceForm locale={locale} /></CardBody>
        </Card>
      </div>
    </div>
  );
}

function categoryLabel(c: string, hi: boolean): string {
  const en: Record<string, string> = { claim_delay: 'Claim delay', claim_rejection: 'Claim rejection', deduction: 'Deduction', renewal_premium: 'Renewal premium', service: 'Service', mis_selling: 'Mis-selling', payment: 'Payment', privacy: 'Privacy', other: 'Other' };
  const hin: Record<string, string> = { claim_delay: 'क्लेम में देरी', claim_rejection: 'क्लेम अस्वीकृति', deduction: 'कटौती', renewal_premium: 'रिन्यूअल प्रीमियम', service: 'सेवा', mis_selling: 'गलत बिक्री', payment: 'भुगतान', privacy: 'निजता', other: 'अन्य' };
  return (hi ? hin : en)[c] ?? c;
}
function statusLabel(s: string, hi: boolean): string {
  const en: Record<string, string> = { open: 'Open', acknowledged: 'Acknowledged', investigating: 'Investigating', awaiting_customer: 'Awaiting you', resolved: 'Resolved', closed: 'Closed', escalated: 'Escalated' };
  const hin: Record<string, string> = { open: 'खुली', acknowledged: 'पावती दी', investigating: 'जाँच जारी', awaiting_customer: 'आपका इंतज़ार', resolved: 'हल', closed: 'बंद', escalated: 'एस्केलेट' };
  return (hi ? hin : en)[s] ?? s;
}
