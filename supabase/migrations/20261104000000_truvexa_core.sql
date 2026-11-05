-- TRUVEXA core schema. Cicerah Technologies Limited.
-- Conventions: uuid PKs, timestamptz, jsonb for structured/list fields, RLS ON for every table.
-- The API uses the service-role key (bypasses RLS) and enforces ownership in code; RLS protects any direct
-- client access (web/mobile Supabase clients) and is defense in depth. There is NO `using (true)` on private data.

create extension if not exists pgcrypto;
create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------------------------------------
-- identity: users (mirror of auth.users + retention), profiles (role/plan/preferences)
-- ---------------------------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  retain_until timestamptz,
  deleted_at timestamptz
);

create table public.profiles (
  id uuid primary key references public.users(id) on delete cascade,
  email text not null default '',
  display_name text,
  role text not null default 'user' check (role in ('user','reviewer','admin')),
  plan text not null default 'free' check (plan in ('free','plus','pro')),
  preferences jsonb not null default '{"email_report_ready": true, "email_product_updates": false, "push_report_ready": true}'::jsonb,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

-- security-definer role helper (avoids RLS recursion on profiles)
create or replace function public.has_role(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = any(roles) and not p.suspended)
$$;
revoke all on function public.has_role(text[]) from public;
grant execute on function public.has_role(text[]) to authenticated;

-- create users + profiles row on signup
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email) values (new.id, coalesce(new.email, '')) on conflict (id) do nothing;
  insert into public.profiles (id, email, display_name)
    values (new.id, coalesce(new.email, ''), new.raw_user_meta_data ->> 'display_name') on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------------------------
-- submissions -> media_sources / transcripts -> analysis_jobs -> extracted_claims -> claim_assessments
-- ---------------------------------------------------------------------------------------------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('video_url','claim_text')),
  url text,
  platform text check (platform in ('youtube','tiktok','instagram','facebook')),
  claim_text text,
  analysis_id uuid,                                  -- set after the job row exists (no FK: circular)
  created_at timestamptz not null default now(),
  retain_until timestamptz,
  deleted_at timestamptz
);
create index submissions_user_idx on public.submissions (user_id, created_at desc);
create index submissions_retention_idx on public.submissions (retain_until) where deleted_at is null;

create table public.analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  submission_id uuid references public.submissions(id) on delete set null,
  kind text not null default 'video' check (kind in ('video','claim')),
  url text not null,
  platform text check (platform in ('youtube','tiktok','instagram','facebook')),
  status text not null default 'queued' check (status in ('queued','ingesting','needs_transcript','extracting','retrieving','evaluating','completed','failed')),
  progress int not null default 0 check (progress between 0 and 100),   -- coarse UI progress, NOT a truth score
  stage_message text not null default '',
  error_code text check (error_code in ('invalid_url','unsupported_platform','ingestion_unavailable','no_transcript','ai_unavailable','internal')),
  error_message text,
  video_title text, channel_name text, thumbnail_url text,
  transcript_source text not null default 'none' check (transcript_source in ('platform_authorized','user_provided','upload','none')),
  limitations jsonb not null default '[]'::jsonb,
  ai_provider text,
  analysis_version text,                              -- pipeline version, for reproducibility
  evidence_retrieved_at timestamptz,
  credential_checks jsonb not null default '[]'::jsonb,
  injection_flagged boolean not null default false,
  retracted boolean not null default false,
  retraction_note text, retracted_at timestamptz, retracted_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  retain_until timestamptz,
  deleted_at timestamptz
);
create index analysis_jobs_user_idx on public.analysis_jobs (user_id, created_at desc);
create index analysis_jobs_status_idx on public.analysis_jobs (status);
create index analysis_jobs_retention_idx on public.analysis_jobs (retain_until) where deleted_at is null;
create trigger analysis_jobs_updated before update on public.analysis_jobs for each row execute function public.set_updated_at();

create table public.media_sources (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid references public.submissions(id) on delete set null,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  platform text not null,
  canonical_url text not null,
  video_id text,
  title text, channel_name text, thumbnail_url text,
  provenance jsonb not null default '{}'::jsonb,       -- how metadata was obtained (official API / oEmbed only)
  metadata_available boolean not null default false,
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  retain_until timestamptz,
  deleted_at timestamptz
);
create index media_sources_analysis_idx on public.media_sources (analysis_id);

create table public.transcripts (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  source text not null,
  text text not null,
  segments jsonb not null default '[]'::jsonb,          -- [{start, text}] timestamps preserved
  provenance jsonb not null default '{}'::jsonb,
  injection_flagged boolean not null default false,     -- prompt-injection patterns detected (treated as data regardless)
  injection_patterns jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  retain_until timestamptz,
  deleted_at timestamptz
);
create index transcripts_analysis_idx on public.transcripts (analysis_id);
create index transcripts_user_idx on public.transcripts (user_id);

create table public.extracted_claims (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  ordinal int not null default 0,
  claim_text text not null,                              -- exact wording preserved
  speaker text, timestamp_seconds double precision,
  health_condition text, claimed_treatment text, claimed_outcome text, claimed_timeframe text,
  product_references jsonb not null default '[]'::jsonb,
  credential_claims jsonb not null default '[]'::jsonb,
  advertising_indicators jsonb not null default '[]'::jsonb,
  analysis_version text,
  created_at timestamptz not null default now()
);
create index extracted_claims_analysis_idx on public.extracted_claims (analysis_id, ordinal);
create index extracted_claims_user_idx on public.extracted_claims (user_id);

create table public.claim_assessments (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.extracted_claims(id) on delete cascade,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  classification text not null check (classification in ('supported','partially_supported','unsupported_insufficient','contradicted','misleading','unable_to_assess')),
  explanation text not null default '',
  confidence text not null default 'low' check (confidence in ('low','moderate','high')),
  uncertainty_explanation text not null default '',
  harm_level text not null default 'low' check (harm_level in ('none','low','moderate','high','severe')),   -- independent of classification
  harm_rationale text not null default '',
  missing_context jsonb not null default '[]'::jsonb,
  questions_for_clinician jsonb not null default '[]'::jsonb,
  verified_facts jsonb not null default '[]'::jsonb,
  assumptions jsonb not null default '[]'::jsonb,
  review_status text not null default 'none' check (review_status in ('none','pending','in_review','reviewed','corrected','retracted')),
  reviewer_note text,
  original_ai jsonb,                                     -- immutable snapshot of the AI output; never overwritten by review
  human_override jsonb,                                  -- who/when/what a human changed (previous state included)
  analysis_version text,
  ai_provider text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index claim_assessments_analysis_idx on public.claim_assessments (analysis_id);
create index claim_assessments_user_idx on public.claim_assessments (user_id);
create index claim_assessments_review_idx on public.claim_assessments (review_status) where review_status in ('pending','in_review');
create index claim_assessments_harm_idx on public.claim_assessments (harm_level);
create trigger claim_assessments_updated before update on public.claim_assessments for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- evidence
-- ---------------------------------------------------------------------------------------------
create table public.evidence_sources (                  -- registry + live health of upstream sources
  id text primary key,
  name text not null,
  kind text not null default 'api' check (kind in ('api','link_only')),
  homepage text,
  status text not null default 'unknown' check (status in ('operational','degraded','down','unknown')),
  last_checked_at timestamptz,
  latency_ms int,
  note text
);

create table public.evidence_items (                     -- every row was fetched by the API from the source (provenance recorded)
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  source text not null check (source in ('pubmed','clinicaltrials','openfda','who','nih','cochrane','other')),
  source_record_id text not null,
  title text not null, authors_or_org text, published_date text, doi text,
  url text not null,
  study_type text,
  population text not null default 'unknown' check (population in ('human','animal','in_vitro','mixed','unknown')),
  sample_size int,
  key_findings text, limitations text, abstract text,
  retrieved_at timestamptz not null,
  verified_retrieved boolean not null default false,
  provenance jsonb not null default '{}'::jsonb,
  analysis_version text,
  created_at timestamptz not null default now(),
  unique (analysis_id, source, source_record_id)
);
create index evidence_items_analysis_idx on public.evidence_items (analysis_id);
create index evidence_items_user_idx on public.evidence_items (user_id);

create table public.claim_citations (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.extracted_claims(id) on delete cascade,
  citation_id uuid not null references public.evidence_items(id) on delete cascade,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  relevance text, supports_exact_claim text,
  created_at timestamptz not null default now(),
  unique (claim_id, citation_id)
);
create index claim_citations_analysis_idx on public.claim_citations (analysis_id);

-- ---------------------------------------------------------------------------------------------
-- checkers
-- ---------------------------------------------------------------------------------------------
create table public.credential_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  country text not null,
  status text not null check (status in ('verified','possible_match','not_verified','source_unavailable')),
  request jsonb not null, response jsonb not null,
  created_at timestamptz not null default now(),
  retain_until timestamptz, deleted_at timestamptz
);
create index credential_checks_user_idx on public.credential_checks (user_id, created_at desc);

create table public.product_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  product_name text not null,
  report jsonb not null,                                 -- label images are never stored
  analysis_version text,
  created_at timestamptz not null default now(),
  retain_until timestamptz, deleted_at timestamptz
);
create index product_checks_user_idx on public.product_checks (user_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- user content: saved, sharing, corrections, personal-data requests
-- ---------------------------------------------------------------------------------------------
create table public.saved_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, analysis_id)
);

create table public.share_links (                        -- private by default; a row exists only if the owner opted in
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index share_links_analysis_idx on public.share_links (analysis_id);

create table public.corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  claim_id uuid references public.extracted_claims(id) on delete set null,
  target text not null check (target in ('report','claim','credential')),
  message text not null, contact_email text,
  status text not null default 'open' check (status in ('open','in_progress','resolved','rejected')),
  resolution_note text, resolved_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index corrections_status_idx on public.corrections (status, created_at desc);

create table public.personal_data_requests (              -- submitted anonymously via the API (service role)
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  kind text not null check (kind in ('correction','removal','dispute')),
  subject_name text not null, details text not null, contact_email text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved','rejected')),
  resolution_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index pdr_status_idx on public.personal_data_requests (status, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- human review
-- ---------------------------------------------------------------------------------------------
create table public.review_requests (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.extracted_claims(id) on delete cascade,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  assigned_to uuid references public.users(id) on delete set null,
  assigned_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index review_requests_status_idx on public.review_requests (status, created_at);
create index review_requests_claim_idx on public.review_requests (claim_id);

create table public.reviewer_actions (                   -- append-only trail of human decisions
  id uuid primary key default gen_random_uuid(),
  review_request_id uuid references public.review_requests(id) on delete set null,
  analysis_id uuid not null references public.analysis_jobs(id) on delete cascade,
  claim_id uuid references public.extracted_claims(id) on delete set null,
  reviewer_id uuid references public.users(id) on delete set null,
  action text not null, note text,
  before_state jsonb, after_state jsonb,
  created_at timestamptz not null default now()
);
create index reviewer_actions_analysis_idx on public.reviewer_actions (analysis_id, created_at);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  actor_email text,
  action text not null, target_type text not null, target_id text,
  before_state jsonb, after_state jsonb, ip text,
  created_at timestamptz not null default now()
);
create index audit_logs_target_idx on public.audit_logs (target_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------------------------------------
-- billing / usage
-- ---------------------------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  plan text not null check (plan in ('free','plus','pro')),
  status text not null default 'active',
  provider text, provider_ref text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id);

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  kind text not null, meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  retain_until timestamptz, deleted_at timestamptz
);
create index usage_events_user_idx on public.usage_events (user_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- retrieval: pgvector embeddings (optional rerank; keyword search is the fallback)
-- ---------------------------------------------------------------------------------------------
create table public.evidence_embeddings (
  id uuid primary key default gen_random_uuid(),
  source text not null, source_record_id text not null,
  content_hash text not null unique,
  content text not null,
  embedding extensions.vector(1536) not null,
  created_at timestamptz not null default now()
);
create index evidence_embeddings_hnsw on public.evidence_embeddings using hnsw (embedding extensions.vector_cosine_ops);

create or replace function public.match_evidence(query_embedding extensions.vector(1536), match_count int default 10)
returns table (id uuid, source text, source_record_id text, content text, similarity float)
language sql stable security invoker set search_path = public, extensions as $$
  select e.id, e.source, e.source_record_id, e.content, 1 - (e.embedding <=> query_embedding) as similarity
  from public.evidence_embeddings e order by e.embedding <=> query_embedding limit least(match_count, 50)
$$;

-- retention: call from pg_cron / a scheduled job (service role only)
create or replace function public.purge_expired() returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.analysis_jobs where retain_until is not null and retain_until < now();
  delete from public.credential_checks where retain_until is not null and retain_until < now();
  delete from public.product_checks where retain_until is not null and retain_until < now();
  delete from public.usage_events where retain_until is not null and retain_until < now();
  delete from public.submissions where retain_until is not null and retain_until < now();
end $$;
revoke all on function public.purge_expired() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- ownership helper + public share access (token only)
-- ---------------------------------------------------------------------------------------------
create or replace function public.owns_analysis(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.analysis_jobs j where j.id = a and j.user_id = auth.uid() and j.deleted_at is null)
$$;
revoke all on function public.owns_analysis(uuid) from public;
grant execute on function public.owns_analysis(uuid) to authenticated;

-- Public/anonymous clients may read a report ONLY through this function and only with a valid, unrevoked token.
create or replace function public.get_shared_report(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'job', to_jsonb(j) - 'user_id' - 'submission_id',
    'claims', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('assessment', to_jsonb(a) - 'user_id' - 'original_ai' - 'human_override'))
                        from public.extracted_claims c join public.claim_assessments a on a.claim_id = c.id where c.analysis_id = j.id), '[]'::jsonb),
    'citations', coalesce((select jsonb_agg(to_jsonb(e) - 'user_id' - 'abstract') from public.evidence_items e where e.analysis_id = j.id), '[]'::jsonb))
  from public.share_links s join public.analysis_jobs j on j.id = s.analysis_id
  where s.token = p_token and s.revoked_at is null and j.deleted_at is null and j.status = 'completed'
$$;
revoke all on function public.get_shared_report(text) from public;
grant execute on function public.get_shared_report(text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- ROW LEVEL SECURITY (every table)
-- ---------------------------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.profiles enable row level security;
alter table public.submissions enable row level security;
alter table public.analysis_jobs enable row level security;
alter table public.media_sources enable row level security;
alter table public.transcripts enable row level security;
alter table public.extracted_claims enable row level security;
alter table public.claim_assessments enable row level security;
alter table public.evidence_sources enable row level security;
alter table public.evidence_items enable row level security;
alter table public.claim_citations enable row level security;
alter table public.credential_checks enable row level security;
alter table public.product_checks enable row level security;
alter table public.saved_reports enable row level security;
alter table public.share_links enable row level security;
alter table public.corrections enable row level security;
alter table public.personal_data_requests enable row level security;
alter table public.review_requests enable row level security;
alter table public.reviewer_actions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_events enable row level security;
alter table public.evidence_embeddings enable row level security;

-- owners read their own rows (writes to these happen via the API with the service role)
create policy users_select_own on public.users for select to authenticated using (id = auth.uid() and deleted_at is null);
create policy users_select_admin on public.users for select to authenticated using (public.has_role(array['admin']));
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_select_admin on public.profiles for select to authenticated using (public.has_role(array['admin']));

create policy submissions_select_own on public.submissions for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy submissions_select_admin on public.submissions for select to authenticated using (public.has_role(array['admin']));

create policy jobs_select_own on public.analysis_jobs for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy jobs_select_staff on public.analysis_jobs for select to authenticated using (public.has_role(array['admin','reviewer']));

create policy media_select_own on public.media_sources for select to authenticated using (public.owns_analysis(analysis_id));
create policy media_select_admin on public.media_sources for select to authenticated using (public.has_role(array['admin']));

create policy transcripts_select_own on public.transcripts for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy transcripts_select_staff on public.transcripts for select to authenticated using (public.has_role(array['admin','reviewer']));

create policy claims_select_own on public.extracted_claims for select to authenticated using (user_id = auth.uid());
create policy claims_select_staff on public.extracted_claims for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy assess_select_own on public.claim_assessments for select to authenticated using (user_id = auth.uid());
create policy assess_select_staff on public.claim_assessments for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy evidence_select_own on public.evidence_items for select to authenticated using (user_id = auth.uid());
create policy evidence_select_staff on public.evidence_items for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy claim_cit_select_own on public.claim_citations for select to authenticated using (public.owns_analysis(analysis_id));
create policy claim_cit_select_staff on public.claim_citations for select to authenticated using (public.has_role(array['admin','reviewer']));

-- evidence source health is public operational info (no user data): readable by signed-in users
create policy evidence_sources_read on public.evidence_sources for select to authenticated using (true);

create policy cred_select_own on public.credential_checks for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy cred_insert_own on public.credential_checks for insert to authenticated with check (user_id = auth.uid());
create policy cred_delete_own on public.credential_checks for delete to authenticated using (user_id = auth.uid());
create policy prod_select_own on public.product_checks for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy prod_delete_own on public.product_checks for delete to authenticated using (user_id = auth.uid());

create policy saved_select_own on public.saved_reports for select to authenticated using (user_id = auth.uid());
create policy saved_insert_own on public.saved_reports for insert to authenticated with check (user_id = auth.uid() and public.owns_analysis(analysis_id));
create policy saved_delete_own on public.saved_reports for delete to authenticated using (user_id = auth.uid());

create policy share_select_own on public.share_links for select to authenticated using (user_id = auth.uid());
create policy share_insert_own on public.share_links for insert to authenticated with check (user_id = auth.uid() and public.owns_analysis(analysis_id));
create policy share_update_own on public.share_links for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy corr_select_own on public.corrections for select to authenticated using (user_id = auth.uid());
create policy corr_insert_own on public.corrections for insert to authenticated with check (user_id = auth.uid() and public.owns_analysis(analysis_id));
create policy corr_select_admin on public.corrections for select to authenticated using (public.has_role(array['admin']));
create policy corr_update_admin on public.corrections for update to authenticated using (public.has_role(array['admin'])) with check (public.has_role(array['admin']));

create policy pdr_select_own on public.personal_data_requests for select to authenticated using (user_id = auth.uid());
create policy pdr_select_admin on public.personal_data_requests for select to authenticated using (public.has_role(array['admin']));
create policy pdr_update_admin on public.personal_data_requests for update to authenticated using (public.has_role(array['admin'])) with check (public.has_role(array['admin']));

create policy review_select_staff on public.review_requests for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy review_update_staff on public.review_requests for update to authenticated using (public.has_role(array['admin','reviewer'])) with check (public.has_role(array['admin','reviewer']));
create policy ractions_select_staff on public.reviewer_actions for select to authenticated using (public.has_role(array['admin','reviewer']));
create policy ractions_insert_staff on public.reviewer_actions for insert to authenticated with check (public.has_role(array['admin','reviewer']) and reviewer_id = auth.uid());

create policy audit_select_admin on public.audit_logs for select to authenticated using (public.has_role(array['admin']));

create policy subs_select_own on public.subscriptions for select to authenticated using (user_id = auth.uid());
create policy subs_select_admin on public.subscriptions for select to authenticated using (public.has_role(array['admin']));
create policy usage_select_own on public.usage_events for select to authenticated using (user_id = auth.uid() and deleted_at is null);
create policy usage_select_admin on public.usage_events for select to authenticated using (public.has_role(array['admin']));

create policy embeddings_select_staff on public.evidence_embeddings for select to authenticated using (public.has_role(array['admin','reviewer']));

-- audit_logs and reviewer_actions are append-only for clients: no update/delete policies exist.
-- Anonymous (anon) role has NO policies on any table: public share access is only via get_shared_report(token).

-- ---------------------------------------------------------------------------------------------
-- private storage buckets + policies (user files live under "<user_id>/...")
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('uploads', 'uploads', false, 52428800, array['text/plain','text/vtt','application/x-subrip','application/json']),
  ('label-images', 'label-images', false, 6291456, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false;

create policy "uploads owner read" on storage.objects for select to authenticated
  using (bucket_id in ('uploads','label-images') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "uploads owner insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('uploads','label-images') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "uploads owner update" on storage.objects for update to authenticated
  using (bucket_id in ('uploads','label-images') and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id in ('uploads','label-images') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "uploads owner delete" on storage.objects for delete to authenticated
  using (bucket_id in ('uploads','label-images') and (storage.foldername(name))[1] = auth.uid()::text);
