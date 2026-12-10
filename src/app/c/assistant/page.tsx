// C13 AI insights (chat): grounded Q&A over the customer's own records, with hand-off to a person. Same layout as the
// control console's AI insights. Answers come from a deterministic grounded responder; Claude only rephrases answers
// the records already support (§6.11).
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { localTitle } from '@/app/c/_components/page-title';
import { AssistantChat } from './AssistantChat';
import '@/app/_shell/ai-chat.css';

export const generateMetadata = () => localTitle('AI insights', 'AI इनसाइट्स');
export const dynamic = 'force-dynamic';

function initialsOf(name: string): string {
  const parts = name.replace(/^(Dr\.?|Mr\.?|Mrs\.?|Ms\.?)\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export default async function AssistantPage() {
  const actor = await requirePortal('customer');
  const locale = await getLocale();
  const suggestions = locale === 'hi'
    ? ['मेरे क्लेम की स्थिति क्या है?', 'मुझे कौन-से दस्तावेज़ चाहिए?', 'मेरा प्रीमियम क्यों बढ़ा?', 'मेरे पास कौन-सा कवर है?']
    : ['What is the status of my claim?', 'What documents do you need?', 'Why did my premium change?', 'What does my cover include?'];

  // The chat takes the whole page, as in the control console: its header carries the title, and the opening message
  // offers questions to start with.
  return <AssistantChat locale={locale} suggestions={suggestions} userInitials={initialsOf(actor.name)} />;
}
