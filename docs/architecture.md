# Truveliq architecture

Truveliq ("Question the Claim. Trust the Evidence.") is operated by Cicerah Technologies Limited.

```
web (Next.js, Vercel) ─┐                     ┌─ PubMed E-utilities
mobile (Expo / EAS)  ──┼─ HTTPS /api/v1 ──▶ FastAPI ─┼─ ClinicalTrials.gov v2
                       │   (Supabase JWT)     │      ├─ openFDA (labels, recalls, CAERS)
Supabase Auth ─────────┘                      │      ├─ YouTube Data API / platform oEmbed (metadata only)
                                              │      └─ Anthropic / OpenAI (structured JSON)
                              Supabase Postgres (+pgvector, RLS, Storage)
```

## API (`apps/api`)
* `routers/` thin HTTP layer; `services/` pipeline, supplements, credentials, accounts, audit; `adapters/` per-platform ingestion; `ai/` provider abstraction; `evidence/` real source clients + hub; `store/` repository interface.
* **Store**: `Store` interface with `LocalStore` (SQLite file / memory, dev and tests) and `PostgrestStore` (Supabase, service-role key, server side only). Table names/columns are catalogued in `store/schema.py`; a test asserts they match `supabase/migrations`.
* **Auth**: Supabase HS256 JWT; role/plan/suspension come from `profiles`, not from the token. Dev bearer only when `TRUVEXA_ENV=development`. The service role bypasses RLS, so the API filters by owner on every user query; RLS protects direct client access.
* **Paths**: everything under `/api/v1` (legacy `/v1` alias, and legacy aliases `/credentials/check`, `/supplements/check`, `/saved`, `/analyses/{id}/save`).

## Pipeline (`services/pipeline.py`)
`queued → ingesting → (needs_transcript) → extracting → retrieving → evaluating → completed | failed`, progress/stage_message updated at each step.
1. **Ingest**: validate URL, permitted metadata only (YouTube Data API if key, platform oEmbed; Meta needs an app token). Transcripts: only user-provided or officially authorised; otherwise `needs_transcript` and the user pastes one (`POST /analyses/{id}/transcript`). Timestamps (`[mm:ss]`, SRT, VTT) are preserved.
2. **A. Extract** claims (verbatim wording, speaker, timestamp, condition, treatment, outcome, timeframe, products, credential claims, ad indicators). Claims whose text is not a quote from the transcript are dropped.
3. **B. Retrieve** from PubMed (esearch+efetch, synonym expansion), ClinicalTrials.gov v2 and openFDA concurrently; per-source failures are tolerated and recorded. Keyword ranking, or embedding rerank (pgvector table `evidence_embeddings`) when an embedding key exists. Each record is stored as `evidence_items` with `verified_retrieved=true`, `retrieved_at`, provenance and analysis version. WHO and NIH ODS have no integrated API: they appear as link-only source-health entries.
4. **C. Evaluate** per claim with the LLM (human vs animal, sample size, conflicts, support for the EXACT claim), then deterministic guardrails (`services/safety.py`).
5. **D. Report**: `Report` assembled from `analysis_jobs` + `extracted_claims` + `claim_assessments` + `evidence_items`; includes limitations, `ai_provider`, `analysis_version`, medical disclaimer.

`JobRunner` (`services/jobs.py`) is the seam: `InProcessJobRunner` runs on the server loop; replace `enqueue()` with a queue producer and call `Pipeline.run(id)` from a worker. Jobs interrupted by a restart are re-enqueued at startup. Rate limiting is in-process (swap for Redis when scaling out).

## Data model
`users`/`profiles` → `submissions` → `media_sources`, `transcripts`, `analysis_jobs` → `extracted_claims` → `claim_assessments` (+`original_ai` immutable snapshot, `human_override`), `evidence_items`, `claim_citations`; `credential_checks`, `product_checks`, `saved_reports`, `share_links`, `corrections`, `personal_data_requests`, `review_requests`, `reviewer_actions`, `audit_logs`, `evidence_sources`, `usage_events`, `subscriptions`, `evidence_embeddings`. Retention fields (`retain_until`, `deleted_at`), versioning (`analysis_version`) and provenance are present on the relevant tables.

## SSRF and prompt-injection defence
* Outbound HTTP only through `net.safe_get/post` with an https host allow-list; redirects are not followed; user URLs are only ever passed as a parameter to allow-listed oEmbed/API hosts.
* Transcripts, evidence text and user text are untrusted data: wrapped in delimiters, system prompts forbid following them, output is schema-validated (retry on invalid), unknown citation ids are stripped, injection-like patterns are flagged (`injection_flagged`, shown in report limitations) and, regardless, cannot change verdicts because guardrails run after the model.

## Phase 2: Community Evidence Network (`app/routers/community*.py`, `app/services/community/`)
* **Tables** (migration `20261105000000_community_evidence_network.sql`): `supplements`, `supplement_ingredients`, `supplement_products`, `supplement_evidence`, `evidence_review_history`, `supplement_experiences`, `experience_outcomes`, `experience_disclosures`, `experience_adverse_events`, `community_reports`, `moderation_actions`. RLS on all; owners edit only their rows; moderation needs `reviewer`/`admin` via `has_role()`. Public read is through views `public_supplements`, `public_supplement_evidence`, `public_experiences` (published rows, safe columns only: no author id, email, label image, flags or moderator notes). Direct-client column grants stop users setting status/moderation fields; publishing is decided server-side. Owner soft delete = `soft_delete_experience()` (scrubs text). Direct-client changes are audited by triggers; API actions write `moderation_actions` + `audit_logs` themselves.
* **Seed**: ~40 supplement names, slugs, aliases, category and ingredient names only (same data in the SQL seed and the dev store seeder `services/community/seed_data.py`). No claims, statistics or citations; `review_status='none'`; slug `check` is reserved.
* **Screening** (`screening.py`, deterministic): dangerous advice about prescribed medication -> 422 `dangerous_advice`; cure claims, links/promo codes, undisclosed-sponsorship wording, personal attacks, PII (email/phone/address/full name), suspicious formatting, unknown supplement, new account (<`NEW_ACCOUNT_HOLD_HOURS`, default 24) -> `pending_review`. Duplicate (same author+supplement, hash or >=0.85 shingle overlap) -> 409. Honeypot `website`, per-user/IP rate limits, 3 distinct user reports auto-hold a post.
* **Evidence matching** (`evidence_match.py`): per supplement, PubMed + ClinicalTrials.gov + openFDA retrieval (ingredient level) then LLM evaluation; NIH ODS and NCCIH are link-only. Strength is capped deterministically from the cited records (no cited record -> `insufficient`; `strong` needs >=2 human records incl. an SR/RCT; `evidence_against` needs cited human evidence). Unknown citation ids are stripped. No sources / no records / no AI key -> a history row with an honest status (`retrieval_failed`, `no_records`, `no_ai`, `evaluation_failed`) and no stored review. Experience evidence notes only reuse the stored review (never generated per post); the user's text is only used, delimited as untrusted, to extract a short benefit phrase.
* **Label images** go to the private `label-images` bucket (Supabase storage via service role, or `.data/label-images` locally); the path is stored, never returned.

## Phase 3: Evidence Watch (`app/watch/`, `app/routers/watch*.py`, `app/routers/cron.py`)
Connectors (PubMed, ClinicalTrials.gov, openFDA enforcement, FDA RSS x2, WHO RSS; NIH ODS/NCCIH pending) -> `IngestionService` (cursor, retry/backoff, run rows, dedupe) -> `research_updates` / `regulatory_safety_alerts` -> `WatchEngine` (matching, change type, AI appraisal producing `pending_clinical_review` versions only, reviewer decisions) -> `NotificationService` (preferences, dedupe, in-app rows, email/push providers behind interfaces, deliveries log, digests). Jobs are exposed at `/internal/cron/{job}` (X-Cron-Secret) and an optional asyncio scheduler. New tables: `evidence_watch_subscriptions`, `research_ingestion_runs`, `research_updates`, `evidence_assessment_versions`, `regulatory_safety_alerts`, `notification_preferences`, `notifications`, `notification_deliveries`, `community_experience_revisions`, `push_tokens` (migration `20261106000000_evidence_watch.sql`; RLS, immutability trigger on published assessments, audit triggers, retention). Details: `docs/evidence-watch.md`.
