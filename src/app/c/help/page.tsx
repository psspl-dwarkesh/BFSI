// C18 Help & claims guides: per-product "what to do when", document samples, self-inspection tutorial.
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import Link from 'next/link';
import { PageHeader, Card, CardBody, CardHeader, ButtonLink, Icon, Alert, type IconName } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

export const generateMetadata = () => localTitle('Help & guides', 'मदद और गाइड');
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

  const checklist: Array<[IconName, string, string]> = hi ? [
    ['file-text', 'पॉलिसी नंबर पास रखें', 'ई-कार्ड या पॉलिसी का पेज खुला रखें।'], ['calendar', 'घटना की तारीख और जगह', 'जितना सटीक बताएँगे, उतना तेज़ काम होगा।'],
    ['camera', 'फोटो या बिल तैयार रखें', 'मूल बिल, रिपोर्ट और नुकसान की फोटो।'], ['bank', 'सत्यापित बैंक खाता', 'भुगतान केवल सत्यापित खाते में आता है।'],
  ] : [
    ['file-text', 'Keep your policy number handy', 'Have your e-card or the policy page open.'], ['calendar', 'Date and place of the event', 'The more exact you are, the faster we move.'],
    ['camera', 'Photos and bills ready', 'Original bills, reports and photos of any damage.'], ['bank', 'A verified bank account', 'Money is paid only to a verified account.'],
  ];
  const tools: Array<[string, IconName, string, string]> = hi ? [
    ['/c/assistant', 'sparkle', 'AI इनसाइट्स से पूछें', 'आपके रिकॉर्ड पर आधारित जवाब'], ['/c/network', 'map-pin', 'अस्पताल या गैराज खोजें', 'कैशलेस नेटवर्क'],
    ['/c/grievances', 'gavel', 'शिकायत दर्ज करें', '14 दिन में जवाब'], ['/c/disclosures', 'heart-pulse', 'स्वास्थ्य जानकारी अपडेट', 'नई स्थिति बताएँ'],
  ] : [
    ['/c/assistant', 'sparkle', 'Ask AI insights', 'Answers from your own records'], ['/c/network', 'map-pin', 'Find a hospital or garage', 'The cashless network'],
    ['/c/grievances', 'gavel', 'Raise a complaint', 'A reply within 14 days'], ['/c/disclosures', 'heart-pulse', 'Update health details', 'Tell us about a new condition'],
  ];
  const notices: Array<[string, string, string]> = hi ? [
    ['/c/help/grievance', 'शिकायत कैसे दर्ज करें', 'हर स्तर पर आपके अधिकार'], ['/c/help/privacy', 'गोपनीयता सूचना', 'आपका डेटा और सहमति'],
    ['/c/help/terms', 'उपयोग की शर्तें', 'यह पोर्टल किसलिए है'], ['/c/help/accessibility', 'सुलभता', 'सभी के लिए उपयोगी'],
  ] : [
    ['/c/help/grievance', 'How to complain', 'Your rights at every level'], ['/c/help/privacy', 'Privacy notice', 'Your data and consent'],
    ['/c/help/terms', 'Terms of use', 'What this portal is for'], ['/c/help/accessibility', 'Accessibility', 'Built for everyone'],
  ];

  return (
    <div className="pg">
      <PageHeader title={hi ? 'मदद और गाइड' : 'Help & guides'} subtitle={hi ? 'कुछ होने पर क्या करें, आसान शब्दों में।' : 'What to do when something happens, in plain words.'} />

      <Alert tone="info" icon="shield" title={hi ? 'हम कभी OTP नहीं माँगते' : 'We never ask for your OTP'}>
        {hi ? 'फ़ोन, ईमेल या व्हाट्सऐप पर हम आपका OTP, PIN या कार्ड नंबर कभी नहीं माँगते।' : 'We will never ask for your OTP, PIN or card number by phone, email or WhatsApp.'}
      </Alert>

      <ul className="cp-trio" role="list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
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

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          <Card>
            <CardHeader title={hi ? 'क्लेम से पहले जाँच लें' : 'Before you claim'} icon="clipboard" />
            <CardBody>
              <ul className="cp-points cp-points--duo" role="list">
                {checklist.map(([icon, title, body]) => (
                  <li key={title}><Icon name={icon} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={hi ? 'और मदद चाहिए?' : 'Need more help?'} icon="help" />
            <CardBody>
              <ul className="cp-quick" role="list">
                {tools.map(([href, icon, label, hint]) => (
                  <li key={href}><Link href={href} className="cp-quick__item"><span className="cp-quick__icon"><Icon name={icon} size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{label}</span><span className="cp-quick__hint">{hint}</span></span></Link></li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>
        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'नोटिस और नीतियाँ' : 'Notices and policies'} icon="file-text" level={3} />
            <CardBody>
              <ul className="pg-list pg-list--divided" role="list">
                {notices.map(([href, label, hint]) => (
                  <li key={href} className="pg-stack pg-stack--tight"><Link className="pg-linkcard__title" href={href}>{label}</Link><span className="pg-small pg-muted">{hint}</span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="pg-stack">
              <p className="pg-section-title">{hi ? 'कुछ हुआ है?' : 'Something happened?'}</p>
              <p className="pg-muted">{hi ? 'क्लेम कुछ ही मिनटों में शुरू हो जाता है।' : 'A claim takes only a few minutes to start.'}</p>
              <div><ButtonLink href="/c/claims/new" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink></div>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
