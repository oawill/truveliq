# TRUVEXA API Contract (v1)

Source of truth for types: `packages/shared/src/types.ts` (TypeScript) — mirrored by Pydantic models in `apps/api`. JSON is **snake_case**. Base path `/api/v1` (a legacy `/v1` alias may also be mounted). OpenAPI at `/openapi.json`, docs at `/docs`.

## Auth
`Authorization: Bearer <Supabase access token>` (HS256, verified with `SUPABASE_JWT_SECRET`).
Dev only (`TRUVEXA_ENV=development`, no Supabase configured): `Bearer dev:<email>` is accepted and creates a local dev user; the dev role is `admin` if email ends in `+admin@…`. Must be rejected in production.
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
