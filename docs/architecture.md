# TRUVEXA architecture

TRUVEXA ("Question the Claim. Trust the Evidence.") is operated by Cicerah Technologies Limited.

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
