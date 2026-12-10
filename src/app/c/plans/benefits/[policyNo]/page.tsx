// One policy's benefits in plain words: from the policy record and its product rules, never from marketing copy.
import { notFound } from 'next/navigation';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPolicyBenefits } from '@/server/read/plans';
import { Alert, Amount, ButtonLink, PageHeader, PrintButton, StatTile } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { BenefitDetail } from '../../_components/Benefits';
import { t } from '../../copy';
import '../../plans.css';

export const generateMetadata = async ({ params }: { params: Promise<{ policyNo: string }> }) =>
  localTitle('Your benefits', 'आपके लाभ', (await params).policyNo);
export const dynamic = 'force-dynamic';

export default async function BenefitsPage({ params }: { params: Promise<{ policyNo: string }> }) {
  const [{ policyNo: raw }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const policyNo = decodeURIComponent(raw);
  const b = await read((db, at) => customerPolicyBenefits(db, actor, policyNo, at));
  if (!b) notFound();
  const hi = locale === 'hi';
  const name = b.plan ? t(b.plan.name, hi) : b.planName;
  const ended = !['active', 'grace'].includes(b.status);

  return (
    <div className="pg">
      <PageHeader
        title={hi ? `${name}: आपके लाभ` : `${name}: your benefits`}
        subtitle={<><span className="pg-num">{b.policyNo}</span> · {b.productName}</>}
        breadcrumbs={[{ label: hi ? 'प्लान' : 'Plans', href: '/c/plans' }, { label: b.policyNo }]}
        actions={
          <span className="pg-cluster pl-noprint">
            <ButtonLink href={`/c/policies/${b.policyNo}`} size="sm" variant="secondary" icon="file-text">{hi ? 'पॉलिसी और दस्तावेज़' : 'Policy and documents'}</ButtonLink>
            <PrintButton label={hi ? 'प्रिंट करें' : 'Print'} size="sm" />
          </span>
        }
      />

      {ended ? (
        <Alert tone="warning" title={hi ? 'यह पॉलिसी अब सक्रिय नहीं है' : 'This policy is no longer active'}>
          {hi ? 'नीचे दिए लाभ उस अवधि के हैं जब पॉलिसी सक्रिय थी।' : 'The benefits below are for the time the policy was active.'}
        </Alert>
      ) : null}

      <section className="cp-kpis" aria-label={hi ? 'मुख्य आँकड़े' : 'Key figures'}>
        {b.line === 'health'
          ? <StatTile icon="shield-check" label={hi ? 'कुल कवर' : 'Total cover'} value={<Amount paise={b.cover.totalPaise} locale={locale} size="lg" />} hint={b.cover.bonusPaise ? (hi ? 'बोनस सहित' : 'Including bonus') : undefined} />
          : <StatTile icon="shield-check" label={b.motor?.thirdPartyOnly ? (hi ? 'दूसरों की संपत्ति का कवर' : 'Cover for others\' property') : (hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)')}
              value={<Amount paise={b.motor?.thirdPartyOnly ? b.motor.thirdPartyPropertyLimitPaise : b.motor?.idvPaise ?? null} locale={locale} size="lg" />} />}
        <StatTile icon="calendar" label={hi ? 'कवर की अवधि' : 'Cover dates'} value={`${formatDate(b.period.start, locale)} ${hi ? 'से' : 'to'} ${formatDate(b.period.end, locale)}`} />
        <StatTile icon="refresh" label={hi ? 'रिन्यूअल की तारीख' : 'Renewal date'} value={formatDate(b.period.renewalDue, locale)}
          hint={b.period.daysToEnd >= 0 ? (hi ? `${b.period.daysToEnd} दिन बाकी` : `${b.period.daysToEnd} days left`) : undefined} />
        <StatTile icon="clock" label={hi ? 'हमारे साथ' : 'With us since'} value={formatDate(b.period.firstInception, locale)} />
      </section>

      <BenefitDetail b={b} locale={locale} />

      <p className="pg-small pg-muted">
        {hi
          ? `यह आपकी पॉलिसी का आसान सारांश है। पूरी शर्तें पॉलिसी की शर्तों (संस्करण ${b.wordingVersion}) में हैं। दोनों में अंतर हो, तो पॉलिसी की शर्तें लागू होती हैं।`
          : `This is a plain summary of your policy. The full terms are in your policy wording (version ${b.wordingVersion}). If the two differ, the policy wording applies.`}
      </p>
    </div>
  );
}
