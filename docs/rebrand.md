# Rebrand: TRUVEXA -> Truveliq

Brand: **Truveliq** (wordmark), company **Cicerah Technologies Limited**, tagline **"Question the Claim. Trust the Evidence."**, positioning **"AI-Powered Health Claim Verification & Evidence Intelligence"**. This was a text/brand migration only: behaviour, data and API compatibility are unchanged. Rollback tag: `pre-truveliq-rebrand`.

## What changed (backend, docs)
* FastAPI title/description (`Truveliq API`, positioning and tagline in OpenAPI metadata).
* Every user-facing string in `apps/api/app`: medical disclaimer, credential caveat, report/limitation text, supplement checker text, community notices and screening messages, safety guidance, evidence-watch notes, error messages, source-status notes.
* AI system prompts: product name only; no safety rule was changed.
* Outbound identification: User-Agent `Truveliq/0.1 (evidence-verification; contact via NCBI_EMAIL)` (the old placeholder URL was dropped; no new domain is assumed), PubMed `tool=truveliq`, logger names `truveliq.*`, new evidence provenance label `truveliq-api`.
* Email: new `app/watch/emails.py` with tidy table-based HTML + plain-text templates (navy `#0B1F3B`, teal `#00A88E`, no images/fonts/external CSS, links from `NEXT_PUBLIC_SITE_URL`, escaped content). Subject `Truveliq — <subject>`, footer `Truveliq — Question the Claim. Trust the Evidence.` Used by immediate notification emails and daily/weekly digests. Resend `from` shows the display name `Truveliq` on the configured `EMAIL_FROM` address (unchanged address; an `EMAIL_FROM` that already contains a display name is left alone). Templates for "analysis completed" and "welcome" exist but are not triggered by the API (analysis-complete is in-app/push only today).
* `TRUVELIQ_ENV` is read first as an alias; `TRUVEXA_ENV` still works. Production behaviour is identical (the dev bearer is still rejected unless the resolved env is `development`).
* Docs: README, `.env.example` comments, architecture, api-contracts, safety-policy, deployment, evidence-watch.

## What intentionally keeps the old name
| Item | Why |
|---|---|
| Env var names `TRUVEXA_ENV`, `TRUVEXA_STORE`, `TRUVEXA_SQLITE_PATH`, `SUPABASE_*`, `NEXT_PUBLIC_*`, `EXPO_PUBLIC_*`, `CRON_SECRET` … | Deployed environments and secrets reference them; renaming breaks running systems. |
| DB table/column names; existing migrations under `supabase/migrations/` | Applied history, never edited. No new migration was needed: no DB default contains the brand name. |
| API paths (`/api/v1`, `/v1`, `/internal/cron/*`), dev bearer scheme `dev:<email>` | API compatibility. |
| Dev SQLite file `apps/api/.data/truvexa.db`, project name `truvexa-api` in `pyproject.toml` | Local data/identifier only. |
| Stored data: past reports, stored disclaimer text, notifications, audit logs, AI-generated evidence summaries and any seed/data containing the old name | Historical records are not rewritten; only new content uses the new text. |
| Package scope `@truvexa/*`, bundle/app ids, URL scheme alias, Vercel project `truvexa-web`, `EMAIL_FROM` address/domain | Changing them needs external coordination (below). |

## Rollback
`git checkout pre-truveliq-rebrand` (or `git revert` the rebrand commits). The change is text-only plus one new module and tests, so reverting restores the previous strings; no data migration is involved.

## Remaining deployment configuration (not done by this change)
1. **Domain and redirects**: do not assume any domain. Only after a new domain is registered and verified, add it to Vercel, set `NEXT_PUBLIC_SITE_URL`/`SITE_URL`-style variables, update `CORS_ORIGINS` on the API and Supabase redirect URLs, then add 301 redirects from the old host.
2. **Email sender**: keep the current verified `EMAIL_FROM` address until the new sending domain passes SPF and DKIM verification in Resend (add DMARC too). Then change `EMAIL_FROM`; the display name `Truveliq` is already applied.
3. **Vercel**: rename the display name / add the new domain in the dashboard; the project name `truvexa-web` can stay (renaming changes the default `*.vercel.app` URL and deployment hooks).
4. **EAS / stores**: update the app display name and store listings; keep bundle identifier/package name and URL scheme unless a new app record is intended (changing them creates a new app in the stores).
5. **Supabase dashboard (manual)**: Authentication > URL Configuration (Site URL, redirect URLs) and Authentication > Email Templates (welcome/confirm/reset/magic link) - Supabase Auth owns these emails, so they are NOT changed by this repository. Also update the project display name if desired.
6. **Cron jobs** that call `/api/v1/internal/cron/*` need no change (paths and secret are unchanged); the example pg_cron job name `truvexa-ingest` in `docs/evidence-watch.md` can stay.
7. Search the dashboards (Resend, Render/Fly, GitHub Actions, monitoring) for the old product name in labels and alert text.
