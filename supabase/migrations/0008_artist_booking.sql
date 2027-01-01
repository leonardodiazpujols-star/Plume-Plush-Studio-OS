-- Plume & Plush Studio OS: fuller artist profiles, and who was contacted for which project/date.
-- Only adds things; safe to run more than once.

-- 1) Artist profile: level, blacklist, area covered, travel, rate as written
alter table public.artists add column if not exists level text check (level in ('vip','professional','average'));
alter table public.artists add column if not exists do_not_book boolean not null default false;      -- blacklisted for every client
alter table public.artists add column if not exists blacklisted_by text[] not null default '{}';      -- client names, e.g. {Dior}
alter table public.artists add column if not exists covers text;                                      -- places they cover besides home city
alter table public.artists add column if not exists travel text check (travel in ('yes','potentially','no'));
alter table public.artists add column if not exists rate_note text;                                   -- rate as quoted, e.g. "min 4 hours"
update public.artists set travel = 'yes' where travel is null and willing_to_travel;
comment on column public.artists.willing_to_travel is 'Replaced by travel (yes / potentially / no)';

create index if not exists artists_blacklisted_idx on public.artists using gin (blacklisted_by);
create index if not exists artists_skills_idx on public.artists using gin (skills);

insert into public.skills (name, sort) values
  ('Flower composition',21),('Bottle painting',22),('Paper art',23),('Hot foiling',24),
  ('Hand embossing',25),('Raffia',26),('Arabic engraving',27)
on conflict (name) do nothing;

-- Choices for the filter menus
create or replace function public.artist_facets() returns json
language sql stable security invoker set search_path = public as $$
  select json_build_object(
    'cities',    (select coalesce(json_agg(c order by c), '[]') from (select distinct city c from artists where city <> '') x),
    'countries', (select coalesce(json_agg(c order by c), '[]') from (select distinct country c from artists where country <> '') x),
    'languages', (select coalesce(json_agg(c order by c), '[]') from (select distinct unnest(languages) c from artists) x),
    'blacklists',(select coalesce(json_agg(c order by c), '[]') from (select distinct unnest(blacklisted_by) c from artists) x));
$$;

-- 2) Who was contacted for a project, and optionally for one date/venue of it
create table if not exists public.artist_contacts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete cascade,   -- null = the project as a whole
  artist_id uuid not null references public.artists(id),
  status text not null default 'waiting' check (status in ('waiting','confirmed','rejected','no_answer','released')),
  contacted_on date not null default current_date,
  notes text not null default '',
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
comment on column public.artist_contacts.status is 'released = was confirmed, then swapped for someone else';
create unique index if not exists artist_contacts_booking_uq on public.artist_contacts (booking_id, artist_id) where booking_id is not null;
create unique index if not exists artist_contacts_job_uq on public.artist_contacts (job_id, artist_id) where booking_id is null;
create unique index if not exists artist_contacts_one_confirmed on public.artist_contacts (booking_id) where status = 'confirmed' and booking_id is not null;
create index if not exists artist_contacts_job_idx on public.artist_contacts (job_id);
create index if not exists artist_contacts_artist_idx on public.artist_contacts (artist_id);

alter table public.artist_contacts enable row level security;
drop policy if exists artist_contacts_read on public.artist_contacts;
drop policy if exists artist_contacts_insert on public.artist_contacts;
drop policy if exists artist_contacts_update on public.artist_contacts;
drop policy if exists artist_contacts_delete on public.artist_contacts;
create policy artist_contacts_read on public.artist_contacts for select to authenticated using ((select public.me_active()));
create policy artist_contacts_insert on public.artist_contacts for insert to authenticated with check ((select public.can_edit('planning')));
create policy artist_contacts_update on public.artist_contacts for update to authenticated using ((select public.can_edit('planning')));
create policy artist_contacts_delete on public.artist_contacts for delete to authenticated using ((select public.can_edit('planning')));
revoke all on public.artist_contacts from anon;
grant select, insert, update, delete on public.artist_contacts to authenticated;

drop trigger if exists audit_artist_contacts on public.artist_contacts;
create trigger audit_artist_contacts after insert or update or delete on public.artist_contacts
  for each row execute function public.audit();

-- 3) Booking stage, always worked out by the database:
--    confirmed = artist_id is set; otherwise the most hopeful contact; to_book = nobody contacted yet.
alter table public.bookings add column if not exists artist_status text not null default 'to_book'
  check (artist_status in ('to_book','waiting','no_answer','rejected','confirmed'));
alter table public.bookings add column if not exists archived boolean not null default false;  -- completed, hidden from Planning
create index if not exists bookings_artist_status_idx on public.bookings (artist_status);

create or replace function public.booking_artist_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.artist_status := case
    when new.artist_id is not null then 'confirmed'
    else coalesce((
      select c.status from artist_contacts c
      where c.booking_id = new.id and c.status in ('waiting','no_answer','rejected')
      order by array_position(array['waiting','no_answer','rejected'], c.status) limit 1), 'to_book')
  end;
  return new;
end $$;

-- Setting or swapping the artist on a booking keeps the contact list in step
create or replace function public.booking_artist_to_contact() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update artist_contacts set status = 'released'
    where booking_id = new.id and status = 'confirmed' and artist_id is distinct from new.artist_id;
  if new.artist_id is not null then
    insert into artist_contacts (job_id, booking_id, artist_id, status)
    values (new.job_id, new.id, new.artist_id, 'confirmed')
    on conflict (booking_id, artist_id) where booking_id is not null
      do update set status = 'confirmed' where artist_contacts.status <> 'confirmed';
  end if;
  return new;
end $$;

-- Moving a booking to another job takes its contacts along
create or replace function public.booking_contacts_follow_job() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update artist_contacts set job_id = new.job_id where booking_id = new.id;
  return new;
end $$;

-- A contact must belong to the same project as its date; only one artist can be confirmed per date
create or replace function public.contact_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.booking_id is not null then
    select job_id into new.job_id from bookings where id = new.booking_id;
    if new.status = 'confirmed' and exists (select 1 from artist_contacts c
        where c.booking_id = new.booking_id and c.status = 'confirmed' and c.id <> new.id and c.artist_id <> new.artist_id) then
      raise exception 'Another artist is already confirmed for this date. Change their status first.';
    end if;
  end if;
  return new;
end $$;

-- Changing a contact's status confirms or frees the booking
create or replace function public.contact_to_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op <> 'INSERT' and old.booking_id is not null and old.status = 'confirmed'
     and (tg_op = 'DELETE' or new.status <> 'confirmed') then
    update bookings set artist_id = null where id = old.booking_id and artist_id = old.artist_id;
  end if;
  if tg_op <> 'DELETE' and new.booking_id is not null and new.status = 'confirmed' then
    update bookings set artist_id = new.artist_id where id = new.booking_id and artist_id is distinct from new.artist_id;
  end if;
  -- recount the stage
  update bookings set artist_status = artist_status where id = case when tg_op = 'DELETE' then old.booking_id else new.booking_id end;
  return null;
end $$;

revoke execute on function public.booking_artist_status(), public.booking_artist_to_contact(), public.booking_contacts_follow_job(), public.contact_check(), public.contact_to_booking() from public, anon, authenticated;

drop trigger if exists artist_contacts_check on public.artist_contacts;
create trigger artist_contacts_check before insert or update on public.artist_contacts for each row execute function public.contact_check();
drop trigger if exists artist_contacts_sync on public.artist_contacts;
create trigger artist_contacts_sync after insert or update of status or delete on public.artist_contacts for each row execute function public.contact_to_booking();
drop trigger if exists bookings_artist_status on public.bookings;
create trigger bookings_artist_status before insert or update on public.bookings for each row execute function public.booking_artist_status();
drop trigger if exists bookings_artist_contact_ins on public.bookings;
create trigger bookings_artist_contact_ins after insert on public.bookings for each row when (new.artist_id is not null) execute function public.booking_artist_to_contact();
drop trigger if exists bookings_artist_contact_upd on public.bookings;
create trigger bookings_artist_contact_upd after update on public.bookings for each row when (old.artist_id is distinct from new.artist_id) execute function public.booking_artist_to_contact();
drop trigger if exists bookings_contacts_follow_job on public.bookings;
create trigger bookings_contacts_follow_job after update of job_id on public.bookings for each row when (old.job_id is distinct from new.job_id) execute function public.booking_contacts_follow_job();

-- Bookings that already have an artist count as confirmed
insert into public.artist_contacts (job_id, booking_id, artist_id, status, contacted_on)
select b.job_id, b.id, b.artist_id, 'confirmed', least(coalesce(b.starts_at::date, current_date), current_date)
from public.bookings b where b.artist_id is not null
on conflict (booking_id, artist_id) where booking_id is not null do nothing;
update public.bookings set artist_status = 'confirmed' where artist_id is not null and artist_status <> 'confirmed';

-- 4) Merge a duplicate artist into another: moves everything over, fills gaps, removes the duplicate
create or replace function public.merge_artists(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = public as $$
declare paused uuid[]; moved uuid[]; paid uuid[];
begin
  if not (can_edit('artists') and has_flag('del')) then raise exception 'You don''t have permission to merge artists.'; end if;
  if p_from = p_into then raise exception 'Choose a different artist.'; end if;
  if (select count(*) from artists where id in (p_from, p_into)) <> 2 then raise exception 'Artist not found.'; end if;
  if exists (select 1 from artist_bank_details where artist_id = p_from) and exists (select 1 from artist_bank_details where artist_id = p_into) then
    raise exception 'Both artists have bank details. Clear one set first.';
  end if;

  update artist_payments set artist_id = p_into where artist_id = p_from;
  -- where both were contacted for the same thing, keep the one on the booking, else the target's
  delete from artist_contacts f using artist_contacts t
    where f.artist_id = p_from and t.artist_id = p_into and f.status <> 'confirmed'
      and f.job_id = t.job_id and f.booking_id is not distinct from t.booking_id;
  delete from artist_contacts t using artist_contacts f
    where f.artist_id = p_from and t.artist_id = p_into
      and f.job_id = t.job_id and f.booking_id is not distinct from t.booking_id;
  update artist_contacts set artist_id = p_into where artist_id = p_from;
  -- payments are only re-pointed (above), never recalculated, so pause their automatic sync meanwhile
  select coalesce(array_agg(p.id), '{}') into paused from artist_payments p join bookings b on b.id = p.booking_id where b.artist_id = p_from and p.auto;
  update artist_payments set auto = false where id = any(paused);
  -- older bookings may have no payment on purpose; the sync would create one, so remove any it adds
  select coalesce(array_agg(id), '{}') into moved from bookings where artist_id = p_from;
  select coalesce(array_agg(booking_id), '{}') into paid from artist_payments where booking_id = any(moved);
  update bookings set artist_id = p_into where id = any(moved);
  delete from artist_payments where booking_id = any(moved) and not booking_id = any(paid);
  update artist_payments set auto = true where id = any(paused);
  update artist_documents set artist_id = p_into where artist_id = p_from;
  update artist_bank_details set artist_id = p_into where artist_id = p_from;
  update bank_detail_access_log set artist_id = p_into where artist_id = p_from;

  update artists t set
    city = coalesce(t.city, f.city), country = coalesce(t.country, f.country), covers = coalesce(t.covers, f.covers),
    level = coalesce(t.level, f.level), travel = coalesce(t.travel, f.travel),
    email = coalesce(t.email, f.email), phone = coalesce(t.phone, f.phone), instagram = coalesce(t.instagram, f.instagram),
    portfolio_url = coalesce(t.portfolio_url, f.portfolio_url), rate_note = coalesce(t.rate_note, f.rate_note),
    rate_currency = case when t.hourly_rate is null and t.day_rate is null then f.rate_currency else t.rate_currency end,
    hourly_rate = case when t.hourly_rate is null and t.day_rate is null then f.hourly_rate else t.hourly_rate end,
    day_rate = case when t.hourly_rate is null and t.day_rate is null then f.day_rate else t.day_rate end,
    do_not_book = t.do_not_book or f.do_not_book,
    agreement_signed = t.agreement_signed or f.agreement_signed, self_billing_agreed = t.self_billing_agreed or f.self_billing_agreed,
    skills = array(select distinct unnest(t.skills || f.skills)),
    languages = array(select distinct unnest(t.languages || f.languages)),
    blacklisted_by = array(select distinct unnest(t.blacklisted_by || f.blacklisted_by)),
    notes = trim(both e'\n' from t.notes || e'\n' || f.notes)
  from artists f where t.id = p_into and f.id = p_from;
  delete from artists where id = p_from;
end $$;
revoke execute on function public.merge_artists(uuid, uuid) from public, anon;
grant execute on function public.merge_artists(uuid, uuid) to authenticated;
revoke execute on function public.artist_facets() from public, anon;
grant execute on function public.artist_facets() to authenticated;
