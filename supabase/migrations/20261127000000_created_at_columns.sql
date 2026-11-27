-- The API's data layer orders by created_at by default. These tables lacked the column,
-- which makes PostgREST reject the query (for example when reading notification preferences).
alter table public.evidence_sources add column if not exists created_at timestamptz not null default now();
alter table public.research_ingestion_runs add column if not exists created_at timestamptz not null default now();
alter table public.notification_preferences add column if not exists created_at timestamptz not null default now();
