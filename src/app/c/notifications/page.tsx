import { formatDateTime, getLocale } from '@/i18n';
import { readDb } from '@/server/db';
import { requirePortal } from '@/server/portal';
import { customerNotifications } from '@/server/read/customer';
import { Card, CardBody, EmptyState, PageHeader, StatusChip } from '@/ui';

export default async function NotificationsPage() {
  const actor = await requirePortal('customer');
  const [locale, messages] = await Promise.all([getLocale(), customerNotifications(readDb(), actor)]);
  const hi = locale === 'hi';
  const channelNames: Record<string, string> = { app: hi ? 'ऐप' : 'In-app', sms: 'SMS', whatsapp: 'WhatsApp', email: hi ? 'ईमेल' : 'Email', voice: hi ? 'फ़ोन' : 'Phone', letter: hi ? 'पत्र' : 'Letter' };
  return (
    <div className="pg">
      <PageHeader title={hi ? 'सूचनाएँ' : 'Notifications'} />
      {messages.length ? (
        <ul className="pg-list" role="list">
          {messages.map((message) => <li key={message.id}>
            <Card><CardBody className="pg-stack pg-stack--tight">
              <div className="pg-cluster pg-cluster--between">
                <h2 className="pg-section-title">{message.subject ?? message.recordRef ?? (hi ? 'सूचना' : 'Notification')}</h2>
                <StatusChip tone="neutral" size="sm" icon={false}>{channelNames[message.channel]}</StatusChip>
              </div>
              <p>{message.body}</p>
              <time dateTime={new Date(message.sentAt).toISOString()} className="pg-muted">{formatDateTime(message.sentAt, locale)}</time>
            </CardBody></Card>
          </li>)}
        </ul>
      ) : <EmptyState title={hi ? 'कोई सूचना नहीं' : 'No notifications'} icon="bell" />}
    </div>
  );
}
