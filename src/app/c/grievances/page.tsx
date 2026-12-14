import { now as clockNow } from '@/server/clock';
// C14 Grievance centre: raise and track complaints, 14-day clock, GRO → Bima Bharosa → Ombudsman ladder.
import { getLocale, formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerGrievances } from '@/server/read/customer';
import Link from 'next/link';
import { Card, CardBody, CardHeader, PageHeader, StatusChip, StatTile, EmptyState, Alert, Icon, type StatusTone } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { GrievanceForm } from './GrievanceForm';
import { EscalateForm, ReplyForm } from './ComplaintActions';

export const generateMetadata = () => localTitle('Complaints', 'शिकायत केंद्र');
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, StatusTone> = { open: 'warning', acknowledged: 'info', investigating: 'info', awaiting_customer: 'warning', resolved: 'good', closed: 'neutral', escalated: 'critical' };
const LEVEL: Record<string, [string, string]> = {
  gro: ['our grievance officer', 'हमारे शिकायत अधिकारी'], bima_bharosa: ['Bima Bharosa (IRDAI)', 'Bima Bharosa (IRDAI)'], ombudsman: ['the Insurance Ombudsman', 'बीमा लोकपाल'],
};
const NEXT_LEVEL: Record<string, string | null> = { gro: 'bima_bharosa', bima_bharosa: 'ombudsman', ombudsman: null };

export default async function GrievancesPage() {
  const actor = await requirePortal('customer');
  const [locale, grievances] = await Promise.all([getLocale(), read((db) => customerGrievances(db, actor))]);
  const hi = locale === 'hi';
  const now = (await clockNow()).getTime();
  const resolved = grievances.filter((g) => g.resolvedAt || g.status === 'resolved' || g.status === 'closed');
  const openList = grievances.filter((g) => !resolved.includes(g));
  const overdueCount = openList.filter((g) => g.dueAt && Date.parse(g.dueAt) < now).length;
  const nextDue = openList.map((g) => g.dueAt).filter((d): d is string => Boolean(d)).sort()[0];

  return (
    <div className="pg">
      <PageHeader title={hi ? 'शिकायत केंद्र' : 'Complaints'} subtitle={hi ? 'शिकायत दर्ज करें और उसकी प्रगति देखें। हम 14 दिनों में जवाब देते हैं।' : 'Raise a complaint and track it. We respond within 14 days, and you can escalate if needed.'} />

      {grievances.length ? (
        <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
          <StatTile icon="activity" label={hi ? 'खुली' : 'Open'} value={openList.length} tone={overdueCount ? 'critical' : undefined} hint={overdueCount ? (hi ? `${overdueCount} की समयसीमा पार` : `${overdueCount} past the response date`) : undefined} />
          <StatTile icon="check-circle" label={hi ? 'हल हुईं' : 'Resolved'} value={resolved.length} />
          <StatTile icon="calendar" label={hi ? 'अगला जवाब' : 'Next reply due'} value={nextDue ? formatDate(nextDue, locale) : '-'} hint={nextDue ? formatRelative(nextDue, locale, now) : undefined} />
        </section>
      ) : null}

      <div className="cp-cols cp-cols--stack">
        <div className="pg-stack">
          {grievances.length ? grievances.map((g) => {
            const overdue = g.dueAt && !g.resolvedAt && Date.parse(g.dueAt) < now;
            const next = NEXT_LEVEL[g.level] ?? null;
            // Same rule as the domain: from our grievance officer once we reply or the 14 days pass; after that, any time.
            const canEscalate = next !== null && (g.level !== 'gro' || Boolean(g.resolvedAt) || ['resolved', 'closed'].includes(g.status) || Boolean(overdue));
            const level = LEVEL[g.level] ?? LEVEL.gro;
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
                  <p className="pg-small pg-muted">{hi ? `अभी ${level[1]} के पास` : `Now with ${level[0]}`}</p>
                  {g.status === 'awaiting_customer' ? (
                    <Alert tone="warning" title={hi ? 'हमें आपसे कुछ जानना है' : 'We need something from you'}>
                      <ReplyForm id={g.id} locale={locale} />
                    </Alert>
                  ) : null}
                  {canEscalate && next ? <EscalateForm id={g.id} nextLevel={hi ? LEVEL[next][1] : LEVEL[next][0]} locale={locale} /> : null}
                </CardBody>
              </Card>
            );
          }) : <EmptyState title={hi ? 'कोई शिकायत नहीं' : 'No complaints yet'} body={hi ? 'अगर कुछ ठीक नहीं है, तो हमें बताएँ। हम उसे ठीक करेंगे।' : 'If something is not right, tell us and we will put it right.'} icon="gavel" headingLevel={3} />}
        </div>

        <aside className="cp-side">
          <Card className="cp-sticky">
            <CardHeader title={hi ? 'नई शिकायत दर्ज करें' : 'Raise a complaint'} icon="gavel" level={3} />
            <CardBody><GrievanceForm locale={locale} /></CardBody>
          </Card>
          <Card tone="muted">
            <CardHeader title={hi ? 'आपके अधिकार' : 'Your rights'} icon="scale" level={3} />
            <CardBody className="pg-stack">
              <ul className="cp-points" role="list">
                {(hi
                  ? [['clock', '14 दिन में जवाब', 'शिकायत अधिकारी 14 दिनों में अंतिम उत्तर देते हैं।'], ['arrow-up', 'आगे जाने का हक', 'संतुष्ट न हों तो Bima Bharosa और फिर बीमा लोकपाल के पास जाएँ।'], ['shield', 'कोई प्रचार नहीं', 'शिकायत खुली रहने तक हम प्रचार संदेश नहीं भेजते।']]
                  : [['clock', 'A reply in 14 days', 'The grievance officer gives a final reply within 14 days.'], ['arrow-up', 'The right to escalate', 'If you are not satisfied, go to Bima Bharosa and then the Insurance Ombudsman.'], ['shield', 'No promotions', 'While a complaint is open we send no promotional messages.']]
                ).map(([icon, title, body]) => (
                  <li key={title}><Icon name={icon as 'clock'} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
              <Link className="pg-small" href="/c/help/grievance">{hi ? 'पूरी प्रक्रिया पढ़ें' : 'Read the full process'}</Link>
            </CardBody>
          </Card>
        </aside>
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
