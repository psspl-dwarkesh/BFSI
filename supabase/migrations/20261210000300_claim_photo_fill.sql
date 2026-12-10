begin;

-- Fill a claim from photos (C3 start a claim; §6.1, §6.2, §6.8). Additive only.
--
-- While starting a claim, a customer can add photos: of the hospital bill or discharge summary, read with the document
-- reader to fill the form, or of the vehicle damage, from which a vision model suggests damaged parts out of the form's
-- own panel list. The customer checks every value before submitting.
--
-- claim_photo_uploads holds each photo from the moment it is added until the claim is submitted. It is then attached
-- to the claim's documents through the normal upload path and its bytes are cleared. A photo never attached keeps no
-- content after a day (bytes, reading and read fields are cleared; the row stays for rate limits).
create table if not exists insure.claim_photo_uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references insure.users(id),
  purpose text not null check (purpose in ('health', 'motor')),
  file_name text not null,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes between 1 and 6000000),
  sha256 text not null,
  bytes bytea,
  scan_result text not null check (scan_result in ('clean', 'infected')),
  reading jsonb not null default '{}',      -- what the OCR engine read, reused when the photo is attached
  read_fields jsonb not null default '{}',  -- health: the form fields found on this photo, with confidences
  created_at timestamptz not null,
  expires_at timestamptz not null,
  claim_id uuid references insure.claims(id),
  document_id uuid references insure.claim_documents(id),
  attached_at timestamptz,
  check ((claim_id is null) = (document_id is null))
);
create index if not exists claim_photo_uploads_user on insure.claim_photo_uploads(user_id, created_at desc);
create index if not exists claim_photo_uploads_claim on insure.claim_photo_uploads(claim_id) where claim_id is not null;
create index if not exists claim_photo_uploads_expiry on insure.claim_photo_uploads(expires_at) where claim_id is null and bytes is not null;

-- One row per automated fill (rule 5): the engine or model and its version, the photos it used, its raw output, the
-- validated suggestion, and, once the claim is submitted, the claim, the photo documents and what the customer
-- confirmed and changed. Motor rows are written when the model answers and linked to the claim on submit; health
-- rows are written on submit, already linked.
create table if not exists insure.claim_photo_fills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references insure.users(id),
  kind text not null check (kind in ('health_document_read', 'motor_damage_suggestion')),
  engine text not null,
  model text,
  served_model text,
  status text not null check (status in ('suggested', 'unavailable')),
  unavailable_reason text,
  upload_ids uuid[] not null default '{}',
  photo_sha256 text[] not null default '{}',
  inputs jsonb not null default '{}',
  raw_output jsonb,
  suggestion jsonb not null default '{}',
  dropped jsonb not null default '[]',
  ms integer,
  created_at timestamptz not null,
  claim_id uuid references insure.claims(id),
  document_ids uuid[],
  confirmed jsonb,
  changes jsonb,
  confirmed_at timestamptz
);
create index if not exists claim_photo_fills_user on insure.claim_photo_fills(user_id, kind, created_at desc);
create index if not exists claim_photo_fills_claim on insure.claim_photo_fills(claim_id) where claim_id is not null;

-- What was suggested never changes and is never deleted. The one update allowed links an unlinked row to its claim.
create or replace function insure.guard_claim_photo_fill() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = 'P0001', message = 'claim_photo_fills is append-only';
  end if;
  if old.claim_id is not null
     or new.claim_id is null
     or (new.id, new.user_id, new.kind, new.engine, new.model, new.served_model, new.status, new.unavailable_reason, new.upload_ids,
         new.photo_sha256, new.inputs, new.raw_output, new.suggestion, new.dropped, new.ms, new.created_at)
        is distinct from
        (old.id, old.user_id, old.kind, old.engine, old.model, old.served_model, old.status, old.unavailable_reason, old.upload_ids,
         old.photo_sha256, old.inputs, old.raw_output, old.suggestion, old.dropped, old.ms, old.created_at) then
    raise exception using errcode = 'P0001', message = 'A photo fill is recorded once and linked to its claim once';
  end if;
  return new;
end;
$$;
drop trigger if exists claim_photo_fills_guard on insure.claim_photo_fills;
create trigger claim_photo_fills_guard before update or delete on insure.claim_photo_fills
  for each row execute function insure.guard_claim_photo_fill();

-- Private schema: nothing is exposed to PostgREST roles.
alter table insure.claim_photo_uploads enable row level security;
alter table insure.claim_photo_fills enable row level security;
revoke all on insure.claim_photo_uploads from public, anon, authenticated;
revoke all on insure.claim_photo_fills from public, anon, authenticated;
revoke all on function insure.guard_claim_photo_fill() from public, anon, authenticated;

commit;
