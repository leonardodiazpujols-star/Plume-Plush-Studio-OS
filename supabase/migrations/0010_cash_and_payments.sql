-- Plume & Plush Studio OS: cash flow per account, GCC accounts, yearly archive for artist payments.
-- Safe to run more than once. Account numbers are NOT stored here: they live in Settings > Company.

-- 1) One Revolut account per currency (GBP, EUR) and one Mashreq account per GCC currency
update public.bank_accounts set label = 'Revolut EUR', bank_name = 'Revolut'
  where currency = 'EUR' and label = '[Second account]';

insert into public.bank_accounts (label, currency, bank_name, details)
select 'Mashreq ' || c, c, 'Mashreq', '[Add account details in Settings]'
from unnest(array['AED','SAR','KWD','QAR','BHD','OMR']) c
where not exists (select 1 from public.bank_accounts b where b.currency = c);

-- 2) Years of artist payments that are archived (hidden from the everyday list, never deleted)
create table if not exists public.payment_archive_years (
  year        int primary key check (year between 2020 and 2100),
  archived_at timestamptz not null default now(),
  archived_by uuid default auth.uid()
);
alter table public.payment_archive_years enable row level security;
drop policy if exists pay_archive_read on public.payment_archive_years;
create policy pay_archive_read on public.payment_archive_years for select to authenticated
  using ((select public.can_view('payments')));
drop policy if exists pay_archive_insert on public.payment_archive_years;
create policy pay_archive_insert on public.payment_archive_years for insert to authenticated
  with check ((select public.can_edit('payments')));
drop policy if exists pay_archive_delete on public.payment_archive_years;
create policy pay_archive_delete on public.payment_archive_years for delete to authenticated
  using ((select public.can_edit('payments')));
grant select, insert, delete on public.payment_archive_years to authenticated;

create index if not exists artist_payments_paid_idx on public.artist_payments (paid_on);
