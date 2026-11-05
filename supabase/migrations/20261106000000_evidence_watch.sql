-- TRUVEXA Phase 3: Evidence Watch. Run after 20261105000000_community_evidence_network.sql.
-- Users see only their own subscriptions / notifications / preferences / push tokens. Public read is limited to published assessment versions,
-- safety alerts and (via views) matched, de-duplicated research updates. The API uses the service role and checks ownership in code too.

alter table public.supplement_products add column if not exists manufacturer text;   -- needed for verified (name + manufacturer) alert matching

-- ---------------------------------------------------------------------------------------------
create table public.evidence_watch_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  target_type text not null check (target_type in ('ingredient','product','benefit_claim','analyzed_claim')),
  target_key text not null,                          -- idempotency key per target
  label text not null,
  supplement_slug text references public.supplements(slug) on update cascade on delete set null,
  benefit text,
  analysis_id uuid references public.analysis_jobs(id) on delete cascade,
  claim_id uuid references public.extracted_claims(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_checked_at timestamptz,
  last_seen_at timestamptz,
  retain_until timestamptz,
  deleted_at timestamptz
);
create unique index watch_subs_unique_idx on public.evidence_watch_subscriptions (user_id, target_key) where deleted_at is null;
create index watch_subs_slug_idx on public.evidence_watch_subscriptions (supplement_slug) where deleted_at is null;

create table public.research_ingestion_runs (       -- one row per ATTEMPT; the cursor of the latest success is the incremental position
  id uuid primary key default gen_random_uuid(),
  source text not null,                              -- connector key, e.g. pubmed, fda:recalls
  status text not null check (status in ('running','succeeded','failed')),
  attempt int not null default 1,
  triggered_by text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  cursor_before text,
  cursor_after text,
  queries jsonb not null default '[]'::jsonb,
  items_fetched int not null default 0,
  items_new int not null default 0,
  items_duplicate int not null default 0,
  items_skipped int not null default 0,
  error text,
  message text,
  retain_until timestamptz
);
create index ingestion_runs_source_idx on public.research_ingestion_runs (source, started_at desc);
create index ingestion_runs_status_idx on public.research_ingestion_runs (status, started_at desc);

create table public.research_updates (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('pubmed','clinicaltrials','nih_ods','nccih','fda','who')),
  source_id text not null,
  title text not null,
  authors_or_org text,
  published_date text,
  doi text,                                          -- normalized lower-case
  url text not null,
  url_norm text not null,
  title_hash text not null,
  study_type text,
  population text not null default 'unknown' check (population in ('human','animal','in_vitro','mixed','unknown')),
  sample_size int,
  abstract text,
  matched_supplement_slugs jsonb not null default '[]'::jsonb,
  change_type text not null default 'new_research' check (change_type in ('new_research','potentially_relevant','safety_updated','assessment_strengthened','assessment_weakened','no_material_change','requires_expert_review')),
  note text not null default '',
  retrieved_at timestamptz not null default now(),
  provenance jsonb not null default '{}'::jsonb,     -- {source, query, ingestion_run_id}
  duplicate_of uuid references public.research_updates(id) on delete set null,
  processed boolean not null default false,
  appraised boolean not null default false,
  notified boolean not null default false,
  created_at timestamptz not null default now(),
  retain_until timestamptz,
  deleted_at timestamptz
);
create unique index research_updates_source_id_idx on public.research_updates (source, source_id) where duplicate_of is null;
create index research_updates_doi_idx on public.research_updates (doi) where doi is not null;
create index research_updates_url_idx on public.research_updates (url_norm);
create index research_updates_title_hash_idx on public.research_updates (title_hash);
create index research_updates_pending_idx on public.research_updates (created_at) where processed = false;
create index research_updates_feed_idx on public.research_updates (created_at desc) where duplicate_of is null and deleted_at is null;

create table public.evidence_assessment_versions (   -- append-only history; a published version is never edited, only superseded
  id uuid primary key default gen_random_uuid(),
  supplement_slug text not null references public.supplements(slug) on update cascade on delete cascade,
  outcome text not null,
  version int not null check (version >= 1),
  strength text not null check (strength in ('strong','moderate','limited','insufficient','evidence_against')),
  summary text not null,
  citation_ids jsonb not null default '[]'::jsonb,
  citations jsonb not null default '[]'::jsonb,      -- snapshot of the cited retrieved records
  status text not null check (status in ('draft','pending_clinical_review','published','superseded','rejected')),
  trigger_update_ids jsonb not null default '[]'::jsonb,
  supersedes_id uuid references public.evidence_assessment_versions(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by text not null,                          -- 'ai', 'system:evidence_import' or a reviewer id
  ai_provider text,
  reviewer_note text,
  approved_at timestamptz,
  approved_by uuid references public.users(id) on delete set null,
  retain_until timestamptz,
  unique (supplement_slug, outcome, version)
);
create unique index assessment_one_published_idx on public.evidence_assessment_versions (supplement_slug, lower(outcome)) where status = 'published';
create index assessment_pending_idx on public.evidence_assessment_versions (status, created_at);

create table public.regulatory_safety_alerts (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_id text not null,
  dedupe_key text not null unique,
  authority text not null,
  jurisdiction text not null,
  title text not null,
  reason text not null check (reason in ('recall','contamination','undeclared_ingredient','serious_notice','enforcement')),
  published_date text,
  notice_url text not null,                          -- the official notice
  product_names jsonb not null default '[]'::jsonb,
  ingredients jsonb not null default '[]'::jsonb,
  affected_product_details text,
  matched_supplement_slugs jsonb not null default '[]'::jsonb,
  match_confidence text not null default 'possible_name_match' check (match_confidence in ('verified','ingredient_match','possible_name_match')),
  status text not null default 'active' check (status in ('active','superseded','expired','withdrawn')),
  status_note text,
  superseded_by uuid references public.regulatory_safety_alerts(id) on delete set null,
  retrieved_at timestamptz not null default now(),
  provenance jsonb not null default '{}'::jsonb,
  notified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  retain_until timestamptz
);
create index safety_alerts_status_idx on public.regulatory_safety_alerts (status, published_date desc);
create index safety_alerts_unnotified_idx on public.regulatory_safety_alerts (created_at) where notified = false and status = 'active';
create trigger safety_alerts_updated before update on public.regulatory_safety_alerts for each row execute function public.set_updated_at();

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  categories jsonb not null,                         -- {category: {in_app, email: immediate|daily|weekly|off, push}}  (email off until the user opts in)
  timezone text,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  category text not null check (category in ('official_safety_alert','new_research','material_evidence_change','followed_product_update','community_follow_up')),
  title text not null,
  body text not null,
  deep_link jsonb not null,
  dedupe_key text not null,
  in_app boolean not null default true,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  retain_until timestamptz,
  deleted_at timestamptz,
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc) where deleted_at is null;
create index notifications_unread_idx on public.notifications (user_id) where read_at is null and deleted_at is null;

create table public.notification_deliveries (       -- every attempt is logged; 'sent' only after a provider success response
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  channel text not null check (channel in ('in_app','email','push')),
  status text not null check (status in ('pending','sent','failed','skipped_opt_out','skipped_not_configured','deduped')),
  frequency text check (frequency in ('immediate','daily','weekly')),
  attempts int not null default 0,
  next_attempt_at timestamptz,
  provider_response jsonb,
  error text,
  digest_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index deliveries_due_idx on public.notification_deliveries (status, next_attempt_at) where status in ('pending','failed');
create index deliveries_user_idx on public.notification_deliveries (user_id, created_at desc);
create index deliveries_notification_idx on public.notification_deliveries (notification_id);
create trigger deliveries_updated before update on public.notification_deliveries for each row execute function public.set_updated_at();

create table public.community_experience_revisions (  -- append-only; revision 0 = snapshot of the original submission
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.supplement_experiences(id) on delete cascade,
  author_id uuid not null references public.users(id) on delete cascade,
  revision_no int not null check (revision_no >= 0),
  duration text check (duration in ('lt_1_week','1_4_weeks','1_3_months','3_12_months','gt_12_months')),
  reported_changes text,
  new_side_effects text,
  stopped_using boolean,
  comments text,
  status text not null default 'pending_review' check (status in ('published','pending_review','rejected')),
  screening_flags jsonb not null default '[]'::jsonb,
  snapshot jsonb,
  created_at timestamptz not null default now(),
  retain_until timestamptz,
  deleted_at timestamptz,
  unique (experience_id, revision_no)
);
create index revisions_experience_idx on public.community_experience_revisions (experience_id, revision_no);

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios','android')),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  disabled_at timestamptz
);
create index push_tokens_user_idx on public.push_tokens (user_id) where disabled_at is null;

-- ---------------------------------------------------------------------------------------------
-- immutability + audit triggers
-- ---------------------------------------------------------------------------------------------
create or replace function public.protect_published_assessment() returns trigger language plpgsql as $$
begin
  -- a published version's content can never be edited; it can only be superseded (status change)
  if old.status in ('published','superseded') and (new.strength is distinct from old.strength or new.summary is distinct from old.summary
     or new.outcome is distinct from old.outcome or new.version is distinct from old.version or new.citation_ids is distinct from old.citation_ids) then
    raise exception 'published assessment versions are immutable; create a new version';
  end if;
  return new;
end $$;
create trigger assessment_immutable before update on public.evidence_assessment_versions for each row execute function public.protect_published_assessment();

create or replace function public.audit_watch_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    insert into public.audit_logs (actor_id, action, target_type, target_id, before_state, after_state)
    values (auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name, new.id::text,
            case when tg_op = 'UPDATE' then jsonb_build_object('status', old.status) end, jsonb_build_object('status', new.status));
  end if;
  return new;
end $$;
create trigger assessment_audit after insert or update on public.evidence_assessment_versions for each row execute function public.audit_watch_change();
create trigger safety_alerts_audit after insert or update on public.regulatory_safety_alerts for each row execute function public.audit_watch_change();

-- retention (call from pg_cron): hard-delete rows past retain_until
create or replace function public.purge_watch_expired() returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.notifications where retain_until is not null and retain_until < now();
  delete from public.research_ingestion_runs where retain_until is not null and retain_until < now();
  delete from public.research_updates where retain_until is not null and retain_until < now();
  delete from public.community_experience_revisions where retain_until is not null and retain_until < now();
  delete from public.regulatory_safety_alerts where retain_until is not null and retain_until < now();
end $$;
revoke all on function public.purge_watch_expired() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- public views (safe columns only)
-- ---------------------------------------------------------------------------------------------
create view public.public_research_updates as
  select id, source, source_id, title, authors_or_org, published_date, doi, url, study_type, population, matched_supplement_slugs, change_type, note, retrieved_at,
         provenance, created_at
  from public.research_updates
  where processed and duplicate_of is null and deleted_at is null and jsonb_array_length(matched_supplement_slugs) > 0;

create view public.public_experience_revisions as
  select r.id, r.experience_id, r.revision_no, r.duration, r.reported_changes, r.new_side_effects, r.stopped_using, r.comments, r.created_at
  from public.community_experience_revisions r join public.supplement_experiences x on x.id = r.experience_id
  where x.status = 'published' and x.deleted_at is null and r.deleted_at is null and (r.status = 'published' or r.revision_no = 0);
-- (no author_id, screening flags or snapshot in public views)

revoke all on public.public_research_updates, public.public_experience_revisions from public;
grant select on public.public_research_updates, public.public_experience_revisions to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------------------------
alter table public.evidence_watch_subscriptions enable row level security;
alter table public.research_ingestion_runs enable row level security;
alter table public.research_updates enable row level security;
alter table public.evidence_assessment_versions enable row level security;
alter table public.regulatory_safety_alerts enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.community_experience_revisions enable row level security;
alter table public.push_tokens enable row level security;

create policy watch_subs_owner_select on public.evidence_watch_subscriptions for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy watch_subs_owner_insert on public.evidence_watch_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy watch_subs_owner_update on public.evidence_watch_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy watch_subs_admin on public.evidence_watch_subscriptions for select to authenticated using (public.has_role(array['admin']));

create policy runs_admin_select on public.research_ingestion_runs for select to authenticated using (public.has_role(array['admin']));

create policy updates_staff_select on public.research_updates for select to authenticated using (public.has_role(array['admin','reviewer']));

create policy assessment_public_read on public.evidence_assessment_versions for select to anon, authenticated using (status in ('published','superseded'));
create policy assessment_staff_select on public.evidence_assessment_versions for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy assessment_staff_update on public.evidence_assessment_versions for update to authenticated
  using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));

create policy alerts_public_read on public.regulatory_safety_alerts for select to anon, authenticated using (retain_until is null or retain_until > now());
create policy alerts_admin_update on public.regulatory_safety_alerts for update to authenticated
  using (public.has_role(array['admin'])) with check (public.has_role(array['admin']));

create policy notif_prefs_owner on public.notification_preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notifications_owner_select on public.notifications for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy notifications_owner_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;                    -- users can only mark notifications read

create policy deliveries_owner_select on public.notification_deliveries for select to authenticated using (user_id = auth.uid());
create policy deliveries_admin_select on public.notification_deliveries for select to authenticated using (public.has_role(array['admin']));

create policy revisions_owner_select on public.community_experience_revisions for select to authenticated using (author_id = auth.uid() and deleted_at is null);
create policy revisions_staff_select on public.community_experience_revisions for select to authenticated using (public.has_role(array['admin','reviewer']));
-- revisions are created by the API only (screening runs server-side); there is no client insert/update policy

create policy push_tokens_owner on public.push_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Scheduling (pick ONE): Supabase pg_cron + pg_net calling the API, e.g.
--   select cron.schedule('truvexa-ingest', '0 */6 * * *', $$select net.http_post('https://API_HOST/api/v1/internal/cron/ingest', headers := '{"X-Cron-Secret":"<secret>"}'::jsonb)$$);
-- (store the secret in Vault rather than inline). See docs/evidence-watch.md.
