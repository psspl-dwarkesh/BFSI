// C18 Help & claims guides: per-product "what to do when", document samples, self-inspection tutorial.
import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { PageHeader, Card, CardBody, CardHeader, ButtonLink, Icon, Alert } from '@/ui';

export const metadata: Metadata = { title: 'Help & guides' };
export const dynamic = 'force-dynamic';

export default async function HelpPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';

  const guides: Array<{ icon: Parameters<typeof Icon>[0]['name']; title: string; steps: string[] }> = hi ? [
    { icon: 'heart-pulse', title: 'अस्पताल में भर्ती (कैशलेस)', steps: ['नेटवर्क अस्पताल का बीमा डेस्क चुनें और अपना ई-कार्ड दिखाएँ।', 'अस्पताल पूर्व-अनुमोदन अनुरोध भेजता है। हम 1 घंटे में जवाब देते हैं।', 'डिस्चार्ज के समय अंतिम बिल पर 3 घंटे में निर्णय मिलता है।'] },
    { icon: 'file-text', title: 'इलाज के बाद प्रतिपूर्ति', steps: ['मूल बिल, डिस्चार्ज सारांश और रिपोर्ट अपलोड करें।', 'हम बताते हैं कि क्या-क्या चाहिए। सब कुछ एक ही बार में माँगते हैं।', 'स्वीकृति के बाद राशि सीधे आपके सत्यापित खाते में आती है।'] },
    { icon: 'car', title: 'वाहन दुर्घटना या क्षति', steps: ['सुरक्षित स्थान पर जाएँ। ज़रूरत हो तो पुलिस को सूचित करें।', 'ऐप से नुकसान की फोटो लें (गाइडेड कैप्चर)।', 'नेटवर्क गैराज चुनें। ₹50,000 से ऊपर के क्लेम में सर्वेयर आता है।'] },
  ] : [
    { icon: 'heart-pulse', title: 'Hospital admission (cashless)', steps: ['Go to the insurance desk of a network hospital and show your e-card.', 'The hospital sends a pre-authorisation request. We respond within 1 hour.', 'At discharge, the final bill gets a decision within 3 hours.'] },
    { icon: 'file-text', title: 'Reimbursement after treatment', steps: ['Upload the original bills, discharge summary and reports.', 'We tell you exactly what is needed, in one consolidated list.', 'Once approved, the amount goes straight to your verified bank account.'] },
    { icon: 'car', title: 'Vehicle accident or damage', steps: ['Move to a safe place. Inform the police if needed.', 'Take photos of the damage from the app (guided capture).', 'Pick a network garage. A surveyor attends for claims above ₹50,000.'] },
  ];

  return (
    <div className="pg">
      <PageHeader title={hi ? 'मदद और गाइड' : 'Help & guides'} subtitle={hi ? 'कुछ होने पर क्या करें, आसान शब्दों में।' : 'What to do when something happens, in plain words.'} />

      <Alert tone="info" icon="shield" title={hi ? 'हम कभी OTP नहीं माँगते' : 'We never ask for your OTP'}>
        {hi ? 'फ़ोन, ईमेल या व्हाट्सऐप पर हम आपका OTP, PIN या कार्ड नंबर कभी नहीं माँगते।' : 'We will never ask for your OTP, PIN or card number by phone, email or WhatsApp.'}
      </Alert>

      <ul className="pg-grid pg-grid--wide" role="list">
        {guides.map((g) => (
          <li key={g.title}>
            <Card>
              <CardHeader title={<span className="pg-cluster"><Icon name={g.icon} size={20} /> {g.title}</span>} level={3} />
              <CardBody>
                <ol className="pg-list" style={{ paddingLeft: '1.1rem', listStyle: 'decimal' }}>
                  {g.steps.map((s, i) => <li key={i} className="pg-muted">{s}</li>)}
                </ol>
              </CardBody>
            </Card>
          </li>
        ))}
      </ul>

      <Card>
        <CardHeader title={hi ? 'और मदद चाहिए?' : 'Need more help?'} level={3} />
        <CardBody className="pg-actions">
          <ButtonLink href="/c/assistant" icon="message">{hi ? 'सहायक से पूछें' : 'Ask the assistant'}</ButtonLink>
          <ButtonLink href="/c/claims/new" variant="secondary" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink>
          <ButtonLink href="/c/grievances" variant="secondary" icon="gavel">{hi ? 'शिकायत दर्ज करें' : 'Raise a complaint'}</ButtonLink>
        </CardBody>
      </Card>
    </div>
  );
}
