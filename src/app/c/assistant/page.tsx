// C13 Assistant (chat): grounded Q&A over the customer's own records, with hand-off to a person. Answers come
// from a deterministic grounded responder; Claude only rephrases answers the records already support (§6.11).
import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { Card, CardBody, PageHeader, Alert, Icon } from '@/ui';
import { AssistantChat } from './AssistantChat';
import './assistant.css';

export const metadata: Metadata = { title: 'Assistant' };
export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';
  const suggestions = hi
    ? ['मेरे क्लेम की स्थिति क्या है?', 'मुझे कौन-से दस्तावेज़ चाहिए?', 'मेरा प्रीमियम क्यों बढ़ा?', 'मेरे पास कौन-सा कवर है?']
    : ['What is the status of my claim?', 'What documents do you need?', 'Why did my premium change?', 'What does my cover include?'];

  return (
    <div className="pg">
      <PageHeader title={hi ? 'सहायक' : 'Assistant'} subtitle={hi ? 'आपके अपने रिकॉर्ड के आधार पर जवाब। चाहें तो किसी व्यक्ति से जुड़ें।' : 'Answers grounded in your own records. Ask for a person whenever you like.'} />
      <Alert tone="info" compact icon="shield">{hi ? 'सहायक केवल आपके रिकॉर्ड से जवाब देता है और कभी OTP या कार्ड नंबर नहीं माँगता।' : 'The assistant only answers from your records and never asks for an OTP or card number.'}</Alert>
      <Card>
        <CardBody>
          <AssistantChat locale={hi ? 'hi' : 'en'} suggestions={suggestions} />
        </CardBody>
      </Card>
    </div>
  );
}
