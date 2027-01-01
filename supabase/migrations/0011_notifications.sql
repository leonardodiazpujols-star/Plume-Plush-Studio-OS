-- Plume & Plush Studio OS: messages to artists and clients, event photos and feedback.
-- Sending is OFF until someone turns it on in Settings > Notifications. Safe to run more than once.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-------------------------------------------------------------------------------
-- 1. What a message needs to know
-------------------------------------------------------------------------------
alter table public.bookings add column if not exists timezone text;      -- venue's time zone, e.g. Asia/Dubai
alter table public.bookings add column if not exists poc_name text;      -- person to ask for on the day
alter table public.bookings add column if not exists poc_phone text;
-- Secret link for the artist: details and brief before the event, photos and feedback after it
alter table public.bookings add column if not exists share_token text not null default replace(gen_random_uuid()::text, '-', '');
create unique index if not exists bookings_share_token_uq on public.bookings (share_token);

alter table public.artists add column if not exists whatsapp_ok boolean not null default false;  -- agreed to WhatsApp messages

-- One brief per job, shown to every artist booked on it
create table if not exists public.job_briefs (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now()
);

-- A new artist gets a new link, so the previous one stops working
create or replace function public.rotate_share_token() returns trigger
language plpgsql set search_path = public as $$
begin
  new.share_token := replace(gen_random_uuid()::text, '-', '');
  return new;
end $$;
drop trigger if exists bookings_rotate_token on public.bookings;
create trigger bookings_rotate_token before update of artist_id on public.bookings
  for each row when (old.artist_id is not null and new.artist_id is distinct from old.artist_id)
  execute function public.rotate_share_token();

-------------------------------------------------------------------------------
-- 2. Messages: queue and history in one table. Only the server writes to it.
-------------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('artist_confirmed','artist_reminder','artist_followup','artist_paid','document')),
  channel text not null check (channel in ('email','whatsapp')),
  is_test boolean not null default false,
  booking_id uuid references public.bookings(id) on delete set null,
  payment_id uuid references public.artist_payments(id) on delete set null,
  document_id uuid references public.documents(id) on delete set null,
  artist_id uuid references public.artists(id) on delete set null,
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','skipped')),
  scheduled_for timestamptz not null default now(),
  waiting_for text,              -- what is missing before it can go
  claimed_at timestamptz,
  attempts int not null default 0,
  sent_to text, cc text, subject text, body text,
  provider_id text, error text,
  sent_at timestamptz,
  dedupe_key text unique,        -- stops the same message going twice
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists notifications_due_idx on public.notifications (scheduled_for) where status = 'queued';
create index if not exists notifications_booking_idx on public.notifications (booking_id);
create index if not exists notifications_document_idx on public.notifications (document_id);
create index if not exists notifications_payment_idx on public.notifications (payment_id);

alter table public.notifications enable row level security;
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated using (
  case when kind = 'document' then (select public.can_view('docs'))
       when kind = 'artist_paid' then (select public.can_view('payments'))
       else (select public.can_view('planning')) end);

alter table public.job_briefs enable row level security;
drop policy if exists job_briefs_read on public.job_briefs;
create policy job_briefs_read on public.job_briefs for select to authenticated using ((select public.me_active()));
drop policy if exists job_briefs_insert on public.job_briefs;
create policy job_briefs_insert on public.job_briefs for insert to authenticated with check ((select public.can_edit('planning')));
drop policy if exists job_briefs_update on public.job_briefs;
create policy job_briefs_update on public.job_briefs for update to authenticated using ((select public.can_edit('planning')));

-------------------------------------------------------------------------------
-- 3. Event photos and feedback from artists
-------------------------------------------------------------------------------
create table if not exists public.event_photos (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  artist_id uuid references public.artists(id) on delete set null,
  path text not null unique,
  thumb_path text,
  file_name text not null default '',
  mime text not null default '',
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists event_photos_booking_idx on public.event_photos (booking_id);

-- Own id on purpose: a (booking_id, artist_id) primary key would make the API see a second
-- bookings-artists relationship and reject every query that embeds one in the other.
create table if not exists public.booking_feedback (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  rating int check (rating between 1 and 5),
  went_well text not null default '',
  to_improve text not null default '',
  updated_at timestamptz not null default now(),
  unique (booking_id, artist_id)
);

alter table public.event_photos enable row level security;
drop policy if exists event_photos_read on public.event_photos;
create policy event_photos_read on public.event_photos for select to authenticated using ((select public.can_view('planning')));
drop policy if exists event_photos_delete on public.event_photos;
create policy event_photos_delete on public.event_photos for delete to authenticated
  using ((select public.can_edit('planning')) and (select public.has_flag('del')));
alter table public.booking_feedback enable row level security;
drop policy if exists booking_feedback_read on public.booking_feedback;
create policy booking_feedback_read on public.booking_feedback for select to authenticated using ((select public.can_view('planning')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos', 'event-photos', false, 52428800,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime'])
on conflict (id) do nothing;
drop policy if exists "event photos read" on storage.objects;
create policy "event photos read" on storage.objects for select to authenticated
  using (bucket_id = 'event-photos' and public.can_view('planning'));
drop policy if exists "event photos delete" on storage.objects;
create policy "event photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'event-photos' and public.can_edit('planning') and public.has_flag('del'));

do $$ declare t text; begin
  foreach t in array array['job_briefs','event_photos','booking_feedback'] loop
    execute format('drop trigger if exists audit_%1$s on public.%1$I', t);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.audit()', t);
  end loop;
end $$;

-------------------------------------------------------------------------------
-- 4. Settings. mode: off = nothing is queued or sent, test = everything goes to
--    the test address, live = real messages.
-------------------------------------------------------------------------------
insert into public.app_settings (key, value) values ('notifications', jsonb_build_object(
  'mode', 'off', 'test_email', '', 'test_phone', '', 'cc_documents', '', 'reply_to', '',
  'whatsapp', false, 'artist_paid', true, 'reminder_hours', 72, 'followup_hours', 18))
on conflict (key) do nothing;

-- Address of the app and the key the scheduler uses to call it. Nobody but the server can read this.
create table if not exists public.notification_private (
  id boolean primary key default true check (id),
  app_url text not null default 'https://plume-plush-studio-os.vercel.app',
  run_key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.notification_private enable row level security;
revoke all on public.notification_private from anon, authenticated;
insert into public.notification_private default values on conflict do nothing;

create or replace function public.notification_cfg() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select value from app_settings where key = 'notifications'), '{"mode":"off"}'::jsonb);
$$;

-- Adds a message in each channel the artist can receive
create or replace function public.queue_artist_message(
  p_kind text, p_artist uuid, p_booking uuid, p_payment uuid, p_at timestamptz, p_by uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := notification_cfg();
  test boolean := cfg->>'mode' = 'test';
  k text;
begin
  if coalesce(cfg->>'mode', 'off') not in ('test', 'live') then return; end if;
  k := concat_ws(':', case when test then 'test' end, p_kind, coalesce(p_booking, p_payment), p_artist);
  insert into notifications (kind, channel, is_test, booking_id, payment_id, artist_id, scheduled_for, dedupe_key, created_by)
  values (p_kind, 'email', test, p_booking, p_payment, p_artist, p_at, k || ':email', p_by)
  on conflict (dedupe_key) do nothing;
  if coalesce((cfg->>'whatsapp')::boolean, false)
     and exists (select 1 from artists where id = p_artist and whatsapp_ok and coalesce(phone, '') <> '') then
    insert into notifications (kind, channel, is_test, booking_id, payment_id, artist_id, scheduled_for, dedupe_key, created_by)
    values (p_kind, 'whatsapp', test, p_booking, p_payment, p_artist, p_at, k || ':whatsapp', p_by)
    on conflict (dedupe_key) do nothing;
  end if;
end $$;

-- A person books an artist on a coming event: confirmation in 10 minutes, so a slip can be undone.
-- Imports and migrations (no signed-in person) never trigger it.
create or replace function public.notify_booking_confirmed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.artist_id is not distinct from new.artist_id then return new; end if;
  if tg_op = 'UPDATE' and old.artist_id is not null then
    update notifications set status = 'skipped', waiting_for = null, dedupe_key = null, error = 'The artist on this booking changed'
    where booking_id = new.id and artist_id = old.artist_id and status = 'queued';
  end if;
  if new.artist_id is not null and auth.uid() is not null and (new.starts_at is null or new.starts_at > now()) then
    perform queue_artist_message('artist_confirmed', new.artist_id, new.id, null, now() + interval '10 minutes', auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists bookings_notify_confirmed on public.bookings;
create trigger bookings_notify_confirmed after insert or update of artist_id on public.bookings
  for each row execute function public.notify_booking_confirmed();

-- A person marks a payment as paid: notice in 30 minutes. "Undo" before then cancels it.
-- Correcting a date, old dates and imports send nothing.
create or replace function public.notify_artist_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.paid_on is null and old.paid_on is not null then
    update notifications set status = 'skipped', waiting_for = null, dedupe_key = null, error = 'Payment was no longer marked as paid'
    where payment_id = new.id and status = 'queued';
  elsif old.paid_on is null and new.paid_on is not null and new.paid_on >= current_date - 3
        and auth.uid() is not null and coalesce((notification_cfg()->>'artist_paid')::boolean, true) then
    perform queue_artist_message('artist_paid', new.artist_id, null, new.id, now() + interval '30 minutes', auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists artist_payments_notify on public.artist_payments;
create trigger artist_payments_notify after update of paid_on on public.artist_payments
  for each row execute function public.notify_artist_paid();

-------------------------------------------------------------------------------
-- 5. Scheduler: every 10 minutes
-------------------------------------------------------------------------------
-- Reminders and follow-ups go only to artists who were sent the confirmation for that booking.
create or replace function public.queue_due_notifications() returns void
language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := notification_cfg();
  test boolean := cfg->>'mode' = 'test';
  b record;
begin
  if coalesce(cfg->>'mode', 'off') not in ('test', 'live') then return; end if;
  for b in
    select k.id, k.artist_id, k.starts_at,
           coalesce(k.ends_at, k.starts_at + make_interval(hours => coalesce(ceil(k.hours), 8)::int)) as ends,
           c.sent_at
    from bookings k
    join lateral (select min(n.sent_at) as sent_at from notifications n
      where n.booking_id = k.id and n.artist_id = k.artist_id and n.kind = 'artist_confirmed'
        and n.status = 'sent' and n.is_test = test) c on c.sent_at is not null
    where k.starts_at between now() - interval '10 days' and now() + interval '15 days'
  loop
    if b.starts_at > now() and b.starts_at <= now() + make_interval(hours => coalesce((cfg->>'reminder_hours')::int, 72))
       and b.sent_at < now() - interval '12 hours' then
      perform queue_artist_message('artist_reminder', b.artist_id, b.id, null, now(), null);
    elsif b.ends < now() - make_interval(hours => coalesce((cfg->>'followup_hours')::int, 18)) and b.ends > now() - interval '7 days'
       and not (exists (select 1 from event_photos p where p.booking_id = b.id and p.artist_id = b.artist_id)
                and exists (select 1 from booking_feedback f where f.booking_id = b.id and f.artist_id = b.artist_id)) then
      perform queue_artist_message('artist_followup', b.artist_id, b.id, null, now(), null);
    end if;
  end loop;
end $$;

-- Hands due messages to the app, each to one run only
create or replace function public.claim_notifications(p_limit int default 30, p_ids uuid[] default null)
returns setof public.notifications
language plpgsql security definer set search_path = public as $$
declare m text := notification_cfg()->>'mode';
begin
  -- A run that died halfway: we can't know if the message left, so a person decides
  update notifications set status = 'failed', error = 'Sending was interrupted. Check whether it arrived before sending again.'
  where status = 'sending' and claimed_at < now() - interval '15 minutes';
  if coalesce(m, 'off') not in ('test', 'live') then return; end if;
  return query
  update notifications n set status = 'sending', claimed_at = now()
  where n.id in (
    select q.id from notifications q
    where q.status = 'queued' and q.scheduled_for <= now() and q.is_test = (m = 'test')
      and (p_ids is null or q.id = any (p_ids))
    order by q.claimed_at nulls first, q.scheduled_for
    limit p_limit for update skip locked)
  returning n.*;
end $$;

create or replace function public.notifications_tick() returns void
language plpgsql security definer set search_path = public as $$
declare p notification_private%rowtype; m text := notification_cfg()->>'mode';
begin
  if coalesce(m, 'off') not in ('test', 'live') then return; end if;
  perform queue_due_notifications();
  if exists (select 1 from notifications where (status = 'queued' and scheduled_for <= now() and is_test = (m = 'test')) or status = 'sending') then
    select * into p from notification_private;
    perform net.http_post(url := p.app_url || '/api/notifications/run', body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-run-key', p.run_key), timeout_milliseconds := 60000);
  end if;
end $$;

-- None of these may be called from a browser
do $$ declare f text; begin
  foreach f in array array['notification_cfg()','queue_artist_message(text,uuid,uuid,uuid,timestamptz,uuid)',
    'queue_due_notifications()','claim_notifications(int,uuid[])','notifications_tick()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

select cron.schedule('studio-notifications', '*/10 * * * *', 'select public.notifications_tick()');
