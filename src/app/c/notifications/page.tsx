import { formatDateTime, getLocale } from '@/i18n';
import { readDb } from '@/server/db';
import { requirePortal } from '@/server/portal';
import { customerNotifications } from '@/server/read/customer';
import { BarChart, ButtonLink, Card, CardBody, CardHeader, EmptyState, Icon, PageHeader, StatTile, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

export const generateMetadata = () => localTitle('Notifications', 'सूचनाएँ');

export default async function NotificationsPage() {
  const actor = await requirePortal('customer');
  const [locale, messages] = await Promise.all([getLocale(), customerNotifications(readDb(), actor)]);
  const hi = locale === 'hi';
  const channelNames: Record<string, string> = { app: hi ? 'ऐप' : 'In-app', sms: 'SMS', whatsapp: 'WhatsApp', email: hi ? 'ईमेल' : 'Email', voice: hi ? 'फ़ोन' : 'Phone', letter: hi ? 'पत्र' : 'Letter' };
  const unread = messages.filter((m) => m.channel === 'app' && !m.readAt).length;
  const byChannel = Object.entries(messages.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.channel]: (acc[m.channel] ?? 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1]);
  const latest = messages[0];
  return (
    <div className="pg">
      <PageHeader title={hi ? 'सूचनाएँ' : 'Notifications'} subtitle={hi ? 'हमने आपको हर माध्यम पर जो भेजा, एक जगह।' : 'Everything we have sent you on every channel, in one place.'} />
      {messages.length ? (
        <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
          <StatTile icon="inbox" label={hi ? 'कुल संदेश' : 'Messages'} value={messages.length} />
          <StatTile icon="bell" label={hi ? 'अपठित ऐप संदेश' : 'Unread in-app'} value={unread} tone={unread ? 'info' : undefined} />
          <StatTile icon="clock" label={hi ? 'सबसे हाल का' : 'Most recent'} value={formatDateTime(latest.sentAt, locale, 'short')} />
        </section>
      ) : null}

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
          {byChannel.length ? (
            <Card>
              <CardBody>
                <BarChart title={hi ? 'माध्यम के अनुसार संदेश' : 'Messages by channel'} locale={locale} headingLevel={3}
                  data={byChannel.map(([ch, n]) => ({ label: channelNames[ch] ?? ch, value: n }))} />
              </CardBody>
            </Card>
          ) : null}
          <Card tone="muted">
            <CardHeader title={hi ? 'संदेश कैसे मिलें' : 'Choose how we reach you'} icon="settings" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'अपनी पसंद का चैनल और सहमतियाँ प्रोफ़ाइल में बदलें।' : 'Change your preferred channel and consents in your profile.'}</p>
              <div><ButtonLink href="/c/profile" size="sm" variant="secondary" icon="user">{hi ? 'प्रोफ़ाइल खोलें' : 'Open profile'}</ButtonLink></div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="pg-actions">
              <Icon name="shield" size={18} className="cp-points__icon" />
              <span className="pg-small pg-muted">{hi ? 'हम OTP, PIN या कार्ड नंबर कभी नहीं माँगते।' : 'We never ask for an OTP, PIN or card number.'}</span>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
