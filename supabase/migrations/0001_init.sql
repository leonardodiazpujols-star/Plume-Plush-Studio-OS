-- Plume & Plush Studio OS: initial schema
-- Run in Supabase SQL editor or with `supabase db push`.

create extension if not exists "pgcrypto";

-------------------------------------------------------------------------------
-- 1. Users, roles and permissions
-------------------------------------------------------------------------------
-- Areas: dashboard, pipeline, planning, clients, artists, docs, payments, reports, settings
-- Levels: none | view | edit
-- Flags:  bank, margin, send, paid, del, export, users

create table public.role_presets (
  key          text primary key,
  label        text not null,
  description  text not null,
  advice       text not null default '',
  areas        jsonb not null,
  flags        jsonb not null,
  sort         int not null default 0
);

insert into public.role_presets (key, label, description, advice, areas, flags, sort) values
('super', 'Super admin', 'Everything, including users and bank details.',
 'Keep this to the owners.',
 '{"dashboard":"edit","pipeline":"edit","planning":"edit","clients":"edit","artists":"edit","docs":"edit","payments":"edit","reports":"edit","settings":"edit"}',
 '{"bank":true,"margin":true,"send":true,"paid":true,"del":true,"export":true,"users":true}', 1),
('ops', 'Operations', 'Runs jobs end to end, but not the money side.',
 'Can quote and send, but not mark invoices paid or see artist bank details. Settings stay locked.',
 '{"dashboard":"view","pipeline":"edit","planning":"edit","clients":"edit","artists":"edit","docs":"edit","payments":"view","reports":"view","settings":"none"}',
 '{"bank":false,"margin":true,"send":true,"paid":false,"del":false,"export":false,"users":false}', 2),
('coord', 'Event coordinator', 'Books artists and runs the day.',
 'Hide prices, margins and invoices. Set an end date for freelancers.',
 '{"dashboard":"view","pipeline":"view","planning":"edit","clients":"view","artists":"edit","docs":"none","payments":"none","reports":"none","settings":"none"}',
 '{"bank":false,"margin":false,"send":false,"paid":false,"del":false,"export":false,"users":false}', 3),
('finance', 'Finance', 'Bookkeeper or accountant.',
 'Full access to invoices, payments and exports, but no deleting. For an outside accountant, set an end date and turn off Send.',
 '{"dashboard":"view","pipeline":"view","planning":"none","clients":"view","artists":"view","docs":"edit","payments":"edit","reports":"view","settings":"none"}',
 '{"bank":true,"margin":true,"send":true,"paid":true,"del":false,"export":true,"users":false}', 4),
('viewer', 'View only', 'Sees work in progress, changes nothing.',
 'Good for an assistant, intern or partner. No artist payments, bank details or margins.',
 '{"dashboard":"view","pipeline":"view","planning":"view","clients":"view","artists":"view","docs":"view","payments":"none","reports":"view","settings":"none"}',
 '{"bank":false,"margin":false,"send":false,"paid":false,"del":false,"export":false,"users":false}', 5);

create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  email           text not null unique,
  full_name       text not null default '',
  role_key        text references public.role_presets(key),   -- null = custom
  is_super_admin  boolean not null default false,
  areas           jsonb not null default '{}'::jsonb,
  flags           jsonb not null default '{}'::jsonb,
  access_ends     date,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz
);

-- Emails that become super admin automatically on first sign-in.
create table public.super_admin_emails (email text primary key);
-- EDIT THESE before running (or insert later):
insert into public.super_admin_emails (email) values
  ('leo@REPLACE-ME.com'),
  ('anna@REPLACE-ME.com');

-- Current user's effective permissions
create or replace function public.me_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.active and (p.access_ends is null or p.access_ends >= current_date)
    from profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from profiles where id = auth.uid()), false)
         and public.me_active();
$$;

create or replace function public.area_level(area text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when not public.me_active() then 'none'
    when public.is_super_admin() then 'edit'
    else coalesce((select areas->>area from profiles where id = auth.uid()), 'none')
  end;
$$;

create or replace function public.can_view(area text) returns boolean
language sql stable as $$ select public.area_level(area) in ('view','edit'); $$;

create or replace function public.can_edit(area text) returns boolean
language sql stable as $$ select public.area_level(area) = 'edit'; $$;

create or replace function public.has_flag(flag text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when not public.me_active() then false
    when public.is_super_admin() then true
    else coalesce((select (flags->>flag)::boolean from profiles where id = auth.uid()), false)
  end;
$$;

-- New auth user -> profile (invite-only; invites are sent by the app's server)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  preset role_presets%rowtype;
  wanted text := coalesce(new.raw_user_meta_data->>'role_key', 'viewer');
  is_sa boolean := exists (select 1 from super_admin_emails where lower(email) = lower(new.email));
begin
  if is_sa then wanted := 'super'; end if;
  select * into preset from role_presets where key = wanted;
  insert into profiles (id, email, full_name, role_key, is_super_admin, areas, flags, access_ends)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    preset.key,
    is_sa,
    coalesce(new.raw_user_meta_data->'areas', preset.areas),
    coalesce(new.raw_user_meta_data->'flags', preset.flags),
    nullif(new.raw_user_meta_data->>'access_ends', '')::date
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Never leave the system without a super admin
create or replace function public.keep_one_super_admin() returns trigger
language plpgsql as $$
begin
  if (tg_op = 'DELETE' and old.is_super_admin)
     or (tg_op = 'UPDATE' and old.is_super_admin and (not new.is_super_admin or not new.active)) then
    if (select count(*) from profiles where is_super_admin and active and id <> old.id) = 0 then
      raise exception 'There must always be at least one active super admin';
    end if;
  end if;
  return coalesce(new, old);
end $$;

create trigger profiles_keep_super before update or delete on public.profiles
  for each row execute function public.keep_one_super_admin();

-------------------------------------------------------------------------------
-- 2. Company settings: entities, bank accounts, numbering
-------------------------------------------------------------------------------
create table public.business_entities (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,               -- e.g. "Plume & Plush UK"
  short_code  text not null unique,        -- e.g. "PP UK"
  address     text not null default '',
  company_no  text,
  vat_no      text,
  vat_registered boolean not null default false,
  created_at  timestamptz not null default now()
);
insert into public.business_entities (name, short_code) values ('Plume & Plush UK', 'PP UK');

create table public.bank_accounts (
  id           uuid primary key default gen_random_uuid(),
  entity_id    uuid references public.business_entities(id),
  label        text not null,              -- shown in the dropdown
  currency     char(3) not null,
  bank_name    text not null default '',
  account_name text not null default '',
  details      text not null default '',   -- block printed on the PDF (sort code, IBAN, SWIFT...)
  is_default   boolean not null default false,
  archived     boolean not null default false
);
insert into public.bank_accounts (entity_id, label, currency, bank_name, details, is_default)
select id, 'Revolut GBP', 'GBP', 'Revolut', '[Add account details in Settings]', true from public.business_entities where short_code = 'PP UK';
insert into public.bank_accounts (entity_id, label, currency, bank_name, details)
select id, '[Second account]', 'EUR', '[Bank name]', '[Add account details in Settings]' from public.business_entities where short_code = 'PP UK';

-- Numbering. Default guess from existing docs: YY + 4-digit running number (quote 250260, invoice 260314).
create table public.numbering (
  doc_type    text primary key check (doc_type in ('quote','invoice','credit_note')),
  pattern     text not null default '{YY}{SEQ4}',
  next_seq    int not null default 1,
  seq_year    int                                  -- reset counter when the year changes (null = never reset)
);
insert into public.numbering (doc_type, pattern, next_seq) values
  ('quote', '{YY}{SEQ4}', 261), ('invoice', '{YY}{SEQ4}', 315), ('credit_note', 'CN{YY}{SEQ4}', 1);

create or replace function public.next_document_number(p_type text) returns text
language plpgsql security definer set search_path = public as $$
declare n numbering%rowtype; yy text := to_char(current_date, 'YY');
begin
  select * into n from numbering where doc_type = p_type for update;
  update numbering set next_seq = next_seq + 1 where doc_type = p_type;
  return replace(replace(n.pattern, '{YY}', yy), '{SEQ4}', lpad(n.next_seq::text, 4, '0'));
end $$;

create table public.app_settings (
  key   text primary key,
  value jsonb not null
);
insert into public.app_settings values
  ('base_currency', '"GBP"'),
  ('vat_threshold_gbp', '90000'),
  ('vat_warning_gbp', '75000'),
  ('min_margin_pct', '30'),
  ('alerts', '{"quote_no_reply_days":5,"event_no_artist_days":7,"compliance_open_days":3,"payment_overdue":true}');

-------------------------------------------------------------------------------
-- 3. Clients: Group > Brand > Billing entity > Contacts
-------------------------------------------------------------------------------
create table public.client_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,              -- LVMH, Kering...
  notes text not null default ''
);
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.client_groups(id),
  name text not null unique,              -- Louis Vuitton
  notes text not null default ''
);
create table public.billing_entities (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id),
  name text not null,                      -- LV UK, LV Dubai
  legal_name text not null default '',
  address text not null default '',
  country char(2),
  vat_no text,
  currency char(3) not null default 'GBP',
  uk_vat_taxable boolean not null default true, -- counts toward the UK VAT watch
  po_required boolean not null default false,
  supplier_registered boolean not null default false,
  supplier_portal text,
  required_docs text not null default '',
  payment_terms_days int not null default 30,
  aliases text[] not null default '{}',     -- old spellings from the spreadsheet
  unique (brand_id, name)
);
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  billing_entity_id uuid references public.billing_entities(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  name text not null,
  role text, email text, phone text,
  is_billing boolean not null default false
);

-------------------------------------------------------------------------------
-- 4. Artists
-------------------------------------------------------------------------------
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, sort int not null default 0
);
insert into public.skills (name, sort) values
  ('Calligraphy',1),('Engraving',2),('Embroidery',3),('Live illustration',4),('Kintsugi',5),('Painting',6);

create table public.artists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text, country char(2),
  willing_to_travel boolean not null default false,
  languages text[] not null default '{}',
  skills uuid[] not null default '{}',
  hourly_rate numeric(10,2), rate_currency char(3) not null default 'GBP',
  agreement_signed boolean not null default false,
  self_billing_agreed boolean not null default false,
  email text, phone text, instagram text, portfolio_url text,
  notes text not null default '',
  active boolean not null default true
);

-- Bank details live apart, readable only with the "bank" flag; every read is logged by the app.
create table public.artist_bank_details (
  artist_id uuid primary key references public.artists(id) on delete cascade,
  account_name text, bank_name text, sort_code text, account_no text, iban text, swift text,
  updated_at timestamptz not null default now()
);
create table public.bank_detail_access_log (
  id bigserial primary key,
  artist_id uuid not null references public.artists(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  action text not null check (action in ('view','edit')),
  at timestamptz not null default now()
);

create table public.artist_documents (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists(id) on delete cascade,
  kind text not null check (kind in ('public_liability','agreement','pat_test','work_permit','other')),
  file_path text,               -- Supabase Storage path
  expires_on date,
  notes text not null default ''
);

-------------------------------------------------------------------------------
-- 5. Pipeline: jobs and bookings
-------------------------------------------------------------------------------
create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  name text not null, color text not null default '#A77D8B',
  sort int not null, is_side_lane boolean not null default false
);
insert into public.pipeline_stages (name, sort, is_side_lane) values
  ('Request',1,false),('Quote sent',2,false),('Accepted, artist to book',3,false),
  ('Artist booked',4,false),('Event done',5,false),('Invoice to create',6,false),
  ('Invoice sent',7,false),('To chase',8,false),('Paid',9,false),
  ('Rejected',10,true),('Cancelled',11,true),('Postponed',12,true);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid references public.business_entities(id),
  billing_entity_id uuid references public.billing_entities(id),
  stage_id uuid references public.pipeline_stages(id),
  stage_sort numeric not null default 0,      -- order within a Kanban column
  title text not null,
  po_number text,
  event_month date,
  owner_id uuid references public.profiles(id),
  notes text not null default '',
  created_at timestamptz not null default now(),
  stage_changed_at timestamptz not null default now()
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  venue text, city text,
  starts_at timestamptz, ends_at timestamptz,
  hours numeric(6,2),
  artist_id uuid references public.artists(id),
  skill_id uuid references public.skills(id),
  artist_rate numeric(10,2), artist_currency char(3) default 'GBP',
  travel_fees numeric(10,2) default 0,
  chk_pl_ra boolean not null default false,
  chk_pat boolean not null default false,
  chk_poc_sent boolean not null default false,
  chk_guidelines_sent boolean not null default false,
  chk_test boolean not null default false,
  notes text not null default ''
);

-------------------------------------------------------------------------------
-- 6. Quotes, invoices, credit notes
-------------------------------------------------------------------------------
create table public.fx_rates (
  rate_date date not null, base char(3) not null, quote char(3) not null,
  rate numeric(18,8) not null,
  primary key (rate_date, base, quote)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  doc_type text not null check (doc_type in ('quote','invoice','credit_note')),
  number text unique,
  job_id uuid references public.jobs(id),
  entity_id uuid references public.business_entities(id),
  billing_entity_id uuid references public.billing_entities(id),
  bank_account_id uuid references public.bank_accounts(id),
  related_document_id uuid references public.documents(id),  -- invoice <- quote, credit note <- invoice
  issue_date date not null default current_date,
  valid_until date,                -- quotes
  pay_by date,                     -- invoices
  currency char(3) not null default 'GBP',
  fx_rate_to_base numeric(18,8),   -- locked on issue date: document amount x this = GBP
  vat_applies boolean not null default false,
  vat_rate numeric(5,2) not null default 20,
  deposit_pct numeric(5,2),
  stage_label text,                -- e.g. "50% remaining payment"
  po_number text,
  cancellation_terms text not null default '',
  notes text not null default '',
  status text not null default 'draft'
    check (status in ('draft','sent','accepted','rejected','expired','paid','part_paid','overdue','void')),
  sent_at timestamptz, paid_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.document_lines (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  sort int not null default 0,
  description text not null,
  quantity numeric(10,2) not null default 1,
  unit_price numeric(12,2) not null,
  unit_cost numeric(12,2),         -- artist/other cost, for margin (needs "margin" flag to see)
  is_admin_fee boolean not null default false
);

create table public.rate_card (
  id uuid primary key default gen_random_uuid(),
  label text not null,             -- "Calligraphy per hour", "Short notice (<72h)", "Admin fee"
  skill_id uuid references public.skills(id),
  unit text not null default 'hour',
  price numeric(12,2) not null, currency char(3) not null default 'GBP',
  sort int not null default 0
);

-------------------------------------------------------------------------------
-- 7. Artist payments
-------------------------------------------------------------------------------
create table public.artist_payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings(id) on delete set null,
  artist_id uuid not null references public.artists(id),
  amount numeric(12,2) not null, currency char(3) not null default 'GBP',
  payment_month date,
  artist_invoice_ref text,
  paid_on date,
  problem boolean not null default false,
  notes text not null default ''
);

-------------------------------------------------------------------------------
-- 8. Audit trail
-------------------------------------------------------------------------------
create table public.audit_log (
  id bigserial primary key,
  table_name text not null, row_id text, action text not null,
  changed_by uuid default auth.uid(),
  changed_at timestamptz not null default now(),
  old_data jsonb, new_data jsonb
);

create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (table_name, row_id, action, old_data, new_data)
  values (tg_table_name,
          case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id',
          tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','business_entities','bank_accounts','numbering','app_settings',
    'client_groups','brands','billing_entities','contacts','artists','artist_bank_details','artist_documents',
    'pipeline_stages','jobs','bookings','documents','document_lines','rate_card','artist_payments']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function public.audit()', t);
  end loop;
end $$;

-------------------------------------------------------------------------------
-- 9. Row level security: each table belongs to an area
-------------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in select * from (values
    ('business_entities','settings'),('bank_accounts','docs'),('numbering','settings'),('app_settings','settings'),
    ('client_groups','clients'),('brands','clients'),('billing_entities','clients'),('contacts','clients'),
    ('skills','artists'),('artists','artists'),('artist_documents','artists'),
    ('pipeline_stages','pipeline'),('jobs','pipeline'),('bookings','planning'),
    ('fx_rates','dashboard'),('documents','docs'),('document_lines','docs'),('rate_card','docs'),
    ('artist_payments','payments')
  ) as x(tbl, area)
  loop
    execute format('alter table public.%I enable row level security', r.tbl);
    execute format('create policy %I on public.%I for select to authenticated using (public.me_active())',
                   r.tbl || '_read', r.tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_edit(%L))',
                   r.tbl || '_insert', r.tbl, r.area);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_edit(%L))',
                   r.tbl || '_update', r.tbl, r.area);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_edit(%L) and public.has_flag(''del''))',
                   r.tbl || '_delete', r.tbl, r.area);
  end loop;
end $$;
-- Note: reads are allowed to any active user at table level so that cross-area lookups
-- (e.g. a client name on a booking) work; the app hides whole areas by permission and the
-- sensitive data below is locked down in the database itself.

-- Tighter reads for money and sensitive tables
drop policy documents_read on public.documents;
create policy documents_read on public.documents for select to authenticated using (public.can_view('docs'));
drop policy document_lines_read on public.document_lines;
create policy document_lines_read on public.document_lines for select to authenticated using (public.can_view('docs'));
drop policy artist_payments_read on public.artist_payments;
create policy artist_payments_read on public.artist_payments for select to authenticated using (public.can_view('payments'));
drop policy bank_accounts_read on public.bank_accounts;
create policy bank_accounts_read on public.bank_accounts for select to authenticated using (public.can_view('docs') or public.can_view('settings'));

alter table public.artist_bank_details enable row level security;
create policy abd_all on public.artist_bank_details for all to authenticated
  using (public.has_flag('bank')) with check (public.has_flag('bank') and public.can_edit('payments'));

alter table public.bank_detail_access_log enable row level security;
create policy bdal_insert on public.bank_detail_access_log for insert to authenticated with check (public.has_flag('bank'));
create policy bdal_read on public.bank_detail_access_log for select to authenticated using (public.is_super_admin());

alter table public.role_presets enable row level security;
create policy rp_read on public.role_presets for select to authenticated using (true);
create policy rp_write on public.role_presets for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

alter table public.profiles enable row level security;
create policy profiles_read on public.profiles for select to authenticated using (public.me_active());
create policy profiles_admin on public.profiles for update to authenticated
  using (public.has_flag('users')) with check (public.has_flag('users'));
create policy profiles_admin_delete on public.profiles for delete to authenticated using (public.has_flag('users'));

alter table public.super_admin_emails enable row level security;
create policy sae on public.super_admin_emails for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

alter table public.audit_log enable row level security;
create policy audit_read on public.audit_log for select to authenticated using (public.is_super_admin());

-- Only users with the "users" flag may grant super admin or "users"; enforce in DB
create or replace function public.guard_profile_changes() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.is_super_admin <> old.is_super_admin then
      raise exception 'Only a super admin can change super admin status';
    end if;
    if new.id = auth.uid() and (new.areas <> old.areas or new.flags <> old.flags) then
      raise exception 'You cannot change your own access';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_changes();

-------------------------------------------------------------------------------
-- 10. Useful views
-------------------------------------------------------------------------------
-- UK VAT watch: rolling 12 months of UK-taxable invoiced revenue in base currency
create or replace view public.vat_watch with (security_invoker = true) as
select
  coalesce(sum(l.quantity * l.unit_price * coalesce(d.fx_rate_to_base, 1)), 0)::numeric(14,2) as rolling_12m_gbp,
  (select (value)::numeric from app_settings where key = 'vat_threshold_gbp') as threshold_gbp,
  (select (value)::numeric from app_settings where key = 'vat_warning_gbp') as warning_gbp
from documents d
join document_lines l on l.document_id = d.id
join billing_entities be on be.id = d.billing_entity_id
where d.doc_type = 'invoice'
  and d.status not in ('draft','void')
  and be.uk_vat_taxable
  and d.issue_date > current_date - interval '12 months';
