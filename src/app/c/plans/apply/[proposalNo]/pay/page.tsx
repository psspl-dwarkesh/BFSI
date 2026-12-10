// Buy a plan, step 3: pay for the accepted quote. The policy is issued as soon as the payment is confirmed.
import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import { formatDate, getLocale } from '@/i18n';
import { isoDate } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerProposal } from '@/server/read/plans';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, KeyValue, PageHeader, ProgressSteps, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { methodLabel } from '@/app/c/renew/copy';
import { PROPOSAL_STATUS, buySteps, statusLabel, t } from '../../../copy';
import { PayForm } from './PayForm';
import '../../../plans.css';

export const generateMetadata = async ({ params }: { params: Promise<{ proposalNo: string }> }) =>
  localTitle('Pay for your plan', 'प्लान का भुगतान', (await params).proposalNo);
export const dynamic = 'force-dynamic';

export default async function PlanPayPage({ params }: { params: Promise<{ proposalNo: string }> }) {
  const [{ proposalNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const { v, today } = await read(async (db, at) => ({ v: await customerProposal(db, actor, decodeURIComponent(proposalNo), at), today: isoDate(at) }));
  if (!v) notFound();
  const hi = locale === 'hi';
  const back = `/c/plans/apply/${v.proposalNo}`;
  const q = v.quote;
  const crumbs = [{ label: hi ? 'प्लान' : 'Plans', href: '/c/plans' }, { label: v.proposalNo, href: back }, { label: hi ? 'भुगतान' : 'Pay' }];

  return (
    <div className="pg">
      <PageHeader title={hi ? 'प्लान का भुगतान' : 'Pay for your plan'} subtitle={<>{t(v.planName, hi)} · <span className="pg-num">{v.proposalNo}</span></>}
        status={<StatusChip tone={PROPOSAL_STATUS[v.status]?.tone ?? 'neutral'}>{statusLabel(v.status, hi)}</StatusChip>} breadcrumbs={crumbs} />
      <ProgressSteps steps={buySteps(hi)} current={2} locale={locale} label={hi ? 'प्लान खरीदने के चरण' : 'Steps to buy a plan'} />

      {v.status === 'paid' || v.status === 'issued' ? (
        <Alert tone="success" title={hi ? 'इस आवेदन का भुगतान हो चुका है' : 'This application is already paid'}
          actions={<ButtonLink href={`${back}/done`} size="sm">{hi ? 'रसीद देखें' : 'View receipt'}</ButtonLink>} />
      ) : !v.can.pay || !q ? (
        <Alert tone="warning" title={hi ? 'अभी भुगतान नहीं हो सकता' : 'Payment is not available right now'}
          actions={<ButtonLink href={back} size="sm" variant="secondary">{hi ? 'आवेदन पर लौटें' : 'Back to the application'}</ButtonLink>}>
          {v.status === 'referred' ? (hi ? 'एक अंडरराइटर इस आवेदन की समीक्षा कर रहे हैं। निर्णय के बाद आप भुगतान कर सकेंगे।' : 'An underwriter is reviewing this application. You can pay once they have decided.')
            : v.status === 'quoted' ? (hi ? 'भुगतान से पहले कुछ सवालों के जवाब दें।' : 'Answer a few questions before you pay.')
              : q && !q.current ? (hi ? 'यह कीमत अब मान्य नहीं है। आवेदन पर आज की कीमत लें।' : 'This price has expired. Get today\'s price on the application.')
                : (hi ? 'आवेदन पेज पर स्थिति देखें।' : 'See the application for its status.')}
        </Alert>
      ) : (
        <div className="cp-cols">
          <div className="pg-stack pg-stack--loose">
            {v.status === 'payment_failed' && v.lastAttempt?.status === 'failed' ? (
              <Alert tone="warning" title={hi ? 'पिछला भुगतान पूरा नहीं हुआ' : 'Your last payment did not go through'}>
                {hi ? `${methodLabel(v.lastAttempt.method, hi)} से किया गया भुगतान मंज़ूर नहीं हुआ। कोई प्रीमियम नहीं लिया गया।` : `The ${methodLabel(v.lastAttempt.method, hi)} payment was not approved. No premium was collected.`}
              </Alert>
            ) : null}
            <Card>
              <CardHeader title={hi ? 'भुगतान करें' : 'Make the payment'} icon="card" />
              <CardBody>
                <PayForm proposalNo={v.proposalNo} quoteId={q.id} amountPaise={q.totalPaise} defaultMethod={v.defaultMethod} requestKey={randomUUID()} locale={locale} />
              </CardBody>
            </Card>
          </div>
          <aside className="cp-side">
            <Card tone="accent">
              <CardHeader title={hi ? 'आज देय' : 'Due today'} icon="rupee" level={3} />
              <CardBody className="pg-stack">
                <div className="pl-due"><span className="pl-due__amount"><Amount paise={q.totalPaise} locale={locale} strong /></span></div>
                <KeyValue dense items={[
                  { label: hi ? 'प्लान' : 'Plan', value: t(v.planName, hi) },
                  { label: v.line === 'health' ? (hi ? 'बीमा राशि' : 'Sum insured') : (hi ? 'कवर' : 'Cover'), value: <Amount paise={q.coverPaise} locale={locale} /> },
                  { label: hi ? 'कवर शुरू' : 'Cover starts', value: q.startDay && q.startDay > today ? formatDate(q.startDay, locale) : (hi ? 'आज, भुगतान के बाद' : 'Today, once you pay') },
                  { label: hi ? 'कीमत मान्य' : 'Price holds until', value: formatDate(q.expiresAt, locale) },
                ]} />
                <div><ButtonLink href={back} size="sm" variant="link" icon="arrow-left">{hi ? 'आवेदन पर लौटें' : 'Back to the application'}</ButtonLink></div>
              </CardBody>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
