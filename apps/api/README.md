# Truveliq API

FastAPI backend for Truveliq (Cicerah Technologies Limited). Contract: `docs/api-contracts.md`, types: `packages/shared/src/types.ts`.

```bash
./run-dev.sh            # creates .venv, installs, serves http://localhost:8000 (docs at /docs)
.venv/bin/python -m pytest -q
.venv/bin/ruff check app tests
```

Config comes from the repo-root `.env` (see `/.env.example`). Python >= 3.9.

* No AI key: the pipeline fails honestly with `ai_unavailable`; nothing is invented.
* No Supabase vars: SQLite file store at `apps/api/.data/truvexa.db` (`TRUVEXA_STORE=memory` for ephemeral). With `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`: PostgREST store (apply `supabase/migrations/*.sql` first).
* Dev auth: `Authorization: Bearer dev:you@example.com` only when `TRUVEXA_ENV=development` (or `TRUVELIQ_ENV`, read first); `+admin@` emails are admins. Rejected in production. Dev bearer is for the local store (it does not create `auth.users` rows).
* Optional keys: `YOUTUBE_API_KEY` (metadata), `META_OEMBED_TOKEN` (Instagram/Facebook metadata), `NCBI_API_KEY`/`NCBI_EMAIL`, `OPENAI_API_KEY` (embedding rerank), model ids via `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`) / `OPENAI_MODEL` (default `gpt-4o`).
* Brand: the API serves "Truveliq API" (formerly TRUVEXA). Env var names, the `truvexa.db` dev file, the `truvexa-api` project name and DB names are intentionally unchanged; see `docs/rebrand.md`.
* Layout: `app/{routers,services,adapters,ai,evidence,store}`; `services/pipeline.py` is the A-D pipeline; `services/jobs.py` is the swappable job-runner interface.
