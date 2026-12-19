-- Plume & Plush Studio OS: next actions on jobs (deadline + reminder)
-- Safe to run more than once.

create table if not exists public.job_actions (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  title text not null,
  due_on date,                        -- deadline
  remind_on date,                     -- when it starts showing as a reminder
  assigned_to uuid references public.profiles(id) on delete set null,
  done_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists job_actions_job_idx on public.job_actions (job_id) where done_at is null;
create index if not exists job_actions_due_idx on public.job_actions (coalesce(remind_on, due_on)) where done_at is null;

alter table public.job_actions enable row level security;
drop policy if exists job_actions_read on public.job_actions;
drop policy if exists job_actions_insert on public.job_actions;
drop policy if exists job_actions_update on public.job_actions;
drop policy if exists job_actions_delete on public.job_actions;
create policy job_actions_read on public.job_actions for select to authenticated using (public.can_view('pipeline'));
create policy job_actions_insert on public.job_actions for insert to authenticated with check (public.can_edit('pipeline'));
create policy job_actions_update on public.job_actions for update to authenticated using (public.can_edit('pipeline'));
create policy job_actions_delete on public.job_actions for delete to authenticated using (public.can_edit('pipeline'));
grant select, insert, update, delete on public.job_actions to authenticated;

drop trigger if exists audit_job_actions on public.job_actions;
create trigger audit_job_actions after insert or update or delete on public.job_actions
  for each row execute function public.audit();
