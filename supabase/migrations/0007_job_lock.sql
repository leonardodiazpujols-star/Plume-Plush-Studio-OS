-- Plume & Plush Studio OS: padlock on pipeline cards.
-- Locked (the default): details can't be changed and the job can't be deleted.
-- Moving the card between stages, actions and bookings still work. Unlock to edit or delete.
alter table public.jobs add column if not exists locked boolean not null default true;

create or replace function public.guard_locked_job() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.locked then raise exception 'This job is locked. Open the padlock first to delete it.'; end if;
    return old;
  end if;
  if old.locked and new.locked then
    -- only the stage (moving the card) may change while locked
    if (to_jsonb(new) - array['stage_id','stage_changed_at','stage_sort'])
       is distinct from (to_jsonb(old) - array['stage_id','stage_changed_at','stage_sort']) then
      raise exception 'This job is locked. Open the padlock first to edit it.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists jobs_guard_locked on public.jobs;
create trigger jobs_guard_locked before update or delete on public.jobs
  for each row execute function public.guard_locked_job();
