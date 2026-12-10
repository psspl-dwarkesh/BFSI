begin;

-- Bringing people into the portal (A1 People): policyholder import batches with maker-checker, and numbering for
-- customers created in the portal. Additive only.
--
--   * A batch is staged by one person and approved or rejected by a different person (§5.3 four-eyes). The
--     database refuses a decision by the uploader, and a decided batch cannot change again.
--   * Batch rows keep the checked, normalised values (personal data: the same fields the party record holds) and
--     what approval will do and did. Rows are never deleted; their values never change after staging.

create sequence if not exists insure.party_no_seq start 50001;
create sequence if not exists insure.import_batch_no_seq start 1001;

create table if not exists insure.import_batches (
  id uuid primary key default gen_random_uuid(),
  batch_no text unique not null,
  kind text not null default 'policyholders' check (kind in ('policyholders')),
  file_name text not null check (char_length(file_name) between 1 and 200),
  file_format text not null check (file_format in ('xlsx', 'csv')),
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  file_bytes integer not null check (file_bytes > 0),
  row_count integer not null check (row_count >= 0),
  ready_count integer not null check (ready_count >= 0),
  error_count integer not null check (error_count >= 0),
  -- core: the core policy system was asked about every ready row; portal: it is not connected, the file was used
  core_source text not null check (core_source in ('core', 'portal')),
  core_system text,
  status text not null default 'pending_approval' check (status in ('pending_approval', 'approved', 'rejected', 'withdrawn')),
  uploaded_by uuid not null references insure.users(id),
  uploaded_at timestamptz not null,
  decided_by uuid references insure.users(id),
  decided_at timestamptz,
  decision_note text,
  result jsonb not null default '{}',
  check ((status = 'pending_approval') = (decided_by is null)),
  check (status = 'withdrawn' or decided_by is null or decided_by <> uploaded_by),
  check (status <> 'withdrawn' or decided_by = uploaded_by)
);
create index if not exists import_batches_status on insure.import_batches(status, uploaded_at desc);
create index if not exists import_batches_file on insure.import_batches(file_sha256);

create table if not exists insure.import_batch_rows (
  batch_id uuid not null references insure.import_batches(id),
  row_no integer not null check (row_no > 0),
  -- the name and policy number as typed, so a row that could not be read still says whose it is
  label jsonb not null default '{}',
  data jsonb,
  errors jsonb not null default '[]',
  warnings jsonb not null default '[]',
  plan jsonb,
  core jsonb not null default '{}',
  outcome jsonb,
  primary key (batch_id, row_no)
);

create or replace function insure.guard_import_batch() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = 'P0001', message = 'Import batches are kept: withdraw or reject instead';
  end if;
  if old.status <> 'pending_approval' then
    raise exception using errcode = 'P0001', message = 'This import batch has already been decided';
  end if;
  if new.uploaded_by is distinct from old.uploaded_by or new.file_sha256 is distinct from old.file_sha256
     or new.batch_no is distinct from old.batch_no or new.uploaded_at is distinct from old.uploaded_at then
    raise exception using errcode = 'P0001', message = 'Who staged an import batch, and from which file, cannot change';
  end if;
  return new;
end;
$$;
drop trigger if exists import_batches_guard on insure.import_batches;
create trigger import_batches_guard before update or delete on insure.import_batches for each row execute function insure.guard_import_batch();

create or replace function insure.guard_import_row() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = 'P0001', message = 'Import rows are kept';
  end if;
  if new.data is distinct from old.data or new.label is distinct from old.label or new.errors is distinct from old.errors or new.plan is distinct from old.plan
     or new.core is distinct from old.core or new.warnings is distinct from old.warnings then
    raise exception using errcode = 'P0001', message = 'A staged import row cannot change';
  end if;
  if old.outcome is not null then
    raise exception using errcode = 'P0001', message = 'An import row outcome is recorded once';
  end if;
  return new;
end;
$$;
drop trigger if exists import_rows_guard on insure.import_batch_rows;
create trigger import_rows_guard before update or delete on insure.import_batch_rows for each row execute function insure.guard_import_row();

alter table insure.import_batches enable row level security;
alter table insure.import_batch_rows enable row level security;
revoke all on insure.import_batches, insure.import_batch_rows from public, anon, authenticated;
revoke all on sequence insure.party_no_seq, insure.import_batch_no_seq from public, anon, authenticated;

commit;
