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
