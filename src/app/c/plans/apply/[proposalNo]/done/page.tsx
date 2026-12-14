// Buy a plan, step 4: the receipt and the new policy with its documents (or, while issuance is delayed, the facts).
import { notFound, redirect } from 'next/navigation';
import { formatDate, formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { availableDocuments, loadPolicyDocumentData } from '@/server/documents/policy-documents';
import { requirePortal } from '@/server/portal';
import { customerProposal } from '@/server/read/plans';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, KeyValue, PageHeader, PrintButton, ProgressSteps, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { methodLabel } from '@/app/c/renew/copy';
import { PolicyDocuments } from '@/app/c/_components/PolicyDocuments';
import { PROPOSAL_STATUS, buySteps, statusLabel, t } from '../../../copy';
import { RetryIssuanceForm } from '../ApplyForms';
import '../../../plans.css';

export const generateMetadata = async ({ params }: { params: Promise<{ proposalNo: string }> }) =>
  localTitle('Your new policy', 'आपकी नई पॉलिसी', (await params).proposalNo);
export const dynamic = 'force-dynamic';

export default async function PlanDonePage({ params }: { params: Promise<{ proposalNo: string }> }) {
  const [{ proposalNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const { v, documents } = await read(async (db, at) => {
    const v = await customerProposal(db, actor, decodeURIComponent(proposalNo), at);
    const data = v?.policy && actor.partyId ? await loadPolicyDocumentData(db, actor.partyId, v.policy.policyNo) : null;
    return { v, documents: data ? availableDocuments(data) : [] };
  });
  if (!v) notFound();
  const back = `/c/plans/apply/${v.proposalNo}`;
  if (!v.receipt) redirect(back);
  const hi = locale === 'hi';
  const r = v.receipt;

  return (
    <div className="pg">
      <PageHeader
        title={v.policy ? (hi ? 'आपकी पॉलिसी तैयार है' : 'Your policy is ready') : (hi ? 'भुगतान मिल गया' : 'Payment received')}
        subtitle={<>{t(v.planName, hi)} · <span className="pg-num">{v.proposalNo}</span></>}
        status={<StatusChip tone={PROPOSAL_STATUS[v.status]?.tone ?? 'neutral'}>{statusLabel(v.status, hi)}</StatusChip>}
        breadcrumbs={[{ label: hi ? 'प्लान' : 'Plans', href: '/c/plans' }, { label: v.proposalNo, href: back }, { label: hi ? 'रसीद' : 'Receipt' }]}
        actions={<span className="pl-noprint"><PrintButton label={hi ? 'रसीद प्रिंट करें' : 'Print receipt'} size="sm" /></span>}
      />
      <ProgressSteps steps={buySteps(hi)} current={3} locale={locale} label={hi ? 'प्लान खरीदने के चरण' : 'Steps to buy a plan'} />

      {!v.policy ? (
        <Alert tone="info" role="status" title={hi ? 'आपका भुगतान सुरक्षित है' : 'Your payment is safe'}>
          <p>{hi ? 'पॉलिसी बनने में सामान्य से ज़्यादा समय लग रहा है। आपको कुछ नहीं करना है। तैयार होते ही हम आपको बताएँगे।' : 'Your policy is taking longer than usual. You do not need to do anything. We will tell you as soon as it is ready.'}</p>
          <RetryIssuanceForm proposalNo={v.proposalNo} locale={locale} />
        </Alert>
      ) : null}

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          {v.policy ? (
            <Card tone="accent">
              <CardHeader title={hi ? 'आपकी नई पॉलिसी' : 'Your new policy'} icon="shield-check"
                actions={<ButtonLink href={`/c/policies/${v.policy.policyNo}#benefits`} size="sm" iconEnd="arrow-right">{hi ? 'आपके लाभ' : 'Your benefits'}</ButtonLink>} />
              <CardBody>
                <KeyValue columns={2} items={[
                  { label: hi ? 'पॉलिसी नंबर' : 'Policy number', value: <strong className="pg-num">{v.policy.policyNo}</strong> },
                  { label: hi ? 'कवर की अवधि' : 'Cover period', value: `${formatDate(v.policy.periodStart, locale)} ${hi ? 'से' : 'to'} ${formatDate(v.policy.periodEnd, locale)}` },
                  ...(v.quote ? [{ label: v.line === 'health' ? (hi ? 'बीमा राशि' : 'Sum insured') : (hi ? 'कवर' : 'Cover'), value: <Amount paise={v.quote.coverPaise} locale={locale} /> }] : []),
                  { label: hi ? 'प्रीमियम' : 'Premium', value: <Amount paise={r.amountPaise} locale={locale} /> },
                ]} />
              </CardBody>
            </Card>
          ) : null}

          {v.policy && documents.length ? (
            <Card>
              <CardHeader title={hi ? 'आपके पॉलिसी दस्तावेज़' : 'Your policy documents'} icon="file-text" />
              <CardBody><PolicyDocuments policyNo={v.policy.policyNo} kinds={documents} locale={locale} /></CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title={hi ? 'रसीद' : 'Receipt'} icon="receipt" />
            <CardBody>
              <KeyValue columns={2} items={[
                { label: hi ? 'रसीद नंबर' : 'Receipt number', value: <strong className="pg-num">{r.receiptNo}</strong> },
                { label: hi ? 'राशि' : 'Amount', value: <Amount paise={r.amountPaise} locale={locale} strong /> },
                { label: hi ? 'तरीका' : 'Method', value: methodLabel(r.method, hi) },
                { label: hi ? 'भुगतान का समय' : 'Paid at', value: formatDateTime(r.paidAt, locale) },
                { label: hi ? 'आवेदन' : 'Application', value: <span className="pg-num">{v.proposalNo}</span> },
              ]} />
            </CardBody>
          </Card>
        </div>

        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'आगे क्या' : 'What happens next'} icon="info" level={3} />
            <CardBody>
              <ul className="pl-list">
                {v.line === 'health' ? (
                  <>
                    <li>{hi ? 'नेटवर्क अस्पताल में कैशलेस इलाज के लिए अपना ई-कार्ड दिखाएँ। यह पॉलिसी पेज पर है।' : 'Show your e-card at a network hospital for cashless treatment. It is on your policy page.'}</li>
                    <li>{hi ? 'पॉलिसी मिलने के 30 दिन के भीतर शर्तें ठीक न लगें, तो रद्द करें और प्रीमियम वापस पाएँ (फ़्री लुक)।' : 'If the terms do not suit you, cancel within 30 days of getting the policy for a refund (free look).'}</li>
                    <li>{hi ? 'प्रतीक्षा अवधि आपके लाभ पेज पर हर व्यक्ति के लिए दिखती है।' : 'Your benefits page shows the waiting periods for each person.'}</li>
                  </>
                ) : (
                  <>
                    <li>{hi ? 'पॉलिसी शेड्यूल गाड़ी में रखें या फ़ोन पर दिखाएँ।' : 'Keep the policy schedule in the car or show it on your phone.'}</li>
                    <li>{hi ? 'दुर्घटना होने पर इसी ऐप से क्लेम शुरू करें।' : 'After an accident, start a claim in this app.'}</li>
                  </>
                )}
              </ul>
            </CardBody>
          </Card>
          <div><ButtonLink href="/c/plans" size="sm" variant="link" icon="arrow-left">{hi ? 'प्लान पर लौटें' : 'Back to plans'}</ButtonLink></div>
        </aside>
      </div>
    </div>
  );
}
