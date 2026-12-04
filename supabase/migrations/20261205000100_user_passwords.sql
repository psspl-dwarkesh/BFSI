begin;

-- Password sign-in. Hashes live apart from insure.users so no query that lists people can ever return one.
create table if not exists insure.user_passwords (
  user_id uuid primary key references insure.users(id) on delete cascade,
  hash text not null,
  updated_at timestamptz not null default now()
);
alter table insure.user_passwords enable row level security;
revoke all on insure.user_passwords from public, anon, authenticated;

commit;
