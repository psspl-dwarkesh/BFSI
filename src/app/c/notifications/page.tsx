import { formatDateTime, getLocale } from '@/i18n';
import { readDb } from '@/server/db';
import { requirePortal } from '@/server/portal';
import { customerNotifications } from '@/server/read/customer';
import { ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { MarkRead } from './MarkRead';

export const generateMetadata = () => localTitle('Notifications', 'सूचनाएँ');

export default async function NotificationsPage() {
  const actor = await requirePortal('customer');
  const [locale, messages] = await Promise.all([getLocale(), customerNotifications(readDb(), actor)]);
  const hi = locale === 'hi';
  const unread = messages.filter((m) => m.channel === 'app' && !m.readAt).length;
  const channelNames: Record<string, string> = { app: hi ? 'ऐप' : 'In-app', sms: 'SMS', whatsapp: 'WhatsApp', email: hi ? 'ईमेल' : 'Email', voice: hi ? 'फ़ोन' : 'Phone', letter: hi ? 'पत्र' : 'Letter' };
  return (
    <div className="pg">
      <MarkRead unread={unread} />
      <PageHeader title={hi ? 'सूचनाएँ' : 'Notifications'} subtitle={hi ? 'हमने आपको हर माध्यम पर जो भेजा, एक जगह।' : 'Everything we have sent you on every channel, in one place.'} />
      <div className="cp-cols">
        {messages.length ? (
          <ul className="pg-list" role="list">
            {messages.map((message) => <li key={message.id}>
              <Card className={message.channel === 'app' && !message.readAt ? 'cp-msg--unread' : undefined}><CardBody className="cp-msg">
                <div className="pg-cluster pg-cluster--between">
                  <h2 className="pg-section-title">{message.subject ?? message.recordRef ?? (hi ? 'सूचना' : 'Notification')}</h2>
                  <StatusChip tone="neutral" size="sm" icon={false}>{channelNames[message.channel] ?? message.channel}</StatusChip>
                </div>
                <p>{message.body}</p>
                <time dateTime={new Date(message.sentAt).toISOString()} className="pg-muted pg-small">{formatDateTime(message.sentAt, locale)}</time>
              </CardBody></Card>
            </li>)}
          </ul>
        ) : <EmptyState title={hi ? 'कोई सूचना नहीं' : 'No notifications'} body={hi ? 'क्लेम और रिन्यूअल के अपडेट यहाँ दिखेंगे।' : 'Updates on claims and renewals will show here.'} icon="bell" />}

        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'संदेश कैसे मिलें' : 'Choose how we reach you'} icon="settings" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'अपनी पसंद का चैनल और सहमतियाँ प्रोफ़ाइल में बदलें।' : 'Change your preferred channel and consents in your profile.'}</p>
              <div><ButtonLink href="/c/profile" size="sm" variant="secondary" icon="user">{hi ? 'प्रोफ़ाइल खोलें' : 'Open profile'}</ButtonLink></div>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
