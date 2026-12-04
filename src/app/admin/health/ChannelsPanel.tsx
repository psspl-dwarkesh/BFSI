// "Messaging channels" panel on the health page: provider state per channel, last 24 hours of outbound messages
// and the outbox. Server component; shows configured or not, never any key, token, number or sender address.
import { formatDateTime } from '@/i18n';
import { Alert, Card, CardBody, CardHeader, DataTable, KeyValueList, StatusChip, type DataTableColumn, type IconName } from '@/ui';
import type { ChannelHealth, MessagingHealth } from './channels';

const CHANNEL: Record<ChannelHealth['channel'], { label: string; icon: IconName }> = {
  whatsapp: { label: 'WhatsApp', icon: 'whatsapp' },
  sms: { label: 'SMS', icon: 'smartphone' },
  email: { label: 'Email', icon: 'mail' },
};

function state(c: ChannelHealth) {
  if (!c.configured) return <StatusChip tone="neutral" size="sm">Not configured</StatusChip>;
  if (c.paused) return <StatusChip tone="warning" size="sm">Paused</StatusChip>;
  return <StatusChip tone="good" size="sm">Configured</StatusChip>;
}

function extras(c: ChannelHealth): string {
  const parts: string[] = [];
  if (c.inbound !== null) parts.push(c.inbound ? 'inbound on' : 'inbound off');
  parts.push(c.receipts ? 'receipts on' : 'receipts off');
  return parts.join(', ');
}

export function ChannelsPanel({ data }: { data: MessagingHealth }) {
  const anyConfigured = data.channels.some((c) => c.configured);
  const columns: DataTableColumn<ChannelHealth>[] = [
    { key: 'channel', header: 'Channel', rowHeader: true, render: (c) => <strong>{CHANNEL[c.channel].label}</strong> },
    { key: 'provider', header: 'Provider', hideBelow: 'md', render: (c) => (c.provider ? <span>{c.provider}<span className="pg-small pg-muted"> · {extras(c)}</span></span> : <span className="pg-muted">None</span>) },
    { key: 'state', header: 'State', render: state },
    { key: 'sent', header: 'Sent', align: 'end', render: (c) => <span className="pg-num">{c.sent}</span> },
    { key: 'delivered', header: 'Delivered', align: 'end', render: (c) => <span className="pg-num">{c.delivered}</span> },
    { key: 'failed', header: 'Failed', align: 'end', render: (c) => <span className="pg-num">{c.failed}</span> },
    { key: 'queued', header: 'Queued', align: 'end', hideBelow: 'md', render: (c) => <span className="pg-num">{c.queued}</span> },
  ];
  return (
    <Card>
      <CardHeader title="Messaging channels" subtitle="Delivery providers, outbound messages in the last 24 hours and the outbox. Every message also stays in the customer's in-app notifications." icon="send" />
      <CardBody className="pg-stack">
        {data.migrationPending ? (
          <Alert tone="warning" icon="alert" title="Delivery is waiting for a database update">
            Apply migration 20261206000200_messaging.sql. Until then external messages stay queued and nothing is sent.
          </Alert>
        ) : null}
        {!anyConfigured && !data.migrationPending ? (
          <Alert tone="info" icon="info" title="No delivery provider is configured">
            WhatsApp, SMS and email messages are recorded as failed with the reason, and customers still see them in the app.
          </Alert>
        ) : null}
        <DataTable caption="Messaging channels, last 24 hours" captionHidden rowKey={(c) => c.channel} rows={data.channels} columns={columns} />
        <KeyValueList
          items={[
            { label: 'Outbox depth', value: <span className="pg-num">{data.queueDepth}</span>, hint: data.waiting ? `${data.waiting} waiting for a retry or quiet hours` : undefined },
            { label: 'Oldest queued', value: data.oldestQueuedAt ? formatDateTime(data.oldestQueuedAt) : 'Nothing queued' },
            { label: 'Inbound WhatsApp (24 hours)', value: data.inbound24h === null ? 'Not available' : <span className="pg-num">{data.inbound24h}</span> },
            { label: 'Delivery allowlist', value: data.allowlist ? 'On: only listed recipients get messages' : 'Off' },
            { label: 'Public link address', value: data.publicUrl ? 'Set' : 'Not set: links use the address the request came in on' },
          ]}
        />
      </CardBody>
    </Card>
  );
}
