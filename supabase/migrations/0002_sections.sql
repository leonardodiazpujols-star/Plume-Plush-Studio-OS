-- Plume & Plush Studio OS: additions for Pipeline, Planning, Documents, Payments, Reports
-- Safe to run once, after 0001_init.sql.

-- Jobs: an estimated value for the pipeline card
alter table public.jobs add column if not exists est_value numeric(12,2);
alter table public.jobs add column if not exists est_currency char(3) not null default 'GBP';
alter table public.jobs add column if not exists archived boolean not null default false;

-- Artists: day rate
alter table public.artists add column if not exists day_rate numeric(10,2);

-- Documents: title, attention, payments received
alter table public.documents add column if not exists title text not null default '';
alter table public.documents add column if not exists attention text not null default '';
alter table public.documents add column if not exists client_reference text not null default '';
alter table public.documents add column if not exists amount_paid numeric(12,2) not null default 0;

-- Bookings: the fee we pay the artist is artist_rate (total for the booking) + travel_fees
comment on column public.bookings.artist_rate is 'Total artist fee for this booking (not hourly)';

-- One payment per booking, created and kept in step automatically
alter table public.artist_payments add column if not exists auto boolean not null default true;
create unique index if not exists artist_payments_booking_uq on public.artist_payments(booking_id) where booking_id is not null;

create or replace function public.sync_artist_payment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.artist_id is null or coalesce(new.artist_rate, 0) + coalesce(new.travel_fees, 0) = 0 then
    delete from artist_payments where booking_id = new.id and auto and paid_on is null;
    return new;
  end if;
  insert into artist_payments (booking_id, artist_id, amount, currency, payment_month, auto)
  values (new.id, new.artist_id, coalesce(new.artist_rate,0) + coalesce(new.travel_fees,0),
          coalesce(new.artist_currency,'GBP'),
          date_trunc('month', coalesce(new.starts_at, now()) + interval '1 month')::date, true)
  on conflict (booking_id) where booking_id is not null do update
    set artist_id = excluded.artist_id, amount = excluded.amount, currency = excluded.currency,
        payment_month = excluded.payment_month
    where artist_payments.auto and artist_payments.paid_on is null;
  return new;
end $$;

drop trigger if exists bookings_sync_payment on public.bookings;
create trigger bookings_sync_payment after insert or update of artist_id, artist_rate, travel_fees, artist_currency, starts_at
  on public.bookings for each row execute function public.sync_artist_payment();

-- Document totals (subtotal, VAT, total, cost) in the document's currency and in GBP
create or replace view public.document_totals with (security_invoker = true) as
select d.id as document_id,
  coalesce(sum(l.quantity * l.unit_price), 0)::numeric(14,2) as subtotal,
  (case when d.vat_applies then coalesce(sum(l.quantity * l.unit_price), 0) * d.vat_rate / 100 else 0 end)::numeric(14,2) as vat,
  (coalesce(sum(l.quantity * l.unit_price), 0) * (1 + case when d.vat_applies then d.vat_rate / 100 else 0 end))::numeric(14,2) as total,
  coalesce(sum(l.quantity * coalesce(l.unit_cost, 0)), 0)::numeric(14,2) as cost,
  (coalesce(sum(l.quantity * l.unit_price), 0) * coalesce(d.fx_rate_to_base, 1))::numeric(14,2) as subtotal_gbp,
  (coalesce(sum(l.quantity * coalesce(l.unit_cost, 0)), 0) * coalesce(d.fx_rate_to_base, 1))::numeric(14,2) as cost_gbp
from public.documents d
left join public.document_lines l on l.document_id = d.id
group by d.id;

-- VAT watch: invoices minus credit notes, UK-taxable entities, rolling 12 months
create or replace view public.vat_watch with (security_invoker = true) as
select
  coalesce(sum(case when d.doc_type = 'credit_note' then -t.subtotal_gbp else t.subtotal_gbp end), 0)::numeric(14,2) as rolling_12m_gbp,
  (select (value)::numeric from public.app_settings where key = 'vat_threshold_gbp') as threshold_gbp,
  (select (value)::numeric from public.app_settings where key = 'vat_warning_gbp') as warning_gbp
from public.documents d
join public.document_totals t on t.document_id = d.id
join public.billing_entities be on be.id = d.billing_entity_id
where d.doc_type in ('invoice','credit_note')
  and d.status not in ('draft','void')
  and be.uk_vat_taxable
  and d.issue_date > current_date - interval '12 months';

-- Storage for artist compliance documents (private)
insert into storage.buckets (id, name, public) values ('artist-docs', 'artist-docs', false)
on conflict (id) do nothing;

drop policy if exists "artist docs read" on storage.objects;
create policy "artist docs read" on storage.objects for select to authenticated
  using (bucket_id = 'artist-docs' and public.can_view('artists'));
drop policy if exists "artist docs write" on storage.objects;
create policy "artist docs write" on storage.objects for insert to authenticated
  with check (bucket_id = 'artist-docs' and public.can_edit('artists'));
drop policy if exists "artist docs delete" on storage.objects;
create policy "artist docs delete" on storage.objects for delete to authenticated
  using (bucket_id = 'artist-docs' and public.can_edit('artists'));

-- Default rate card (edit in Settings)
insert into public.rate_card (label, unit, price, currency, sort)
select * from (values
  ('Admin fee', 'item', 0::numeric, 'GBP', 1),
  ('Short notice fee (under 72 hours)', 'item', 0::numeric, 'GBP', 2),
  ('Weekend supplement', 'hour', 0::numeric, 'GBP', 3),
  ('Travel', 'item', 0::numeric, 'GBP', 4)
) v(label, unit, price, currency, sort)
where not exists (select 1 from public.rate_card);

grant select on public.document_totals, public.vat_watch to authenticated;

-- Lines can change while a quote is draft or sent, or an invoice/credit note is still draft.
-- After that, use a credit note instead of editing.
create or replace function public.lines_editable(doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_edit('docs') and exists (
    select 1 from documents d where d.id = doc
      and (d.status = 'draft' or (d.doc_type = 'quote' and d.status = 'sent')));
$$;
drop policy if exists document_lines_insert on public.document_lines;
drop policy if exists document_lines_update on public.document_lines;
drop policy if exists document_lines_delete on public.document_lines;
create policy document_lines_insert on public.document_lines for insert to authenticated with check (public.lines_editable(document_id));
create policy document_lines_update on public.document_lines for update to authenticated using (public.lines_editable(document_id));
create policy document_lines_delete on public.document_lines for delete to authenticated using (public.lines_editable(document_id));

-- Defaults used when creating quotes
insert into public.app_settings (key, value) values
  ('quote_validity_days', '30'),
  ('cancellation_terms', '"Cancellation within 14 days of the event: 50% of the fee. Within 72 hours: 100%."')
on conflict (key) do nothing;
