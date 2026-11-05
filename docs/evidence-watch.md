# Truveliq Evidence Watch (Phase 3)

Evidence Watch monitors official sources for new research and safety notices about directory supplements, detects changes conservatively, and notifies people who follow them. It never changes a published assessment by itself and never claims a source is monitored unless a real run succeeded.

## Source status (verified by fetching each URL on 2026-11-04 from the build sandbox)
| Source (`MonitoredSource`) | Method | Status rule | Finding |
|---|---|---|---|
| `pubmed` | NCBI E-utilities `esearch` (`datetype=edat`, `mindate` cursor) + `efetch` | connected after a successful run | Live run OK: 23 records for 3 supplements. |
| `clinicaltrials` | ClinicalTrials.gov API v2, `filter.advanced=AREA[LastUpdatePostDate]RANGE[cursor,MAX]` | connected after a successful run | Live run OK: 21 records. |
| `fda` (3 connectors) | (a) openFDA `/food/enforcement.json` filtered to `product_description:"dietary supplement"` (cursor `report_date`); (b) FDA Recalls, Market Withdrawals & Safety Alerts RSS `https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/recalls/rss.xml`; (c) FDA MedWatch RSS `.../rss-feeds/medwatch/rss.xml` | connected after successful runs | All three returned HTTP 200 and parsed. The "dietary-supplements" RSS path we guessed returns 404 and is not used. Notices that are not supplement-related are skipped (e.g. 17 of 20 recall items, 20 of 20 MedWatch items in the live run). CAERS adverse-event data is NOT ingested as alerts: those are unverified voluntary reports, not regulatory notices; CAERS stays in on-demand evidence retrieval. |
| `who` | WHO news RSS `https://www.who.int/rss-feeds/news-english.xml` | connected after a successful run | HTTP 200. It is general corporate news, not a product-alert feed (WHO medical-product-alert feed URLs we tried returned 404). Items only surface if they explicitly name a directory ingredient in the title (or repeatedly in the text). |
| `nih_ods` | none (link-only) | **pending** | ODS documents a fact-sheet API (`ods.od.nih.gov/api`), but every request to the API and to `rss.aspx` returned HTTP 403 from our servers (also with a browser-like User-Agent). We do not try to bypass the block. Link-only references remain. |
| `nccih` | none (link-only) | **pending** | No official RSS/API found; `/rss`, `/news/rss`, `/news/press-releases/rss.xml`, `/feeds/news.xml` all returned HTTP 404. |

`GET /watch/sources` computes status from stored `research_ingestion_runs`: `connected` only when the latest run of every real connector of that source succeeded (or at least one succeeded and none failed); `error` with the last error when a latest run failed; `pending` with a reason when there is no functioning official access or no run has completed yet. Pending sources create no runs.

## Engine
* **Connectors** (`app/watch/connectors/`): `SourceConnector.fetch(queries, cursor)` returns items and a new cursor. Cursor = last successful run's `cursor_after` (date, report date or last pubDate). Each attempt writes a `research_ingestion_runs` row (`running` -> `succeeded|failed`), up to `INGEST_MAX_ATTEMPTS` with exponential backoff, a per-run timeout, errors recorded and never raised.
* **Queries**: every live directory supplement (name, aliases, ingredients); followed supplements are queried first.
* **Duplicates**: same `(source, source_id)` is skipped; otherwise normalized DOI, normalized URL, then title hash mark the new row `duplicate_of` the original (kept for provenance, excluded from lists). Provenance = `{source, query, ingestion_run_id}` and `retrieved_at`.
* **Matching** (`match` job): a supplement term must be in the title, or appear at least twice in the abstract. Animal / in-vitro items become `no_material_change`; safety wording in the title becomes `safety_updated`; strong designs on a covered topic become `requires_expert_review`; outcome overlap becomes `potentially_relevant`; otherwise `new_research`. These notes never say a single study proves or disproves anything.
* **AI-assisted appraisal** (only with an AI key): the model compares new records with the current published `AssessmentVersion` and may cite only retrieved ids (stored evidence ids + new update ids). A change needs a cited NEW record; strength is capped by the cited records; unknown ids are stripped; overclaiming sentences are removed. The result is a `pending_clinical_review` version (version + 1, `supersedes_id`) and the triggering update becomes `assessment_strengthened|assessment_weakened`. **Without an AI key no appraisal runs** and the update note says so. The first appraisal imports the Phase 2 stored evidence as version 1 (marked as imported, not clinically reviewed).
* **Reviewer decision** `POST /admin/watch/assessment-reviews/{id}/decision` (note required): approve publishes the new version, marks the old one `superseded` (history preserved), links the outcome into the supplement's evidence, notifies followers and writes `audit_logs`; reject keeps the published version.
* **Safety alerts**: official notices become `regulatory_safety_alerts`. Matching: `verified` = exact product name + manufacturer equal a `supplement_products` record; `ingredient_match` = a directory name/alias/ingredient is named in the product names or title; `possible_name_match` = fuzzy or named only in the body, always labelled unverified in the UI text and notifications. Similarly named products are never merged. Alerts expire after `ALERT_ACTIVE_DAYS` (default 180) or when the notice says terminated/withdrawn; an "UPDATE:" notice supersedes the earlier one. Lists show `active` by default; safety notifications are generated before research ones.

## Notifications
Categories: `official_safety_alert`, `new_research`, `material_evidence_change`, `followed_product_update`, `community_follow_up`. Defaults: in-app on for all; **email off for every category until the user sets a frequency**; push only for official safety alerts (and only if a device registered via `POST /notifications/push-tokens`). Followers of an ingredient/product get `followed_product_update` (and `official_safety_alert`, `material_evidence_change`); benefit follows get `new_research`.
Every channel attempt is a `notification_deliveries` row: `sent` (only after a provider success response with an id: Resend message id / Expo ticket id), `failed` (retried with exponential backoff up to `DELIVERY_MAX_ATTEMPTS` when transient), `skipped_opt_out`, `skipped_not_configured`, `deduped` (dedupe key `(user, category/target)`), plus internal `pending`. In-app "sent" means the row was stored. Daily/weekly email is delivered by digest jobs: one message per user, safety alerts listed first.

## Credentials and env vars
| Var | Needed for |
|---|---|
| `NCBI_API_KEY`, `NCBI_EMAIL` | optional, faster/identified PubMed access |
| `ANTHROPIC_API_KEY`/`OPENAI_API_KEY` (+ `ANTHROPIC_MODEL`/`OPENAI_MODEL`) | AI-assisted appraisal (otherwise skipped) |
| `RESEND_API_KEY` + `EMAIL_FROM` | email delivery (otherwise `skipped_not_configured`) |
| `EXPO_ACCESS_TOKEN` | optional, authenticated Expo push |
| `CRON_SECRET` | enables `/internal/cron/{job}` (unset = endpoint disabled/404) |
| `SCHEDULER_ENABLED=true` | optional in-process scheduler for local use |
| `NEXT_PUBLIC_SITE_URL` | links in email digests |
| `ALERT_ACTIVE_DAYS`, `INGEST_*`, `DELIVERY_MAX_ATTEMPTS` | tuning (see `app/config.py`) |
FDA, openFDA, PubMed (without key), ClinicalTrials.gov, WHO RSS need no credentials.

## Scheduling in production
Call `POST https://API_HOST/api/v1/internal/cron/{job}` with header `X-Cron-Secret: $CRON_SECRET`. Jobs: `ingest` (every 6 h; it can take several minutes with the full directory because PubMed is rate limited, so give the HTTP client a long timeout), `match` (every 15 min: matching, AI appraisal, notification generation), `deliver` (every 5 min: immediate email/push and retries), `digest-daily` (08:00 UTC), `digest-weekly` (Mon 08:00 UTC), `expire-alerts` (daily).
* **Render cron job**: `curl -fsS -m 900 -X POST -H "X-Cron-Secret: $CRON_SECRET" $API_URL/api/v1/internal/cron/ingest`.
* **GitHub Actions**: a `schedule:` workflow running the same curl with the secret in `secrets.CRON_SECRET`.
* **Supabase pg_cron + pg_net**: `select cron.schedule('truvexa-ingest','0 */6 * * *', $$select net.http_post(url:='https://API_HOST/api/v1/internal/cron/ingest', headers:='{"X-Cron-Secret":"..."}'::jsonb, timeout_milliseconds:=300000)$$);` (keep the secret in Vault).
Local: `SCHEDULER_ENABLED=true` runs the same jobs from an asyncio loop (single process only).

## Honest gaps
Matching is lexical and conservative, so it will miss synonyms and misses are possible; WHO's feed is mostly irrelevant news; NIH ODS and NCCIH are not monitored; web deep-link paths in digests are conventions to confirm with the web app; the SQL migration has not been run on a real Postgres; the in-process job runner and scheduler assume a single API instance.
