// C13 Assistant (chat): grounded Q&A over the customer's own records, with hand-off to a person. Answers come
// from a deterministic grounded responder; Claude only rephrases answers the records already support (§6.11).
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { ButtonLink, Card, CardBody, CardHeader, PageHeader, Alert, Icon, type IconName } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { AssistantChat } from './AssistantChat';
import './assistant.css';

export const generateMetadata = () => localTitle('Assistant', 'सहायक');
export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';
  const suggestions = hi
    ? ['मेरे क्लेम की स्थिति क्या है?', 'मुझे कौन-से दस्तावेज़ चाहिए?', 'मेरा प्रीमियम क्यों बढ़ा?', 'मेरे पास कौन-सा कवर है?']
    : ['What is the status of my claim?', 'What documents do you need?', 'Why did my premium change?', 'What does my cover include?'];

  const topics: Array<[IconName, string, string]> = hi ? [
    ['file-text', 'क्लेम की स्थिति', 'आपका क्लेम किस चरण में है।'], ['clipboard', 'ज़रूरी दस्तावेज़', 'हमें अभी क्या चाहिए।'],
    ['rupee', 'प्रीमियम में बदलाव', 'रिन्यूअल पर प्रीमियम क्यों बदला।'], ['shield-check', 'आपका कवर', 'पॉलिसी में क्या शामिल है।'],
  ] : [
    ['file-text', 'Claim status', 'Which stage your claim is at.'], ['clipboard', 'Documents needed', 'What we still need from you.'],
    ['rupee', 'Premium changes', 'Why your premium changed at renewal.'], ['shield-check', 'Your cover', 'What your policy includes.'],
  ];

  return (
    <div className="pg">
      <PageHeader title={hi ? 'सहायक' : 'Assistant'} subtitle={hi ? 'आपके अपने रिकॉर्ड के आधार पर जवाब। चाहें तो किसी व्यक्ति से जुड़ें।' : 'Answers grounded in your own records. Ask for a person whenever you like.'} />
      <Alert tone="info" compact icon="shield">{hi ? 'सहायक केवल आपके रिकॉर्ड से जवाब देता है और कभी OTP या कार्ड नंबर नहीं माँगता।' : 'The assistant only answers from your records and never asks for an OTP or card number.'}</Alert>
      <div className="cp-cols cp-cols--wide-side cp-cols--stack">
        <Card>
          <CardBody>
            <AssistantChat locale={hi ? 'hi' : 'en'} suggestions={suggestions} />
          </CardBody>
        </Card>
        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'मैं किसमें मदद कर सकता हूँ' : 'What it can help with'} icon="sparkle" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                {topics.map(([icon, title, body]) => (
                  <li key={title}><Icon name={icon} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={hi ? 'किसी व्यक्ति से बात करें' : 'Prefer a person?'} icon="user" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'चैट में कभी भी किसी व्यक्ति से जुड़ने को कहें, या शिकायत दर्ज करें।' : 'Ask for a person in the chat at any time, or raise a complaint.'}</p>
              <div className="pg-actions">
                <ButtonLink href="/c/grievances" size="sm" variant="secondary" icon="gavel">{hi ? 'शिकायत दर्ज करें' : 'Raise a complaint'}</ButtonLink>
                <ButtonLink href="/c/help" size="sm" variant="ghost">{hi ? 'मदद और गाइड' : 'Help and guides'}</ButtonLink>
              </div>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
