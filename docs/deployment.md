# Deployment

## Supabase
1. Create a project. Apply `supabase/migrations/*.sql` (`supabase db push`). The migration enables `pgcrypto` and `vector`, creates tables, RLS, the signup trigger, `has_role()`, `get_shared_report(token)`, and private buckets `uploads` / `label-images`. (It has not been executed against a live database in this repo's CI; run it in a staging project first.)
2. Auth: enable email (and providers you need). New projects sign tokens with asymmetric keys, verified from `SUPABASE_URL`; only legacy projects need `SUPABASE_JWT_SECRET`. Step-by-step (current setup: API and web both on Vercel): [go-live.md](go-live.md).
3. Create the first admin: sign up, then `update public.profiles set role='admin' where email='you@…';`.
4. Optional: schedule `select public.purge_expired();` (pg_cron) to enforce `retain_until`.

## API (Render / Fly / Railway)
Build from `apps/api/Dockerfile` (context `apps/api`). Set: `TRUVEXA_ENV=production` (or `TRUVELIQ_ENV=production`, which takes precedence), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` (legacy projects only), `CORS_ORIGINS` (your web origin), `ANTHROPIC_API_KEY` + `ANTHROPIC_MODEL` (and/or OpenAI), optional `NCBI_API_KEY`, `NCBI_EMAIL`, `YOUTUBE_API_KEY`, `META_OEMBED_TOKEN`. The app refuses to start in production without the Supabase variables. Run ONE instance until the job runner and rate limiter are moved to shared infrastructure. Health check: `/api/v1/health`. Never set `NEXT_PUBLIC_DEV_AUTH` / `EXPO_PUBLIC_DEV_AUTH` in production; dev bearer tokens are rejected there anyway.

## Web (Vercel)
Import `apps/web`; env: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`. Service-role and AI keys must never be added to Vercel client variables.

## Mobile (EAS)
`eas build` with `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` set as EAS env/secrets; submit with `eas submit`.

## Checklist
HTTPS only; CORS restricted; keys in host secret stores; Supabase backups on; review `/api/v1/admin/monitoring` after deploy.

## Evidence Watch (Phase 3)
Apply `supabase/migrations/20261106000000_evidence_watch.sql`. Set `CRON_SECRET` (long random value) and schedule the jobs (Render cron / GitHub Actions / Supabase pg_cron) as described in `docs/evidence-watch.md`. For email set `RESEND_API_KEY` and `EMAIL_FROM` (verified sender domain); for push, the mobile app registers Expo push tokens through `POST /notifications/push-tokens` (optionally set `EXPO_ACCESS_TOKEN`). Keep a single API instance until the job runner, rate limiter and scheduler move to shared infrastructure. Do not set `SCHEDULER_ENABLED=true` on more than one instance.
