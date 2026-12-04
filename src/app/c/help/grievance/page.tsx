import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { ButtonLink, Card, CardBody, CardHeader, PageHeader, ProgressSteps } from '@/ui';

export const metadata: Metadata = { title: 'How to complain' };

export default async function GrievanceHelpPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';

  const ladder = hi
    ? [
        { id: 'gro', title: 'शिकायत अधिकारी (GRO)', body: 'पहले हमारे शिकायत अधिकारी से संपर्क करें। हम 14 दिनों में अंतिम उत्तर देते हैं और हर कदम पर समय-सीमा दिखाते हैं।' },
        { id: 'bima-bharosa', title: 'Bima Bharosa', body: '14 दिनों में संतोषजनक उत्तर न मिले या हल से असहमत हों, तो IRDAI के Bima Bharosa पोर्टल पर जाएँ।' },
        { id: 'ombudsman', title: 'बीमा लोकपाल', body: 'इसके बाद बीमा लोकपाल के पास बिना किसी शुल्क के जा सकते हैं। ₹50 लाख तक के विवाद इसमें आते हैं।' },
      ]
    : [
        { id: 'gro', title: 'Grievance Redressal Officer (GRO)', body: 'Start with our grievance officer. We give a final reply within 14 days and show the clock at every step.' },
        { id: 'bima-bharosa', title: 'Bima Bharosa', body: 'If you do not hear back within 14 days or disagree with the outcome, escalate on the IRDAI Bima Bharosa portal.' },
        { id: 'ombudsman', title: 'Insurance Ombudsman', body: 'You can then approach the Insurance Ombudsman free of charge. Disputes up to ₹50 lakh are in scope.' },
      ];

  return (
    <div className="pg">
      <PageHeader title={hi ? 'शिकायत कैसे दर्ज करें' : 'How to complain'} subtitle={hi ? 'हर स्तर पर आपके अधिकार और समय-सीमा।' : 'Your rights and the clock at every level.'} breadcrumbs={[{ label: hi ? 'मदद' : 'Help', href: '/c/help' }, { label: hi ? 'शिकायत' : 'Complaints' }]} />

      <Card>
        <CardHeader title={hi ? 'शिकायत की सीढ़ी' : 'The escalation ladder'} icon="gavel" level={2} />
        <CardBody className="pg-stack">
          <ProgressSteps
            steps={ladder.map((s) => ({ label: s.title }))}
            current={0}
            label={hi ? 'शिकायत के चरण' : 'Complaint stages'}
          />
          <ol className="pg-stack">
            {ladder.map((s) => (
              <li key={s.id} id={s.id} className="pg-stack pg-stack--tight">
                <h3 className="pg-section-title">{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="pg-actions">
          <ButtonLink href="/c/grievances" icon="gavel">{hi ? 'अभी शिकायत दर्ज करें' : 'Raise a complaint now'}</ButtonLink>
          <ButtonLink href="/c/help" variant="secondary">{hi ? 'मदद पर लौटें' : 'Back to help'}</ButtonLink>
        </CardBody>
      </Card>
      <p className="pg-sample">{hi ? 'नमूना · यह डेमो है; नाम और संपर्क काल्पनिक हैं।' : 'Sample · this is a demo; names and contacts are fictional.'}</p>
    </div>
  );
}
