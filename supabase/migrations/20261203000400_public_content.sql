begin;

create table casefile.public_site (
  id boolean primary key default true check (id),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  updated_at timestamptz not null default now()
);
alter table casefile.public_site enable row level security;
revoke all on casefile.public_site from public, anon, authenticated;

insert into casefile.public_site(content) values ('{
  "brand":"Casefile",
  "signInLabel":"Sign in",
  "headline":"Every decision has a record.",
  "description":"Prepare a lending case and pass it to credit review. Each handoff records who moved the case and when.",
  "actionLabel":"Inspect the sample case",
  "sample":{
    "reference":"LC-1042",
    "notice":"Sample data",
    "name":"Tamarind Office Supply",
    "productLabel":"Product",
    "product":"Working capital",
    "amountLabel":"Request",
    "amountMinor":"180000000",
    "currency":"INR",
    "stageLabel":"Stage",
    "stage":"Ready for review",
    "nextActionLabel":"Next action",
    "nextAction":"Credit analyst claims the case."
  }
}'::jsonb);

create function public.casefile_public_site()
returns jsonb language sql stable security definer set search_path = '' as $$
  select content from casefile.public_site where id = true;
$$;
revoke all on function public.casefile_public_site() from public, anon, authenticated;
grant execute on function public.casefile_public_site() to anon, authenticated;

commit;
