-- Plume & Plush Studio OS: speed-ups. Changes no data and no permissions. Safe to run more than once.

-- 1) Indexes for the lookups every page makes
create index if not exists jobs_stage_idx            on public.jobs (stage_id) where not archived;
create index if not exists jobs_entity_idx           on public.jobs (billing_entity_id);
create index if not exists documents_job_idx         on public.documents (job_id);
create index if not exists documents_entity_idx      on public.documents (billing_entity_id);
create index if not exists documents_status_idx      on public.documents (doc_type, status);
create index if not exists documents_issue_idx       on public.documents (issue_date);
create index if not exists document_lines_doc_idx    on public.document_lines (document_id);
create index if not exists bookings_job_idx          on public.bookings (job_id);
create index if not exists bookings_artist_idx       on public.bookings (artist_id, starts_at);
create index if not exists bookings_starts_idx       on public.bookings (starts_at);
create index if not exists artist_payments_artist_idx on public.artist_payments (artist_id);
create index if not exists artist_payments_month_idx on public.artist_payments (payment_month);
create index if not exists artist_documents_artist_idx on public.artist_documents (artist_id);
create index if not exists billing_entities_brand_idx on public.billing_entities (brand_id);
create index if not exists brands_group_idx          on public.brands (group_id);
create index if not exists contacts_entity_idx       on public.contacts (billing_entity_id);
create index if not exists audit_log_changed_idx     on public.audit_log (changed_at desc);

-- 2) Permission checks: work out "can this person see/edit X" once per query instead of once per row.
--    Same rules as before; each check is wrapped in (select ...) so Postgres caches the answer.
do $$
declare
  p record;
  pat constant text := '(public\.)?(me_active|can_view|can_edit|has_flag|is_super_admin)\(([^()]*)\)';
  q text; c text; stmt text;
begin
  for p in select * from pg_policies where schemaname = 'public' loop
    q := p.qual; c := p.with_check;
    if (q is not null and q ~* 'select') or (c is not null and c ~* 'select') then continue; end if;
    if q is not null then q := regexp_replace(q, pat, '(select public.\2(\3))', 'g'); end if;
    if c is not null then c := regexp_replace(c, pat, '(select public.\2(\3))', 'g'); end if;
    if q is not distinct from p.qual and c is not distinct from p.with_check then continue; end if;
    stmt := format('alter policy %I on public.%I', p.policyname, p.tablename);
    if q is not null then stmt := stmt || format(' using (%s)', q); end if;
    if c is not null then stmt := stmt || format(' with check (%s)', c); end if;
    execute stmt;
  end loop;
end $$;

analyze;
