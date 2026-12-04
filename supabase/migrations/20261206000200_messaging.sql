begin;

-- Outbound delivery and the inbound WhatsApp channel. Additive only.
--
-- insure.communications keeps one immutable row per channel attempt: the body, channel and recipient never change,
-- only the delivery state below (plus status and read_at). A fallback to the next channel (WhatsApp, then SMS, then
-- email) is a new row that points at the row it replaces through fallback_of and keeps its sent_at, so counters that
-- group by (template_key, sent_at) still see one send.
alter table insure.communications
  add column if not exists provider text,
  add column if not exists provider_message_id text,
  add column if not exists attempts integer not null default 0 check (attempts >= 0),
  add column if not exists next_attempt_at timestamptz,
  add column if not exists queued_at timestamptz not null default now(),
  add column if not exists last_error text,
  add column if not exists delivered_at timestamptz,
  add column if not exists fallback_of uuid references insure.communications(id);

-- The dispatcher claims due rows with `for update skip locked`; this index keeps that scan small.
create index if not exists communications_outbox on insure.communications(next_attempt_at nulls first, queued_at)
  where status = 'queued';
-- Delivery receipts find their row by the provider's message id.
create unique index if not exists communications_provider_message on insure.communications(provider, provider_message_id)
  where provider_message_id is not null;
create index if not exists communications_fallback_of on insure.communications(fallback_of) where fallback_of is not null;

-- WhatsApp conversation state per sender. The number itself is not stored: number_key is a SHA-256 of the digits.
create table if not exists insure.whatsapp_sessions (
  number_key text primary key,
  party_id uuid references insure.parties(id),
  user_id uuid references insure.users(id),
  state text not null default 'menu',
  data jsonb not null default '{}',
  last_inbound_at timestamptz,
  window_started_at timestamptz,
  window_count integer not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_sessions_party on insure.whatsapp_sessions(party_id, last_inbound_at desc);

-- Inbound message ids already handled, so a webhook retry is processed once.
create table if not exists insure.whatsapp_inbound (
  message_id text primary key,
  number_key text not null,
  party_id uuid references insure.parties(id),
  kind text not null default 'text',
  received_at timestamptz not null default now()
);
create index if not exists whatsapp_inbound_received on insure.whatsapp_inbound(received_at);

alter table insure.whatsapp_sessions enable row level security;
alter table insure.whatsapp_inbound enable row level security;
revoke all on insure.whatsapp_sessions from public, anon, authenticated;
revoke all on insure.whatsapp_inbound from public, anon, authenticated;

commit;
