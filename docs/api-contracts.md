# Truveliq API Contract (v1)

Source of truth for types: `packages/shared/src/types.ts` (TypeScript) — mirrored by Pydantic models in `apps/api`. JSON is **snake_case**. Base path `/api/v1` (a legacy `/v1` alias may also be mounted). OpenAPI at `/openapi.json`, docs at `/docs`.

## Auth
`Authorization: Bearer <Supabase access token>` (HS256, verified with `SUPABASE_JWT_SECRET`).
Dev only (`TRUVEXA_ENV=development` or `TRUVELIQ_ENV=development`, no Supabase configured): `Bearer dev:<email>` is accepted and creates a local dev user; the dev role is `admin` if email ends in `+admin@…`. Must be rejected in production.
Public (no auth): `GET /api/v1/health`, `GET /api/v1/shared/{token}`, `GET /api/v1/evidence/sources`, `POST /api/v1/personal-data-requests`.
Errors: `{"error": {"code": "...", "message": "..."}}` with proper HTTP status.

## Endpoints
| Method | Path | Body → Response |
|---|---|---|
| GET | /api/v1/health | → `{status, env, version}` |
| POST | /api/v1/analyses | `CreateAnalysisRequest` → 202 `CreateAnalysisResponse` (validates URL, 422 `invalid_url`/`unsupported_platform`) |
| GET | /api/v1/analyses?cursor= | → `Paginated<AnalysisJob>` (own only) |
| GET | /api/v1/analyses/{id} | → `AnalysisJob` (poll for progress) |
| GET | /api/v1/analyses/{id}/report | → `Report` (409 until completed) |
| POST | /api/v1/analyses/{id}/transcript | `{transcript}` → `AnalysisJob` (resumes a `needs_transcript` job) |
| POST/DELETE | /api/v1/analyses/{id}/save | → 204 |
| GET | /api/v1/saved | → `Paginated<AnalysisJob>` |
| POST/DELETE | /api/v1/analyses/{id}/share | → `{share_token}` / 204 (private by default) |
| GET | /api/v1/shared/{token} | → `Report` (public, owner-opted-in only) |
| POST | /api/v1/analyses/{id}/corrections | `CorrectionRequest` → 204 (creates admin review item) |
| POST | /api/v1/credentials/check | `CredentialCheckRequest` → `CredentialCheckResponse` |
| POST | /api/v1/supplements/check | `SupplementCheckRequest` → `SupplementReport` |
| POST | /api/v1/personal-data-requests | `PersonalDataRequest` → 204 |
| GET | /api/v1/me | → `UserProfile` |
| PATCH | /api/v1/me/preferences | partial `NotificationPreferences` → `UserProfile` |
| GET | /api/v1/me/export | → JSON of all the user's data |
| DELETE | /api/v1/me | → 204 (deletes account + data) |
| GET | /api/v1/evidence/sources | → `EvidenceSourceStatus[]` |

### Admin (role `admin`, `reviewer` where noted) — prefix `/api/v1/admin`
`GET /users`, `PATCH /users/{id}` (role/plan/suspend), `GET /submissions`, `GET /jobs`, `POST /jobs/{id}/retry`, `GET /failed-ingestions`, `GET /evidence-sources`, `GET /flagged-claims`, `GET /review-queue` (high/severe-harm claims, reviewer ok), `POST /review-queue/{claim_id}/assign`, `POST /review-queue/{claim_id}/decision` (reviewer ok: `{classification?, harm_level?, reviewer_note}` — human override recorded, original AI output preserved), `GET /corrections`, `PATCH /corrections/{id}`, `GET /personal-data-requests`, `PATCH /personal-data-requests/{id}`, `GET /audit-logs`, `GET /analytics`, `GET /subscriptions`, `GET /monitoring`. All admin writes create audit-log rows.

## Job lifecycle
`queued → ingesting → (needs_transcript →) extracting → retrieving → evaluating → completed | failed`.
`needs_transcript` is not an error: the UI must offer manual transcript paste and call `/transcript`.

## Safety invariants (enforced by API, relied on by UIs)
- Never fabricate citations: a citation has `verified_retrieved=true` only if fetched from the source in this run.
- No retrieved evidence → `unsupported_insufficient` or `unable_to_assess`, never `contradicted`.
- `harm_level` is independent of `classification`.
- No numeric "truth score" anywhere.
- Credential `not_verified` is never described as "fake".
- No medical advice; never advise stopping medication.


## Backend additions (v1.1, implemented in apps/api)
Also served: `GET /analyses/{id}/status`, `POST /claims/check` (`{claim_text}` -> `ClaimCheckResponse`; 503 `ai_unavailable` without AI), `POST /credentials/verify`, `POST /products/check`, `GET /reports?saved=true&cursor=`, `GET /reports/{id}`, `POST|DELETE /reports/{id}/save`, `POST /reports/{id}/corrections`, `PATCH /me` (`{display_name}`). Legacy aliases remain: `/credentials/check`, `/supplements/check`, `/saved`, `/analyses/{id}/save|corrections`, and the whole API under `/v1`.
`Report` has `retracted`, `retraction_note`, `analysis_version`; `ReviewStatus` includes `corrected`, `retracted`. Retracted reports are still returned (report and share endpoints) with `retracted=true`.

### Admin payloads
List endpoints return `Paginated<T>` (`{items, next_cursor}`) except `/evidence-sources` (array of `EvidenceSourceStatus`), `/analytics`, `/monitoring` (objects).
* `POST /admin/review-queue/{claim_id}/assign` `{reviewer_id?}` (reviewers may only assign themselves; default self).
* `POST /admin/review-queue/{claim_id}/decision` `{decision: "confirm"|"correct"|"retract", classification?, harm_level?, reviewer_note}`; note required (>=3 chars); `correct` needs classification and/or harm_level; `retract` retracts the whole report. Original AI output is preserved (`original_ai`).
* `POST /admin/reports/{id}/correct` `{claim_id, classification?, harm_level?, explanation?, reviewer_note}`; `POST /admin/reports/{id}/retract` `{note}` (reviewer or admin).
* `PATCH /admin/users/{id}` any of `{role, plan, suspended}`; `PATCH /admin/corrections/{id}` and `/admin/personal-data-requests/{id}` `{status: open|in_progress|resolved|rejected, resolution_note?}`.
* `GET /admin/audit-logs?target_id=&cursor=`; `GET /admin/jobs?status=`.

---
# Phase 2 — Community Evidence Network (all under `/api/v1`)
Types: `packages/shared/src/community.ts`. The Phase 1 supplement *checker* stays at `POST /products/check` (legacy alias `POST /supplements/check` is unchanged). Reserved supplement slugs: `check`.

| Method | Path | Notes |
|---|---|---|
| GET | /supplements?q=&cursor= | Public. Directory search (name, alias, ingredient). `Paginated<SupplementSummary>` |
| GET | /supplements/{slug} | Public. `SupplementProfile`. Evidence fields are empty / `review_status: none` until an evidence review has actually run. |
| POST | /supplements/{slug}/refresh-evidence | admin/reviewer. Runs retrieval + evaluation, records `evidence_review_history`. |
| GET | /supplements/{slug}/experiences?outcome=&cursor= | Public. Published experiences only. |
| GET | /community/experiences?cursor= | Public feed, published only. |
| POST | /community/experiences | Auth. `ExperienceInput` → `MyExperience` (status `published` or `pending_review`; may be 422 `dangerous_advice` rejected outright; 409 `duplicate`). |
| GET | /community/my-experiences | Auth. Own, all statuses. |
| PATCH/DELETE | /community/experiences/{id} | Owner only (403/404 otherwise). Edits re-run screening; delete = soft delete + content scrub. |
| POST | /community/experiences/{id}/report | Auth. `CommunityReportInput` (id in path). |
| POST | /community/adverse-events | Auth. `AdverseEventInput` → `AdverseEventResponse`. No causation is inferred. |
| GET | /community/safety-guidance?country= | Public. `SafetyGuidance` per jurisdiction (US: FDA MedWatch / Safety Reporting Portal). |
| GET | /admin/community/queue?status= | admin/reviewer. `ModerationQueueItem[]` (default pending_review). |
| POST | /admin/community/experiences/{id}/moderate | admin/reviewer. `ModerationDecisionInput` (note required); writes moderation_actions + audit_logs. |
| GET/PATCH | /admin/community/reports(/{id}) | User reports of experiences; PATCH `{status, note}`. |
| GET | /admin/community/adverse-events | Adverse-event submissions. |
| GET | /admin/community/actions | Moderation history. |

## Phase 2 invariants
- No fabricated stats or citations: community counts are computed only from real stored published experiences; evidence citations only from real retrieval (`verified_retrieved`).
- Evidence strength describes research quality, never the truthfulness of a user's story. Ingredient-level vs brand-specific evidence is distinguished (`ingredient_level_only`).
- Community summary always carries the self-selected caveat; no percentages when `small_sample`; no rankings by testimonial count/positivity.
- Content advising abandoning prescribed medication is rejected; cure claims, affiliate links/promo codes without disclosure, personal attacks, and PII are flagged → `pending_review`.
- Duplicate (same author+supplement+near-identical text), honeypot (`website`), rate limit, account-age checks.
- Public responses never include author_id, email, label image, or hidden/pending content.

## Phase 2 backend notes (apps/api)
* `GET /community/experiences?outcome=&cursor=` and `GET /supplements/{slug}/experiences?outcome=&cursor=` accept `outcome`; newest first, published only.
* `PATCH /admin/community/reports/{id}` body `{status: "open"|"in_review"|"resolved"|"dismissed", note?}`; `GET /admin/community/reports?status=`, `/adverse-events`, `/actions`, `/queue?status=` return JSON arrays.
* `MyExperience` also has `ingredients: string | null` (author-provided ingredients text); public `Experience` does not.
* `POST /community/experiences` -> 201 (`published` or `pending_review`); errors: 422 `dangerous_advice`, `consent_required`, `disclosure_details_required`, `invalid_submission` (honeypot), `invalid_image`; 409 `duplicate`; 429 `rate_limited`.
* `POST /supplements/{slug}/refresh-evidence` returns `{id, status, message, retrieved_count, ai_provider, created_at, profile}`; status is `completed | no_ai | no_records | retrieval_failed | evaluation_failed`.
* `GET /community/safety-guidance?country=&severity=` (severity optional; `serious`/`life_threatening` returns urgent-care wording).
* Moderation `POST /admin/community/experiences/{id}/moderate` `{action: approve|reject|remove|restore, note}` returns `ModerationQueueItem`; `restore` returns an item to the status it had before removal/rejection.

---
# Phase 3 — Evidence Watch (all under `/api/v1`)
Types: `packages/shared/src/watch.ts`. Auth required unless stated.

| Method | Path | Notes |
|---|---|---|
| GET | /watch/dashboard | `WatchDashboard` |
| GET/POST | /watch/subscriptions | list / `FollowRequest` → `WatchSubscription` (idempotent per target) |
| DELETE | /watch/subscriptions/{id} | unfollow, 204, owner only |
| GET | /watch/updates?q=&source=&change_type=&supplement=&followed_only=&sort=&cursor= | `Paginated<ResearchUpdate>`; excludes duplicates |
| GET | /watch/alerts?q=&supplement=&followed_only=&status=&sort=&cursor= | `Paginated<SafetyAlert>`; public read allowed (no auth) for alerts, but `followed_only` needs auth |
| GET | /watch/alerts/{id} | `SafetyAlert` |
| GET | /watch/sources | public. `SourceMonitorStatus[]` — status `connected` ONLY after a real successful run |
| GET | /supplements/{slug}/assessment-history | public. Published `AssessmentVersion[]` (versioned history); staff also see drafts via admin |
| GET | /notifications?unread=&cursor= | `Paginated<Notification>` |
| POST | /notifications/{id}/read, /notifications/read-all | 204 |
| GET/PUT | /notifications/preferences | `WatchNotificationPreferences` (per category: in_app, email frequency, push) |
| POST/DELETE | /notifications/push-tokens(/{token}) | Expo push token registration |
| POST | /community/experiences/{id}/follow-ups | owner only. `ExperienceFollowUpInput` → `ExperienceRevision`. Original preserved (revision 0). Follow-ups are screened like new content. |
| GET | /community/experiences/{id}/revisions | owner: all; public: only for published experiences, screened-published revisions |
| Admin | GET /admin/watch/ingestion-runs, POST /admin/watch/ingest/{source}, GET /admin/watch/assessment-reviews, POST /admin/watch/assessment-reviews/{id}/decision (`ReviewDecisionInput`, reviewer/admin, note required), POST /admin/watch/alerts/{id}/status, GET /admin/watch/deliveries | writes audit_logs |
| Cron | POST /internal/cron/{job} (jobs: ingest, match, digest-daily, digest-weekly, deliver, expire-alerts) | header `X-Cron-Secret` == `CRON_SECRET`; not user-callable |

## Phase 3 invariants
- A new publication NEVER changes a published classification. It creates a `ResearchUpdate` and, when material, a `draft`/`pending_clinical_review` `AssessmentVersion`; only reviewer approval publishes it (previous version → `superseded`).
- Never claim a source is monitored unless a real run succeeded; otherwise `pending`/`error` with the reason.
- Safety alerts: conservative matching; `possible_name_match` is shown as unverified. Safety alerts are prioritized above research in every list/digest/notification ordering.
- Notifications: dedupe key per (user, category, target); per-category opt-out and frequency respected; safety alerts may be immediate; research defaults to weekly digest; every delivery attempt logged with status; never claim delivery without a provider confirmation.
- Follow-ups never reinterpret an outcome as causation.

## Phase 3 backend notes (apps/api)
* Extra endpoints: `GET /watch/updates/{id}` -> `ResearchUpdate`; `GET /watch/alerts?authority=&jurisdiction=` (substring / exact ISO filters; default `status=active`, `status=all` allowed; `sort=newest|confidence`); `GET /notifications/unread-count` -> `{count}`; `GET /community/experiences/{id}/revisions` is public for published experiences (owner sees all, incl. held follow-ups). Public `Experience` has `has_follow_ups: boolean`.
* `POST /watch/subscriptions`: `ingredient|product` need `supplement_slug` (404 if unknown); `benefit_claim` needs `benefit` (optional `supplement_slug`); `analyzed_claim` needs an owned `analysis_id` (optional `claim_id`). Idempotent per target.
* Admin: `GET /admin/watch/assessment-reviews[?status=]` -> `AssessmentVersion[]` (default `pending_clinical_review`; the current published version is resolvable via `GET /supplements/{slug}/assessment-history` by slug+outcome); `POST .../{id}/decision` `{decision: "approve"|"reject", note}` (note required, reviewer/admin); `POST /admin/watch/alerts/{id}/status` `{status, note?}` (admin); `GET /admin/watch/ingestion-runs` -> array `{id, source, status, attempt, triggered_by, started_at, finished_at, items_fetched, items_new, items_duplicate, items_skipped, error, cursor_before, cursor_after}`; `POST /admin/watch/ingest/{source}`; `GET /admin/watch/deliveries[?status=]` -> array `{id, notification_id, user_id, channel, status, frequency, attempts, attempted_at, next_attempt_at, error, provider_response}`. Delivery status values: `sent | failed | skipped_opt_out | skipped_not_configured | deduped | pending`.
* Cron: `POST /api/v1/internal/cron/{job}` (also `/internal/cron/{job}`), header `X-Cron-Secret`; 404 when `CRON_SECRET` is unset, 403 on mismatch.
* Follow-up errors: 422 `dangerous_advice`, 404 for non-owners, 403 if removed by moderators. `ExperienceRevision.notice` carries the personal-report notice (plus a pointer to `/community/safety-guidance` when `new_side_effects` is set).
* Rate limits: `watch_actions_per_hour_user` on follow/unfollow/preferences/tokens/read-all, 20/hour on follow-ups.
