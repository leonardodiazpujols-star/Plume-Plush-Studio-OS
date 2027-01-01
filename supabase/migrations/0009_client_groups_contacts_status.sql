-- Plume & Plush Studio OS: group per country, points of contact, account status. Safe to run more than once.

-- 1) Group per account. Empty = same group as the brand. Lets one brand sit under different groups by country.
alter table public.billing_entities add column if not exists group_id uuid references public.client_groups(id);
create index if not exists billing_entities_group_idx on public.billing_entities (group_id);

-- 2) Account status set by hand (empty = worked out from the job history) and why
alter table public.billing_entities add column if not exists status_override text;
alter table public.billing_entities add column if not exists status_note text not null default '';
alter table public.billing_entities drop constraint if exists billing_entities_status_override_check;
alter table public.billing_entities add constraint billing_entities_status_override_check
  check (status_override in ('active','slow','dormant','lost','prospect'));

-- 3) Points of contact
alter table public.contacts add column if not exists is_commercial boolean not null default false;
alter table public.contacts add column if not exists is_primary boolean not null default false;
alter table public.contacts add column if not exists active boolean not null default true;
alter table public.contacts add column if not exists last_contact_on date;
alter table public.contacts add column if not exists notes text not null default '';
create index if not exists contacts_brand_idx on public.contacts (brand_id);

-- 4) Status rules: months since the last confirmed work
insert into public.app_settings (key, value)
values ('client_status', '{"active_months":3,"slow_months":12,"dormant_months":24}')
on conflict (key) do nothing;

-- 5) One row per account with its activity and status.
--    Confirmed work = a job past the quote stage (not rejected, cancelled or postponed) or an issued invoice.
--    Runs with full read access so everyone gets the same status; money is blank without access to Quotes & Invoices.
create or replace function public.client_activity()
returns table (
  billing_entity_id uuid, status text, auto_status text,
  last_work date, next_work date, jobs_won int, jobs_12m int, jobs_prev_12m int,
  open_requests int, last_quote date, open_quotes int, quotes_accepted int, quotes_rejected int,
  invoiced_12m numeric, invoiced_prev_12m numeric, invoiced_total numeric
)
language sql stable security definer set search_path = public as $$
  with cfg as (
    select coalesce((value->>'active_months')::int, 3) a, coalesce((value->>'slow_months')::int, 12) s,
           coalesce((value->>'dormant_months')::int, 24) d
    from (select (select value from app_settings where key = 'client_status') as value) v
  ),
  j as (
    select j.billing_entity_id be, j.event_month m,
           (j.event_month + interval '1 month - 1 day')::date month_end,
           not st.is_side_lane and st.name !~* 'request|quote' as won,
           not st.is_side_lane and st.name ~* 'request|quote' and not j.archived as open
    from jobs j join pipeline_stages st on st.id = j.stage_id
  ),
  ja as (
    select be,
      max(least(month_end, current_date)) filter (where won and m <= current_date) last_job,
      min(m) filter (where won and m > current_date) next_job,
      count(*) filter (where won) n_won,
      count(*) filter (where won and month_end > current_date - interval '12 months') n12,
      count(*) filter (where won and month_end <= current_date - interval '12 months'
                         and month_end > current_date - interval '24 months') nprev,
      count(*) filter (where open) n_open
    from j group by be
  ),
  d as (
    select d.billing_entity_id be, d.doc_type, d.status, d.issue_date,
           case when d.doc_type = 'credit_note' then -1 else 1 end
             * coalesce((select sum(l.quantity * l.unit_price) from document_lines l where l.document_id = d.id), 0)
             * coalesce(d.fx_rate_to_base, 1) as net_gbp
    from documents d where d.status not in ('void')
  ),
  da as (
    select be,
      max(issue_date) filter (where doc_type = 'invoice' and status <> 'draft' and issue_date <= current_date) last_inv,
      max(issue_date) filter (where doc_type = 'quote') last_quote,
      count(*) filter (where doc_type = 'quote' and status = 'sent') q_open,
      count(*) filter (where doc_type = 'quote' and status = 'accepted') q_yes,
      count(*) filter (where doc_type = 'quote' and status = 'rejected') q_no,
      sum(net_gbp) filter (where doc_type <> 'quote' and status <> 'draft' and issue_date > current_date - interval '12 months') inv12,
      sum(net_gbp) filter (where doc_type <> 'quote' and status <> 'draft' and issue_date <= current_date - interval '12 months'
                             and issue_date > current_date - interval '24 months') invprev,
      sum(net_gbp) filter (where doc_type <> 'quote' and status <> 'draft') invall
    from d group by be
  ),
  x as (
    select e.id, e.status_override, greatest(ja.last_job, da.last_inv) lw, ja.*, da.last_quote, da.q_open, da.q_yes, da.q_no,
           da.inv12, da.invprev, da.invall
    from billing_entities e left join ja on ja.be = e.id left join da on da.be = e.id
  ),
  y as (
    select x.*, case
        when next_job is not null then 'active'
        when lw is null then 'prospect'
        when lw >= current_date - make_interval(months => cfg.a) then 'active'
        when lw >= current_date - make_interval(months => cfg.s) then 'slow'
        when lw >= current_date - make_interval(months => cfg.d) then 'dormant'
        else 'lost' end as auto
    from x cross join cfg
  ),
  can as (select public.can_view('docs') as docs)
  select y.id, coalesce(y.status_override, y.auto), y.auto, y.lw, y.next_job,
    coalesce(n_won, 0)::int, coalesce(n12, 0)::int, coalesce(nprev, 0)::int, coalesce(n_open, 0)::int,
    y.last_quote, coalesce(q_open, 0)::int, coalesce(q_yes, 0)::int, coalesce(q_no, 0)::int,
    case when can.docs then round(coalesce(inv12, 0), 2) end,
    case when can.docs then round(coalesce(invprev, 0), 2) end,
    case when can.docs then round(coalesce(invall, 0), 2) end
  from y cross join can
  where public.can_view('clients');
$$;
revoke all on function public.client_activity() from public, anon;
grant execute on function public.client_activity() to authenticated;
