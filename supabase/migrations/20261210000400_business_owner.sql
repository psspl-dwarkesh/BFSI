begin;

-- A named business owner for every rule, limit, template and model. The author writes a version and the approver
-- signs it off, but neither is accountable for what the rule does to customers and money. The business owner is that
-- person: a named staff user who answers for the decision. It is set when a version is drafted (it defaults to the
-- current version's owner) and changes only through a new drafted version, so maker-checker covers it.

alter table insure.config_items add column if not exists business_owner_id uuid references insure.users(id);
alter table insure.models add column if not exists business_owner_id uuid references insure.users(id);

create index if not exists config_items_business_owner on insure.config_items(business_owner_id);
create index if not exists models_business_owner on insure.models(business_owner_id);

-- Existing rows get a sensible owner by area. Only empty values are filled; nothing already set is touched, and no
-- other column changes. The accountable person is a business role, not the technical author or approver.
--   renewals thresholds, offers, cadences, renewal rule sets and renewal messages: renewal operations
--   grievance messages: the grievance officer
--   everything else (claims thresholds, clocks, checklists, authority, claim and partner messages): the claims manager
update insure.config_items ci
   set business_owner_id = o.id
  from insure.users o
 where ci.business_owner_id is null
   and o.persona = case
     when ci.kind in ('offer', 'cadence') or ci.key like 'renewal%' then 'ops-renewal'
     when ci.kind = 'template' and ci.key like 'grievance.%' then 'ops-grievance'
     else 'ops-manager'
   end;

update insure.models m
   set business_owner_id = o.id
  from insure.users o
 where m.business_owner_id is null
   and o.persona = case
     when m.model_key like 'renewal%' then 'ops-renewal'
     when m.model_key like 'fraud%' then 'ops-fraud'
     else 'ops-manager'
   end;

commit;
