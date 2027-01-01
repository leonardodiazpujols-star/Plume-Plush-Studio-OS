-- Completed bookings can be archived, so the planning screen shows only what is still to come.
alter table public.bookings add column if not exists archived boolean not null default false;
comment on column public.bookings.archived is 'Completed bookings hidden from the planning screen by default';
