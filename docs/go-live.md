# Go live: Supabase + Vercel

You create the accounts and type the keys. Never paste secret keys into chat or commit them.

## 1. Supabase (database and sign-in)
1. Create a project at supabase.com (pick the region nearest your users).
2. Apply the database. Copy all migrations to the clipboard, paste into **SQL Editor**, Run:
   `cat supabase/migrations/*.sql | pbcopy`
   Run this once, on an empty project.
3. **Authentication → URL Configuration**
   - Site URL: `https://truvexa-web.vercel.app`
   - Redirect URL: `https://truvexa-web.vercel.app/auth/callback**`
4. **Project Settings → API / API Keys**, note:
   - Project URL
   - Publishable (or legacy `anon`) key — safe for the browser
   - Secret (or legacy `service_role`) key — server only
   - Legacy JWT secret — only if the project still signs tokens with it (new projects don't need it)

Supabase's built-in email sender is heavily rate limited. Configure custom SMTP before inviting users.

## 2. API on Vercel (project `truveliq-api`, already created)
In **truveliq-api → Settings → Environment Variables** (Production), add (mark keys as Sensitive):

| Name | Value |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | secret / service_role key |
| `ANTHROPIC_API_KEY` | your Anthropic key |
| `NCBI_EMAIL` | contact email sent to PubMed |
| `SUPABASE_JWT_SECRET` | only for legacy projects that sign with a shared secret |

Already set: `TRUVEXA_ENV`, `CORS_ORIGINS`, `NEXT_PUBLIC_SITE_URL`, `AI_PROVIDER`, `CRON_SECRET`.

Deploy (from the repository folder) and check:
```bash
cd apps/api && npx vercel@latest --prod
curl https://truveliq-api.vercel.app/api/v1/health
```
Until the Supabase variables are set, the API deliberately returns 500 rather than running without sign-in.
Deploys are manual: Git auto-deploy is disconnected for this project.

### Limits of running on Vercel
- An analysis runs inside the request (about 4–5 minutes maximum). Longer jobs are marked failed.
- Rate limits are per function instance, so they are weaker than on a single server.
- Request bodies are limited to 4.5 MB, so large label images are rejected.
- Scheduled monitoring is not set up, and a full ingest can exceed the time limit.
- Vercel's Hobby plan is for non-commercial use; check your team's plan before launch.

## 3. Website on Vercel (project `truvexa-web`)
`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL` are already set. Add:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable / anon key |

Do **not** set `NEXT_PUBLIC_DEV_AUTH`. Redeploy from the repository root: `npx vercel@latest --prod`

## 4. First admin
Sign up on the website, then in the Supabase SQL Editor:
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## 5. Check
Sign up and confirm email → check a claim by pasting a transcript → open the report →
supplement directory loads → `/admin` opens.

## Later
Scheduled monitoring (`POST /api/v1/internal/cron/{job}` with `X-Cron-Secret`, see `evidence-watch.md`),
email (`RESEND_API_KEY`, `EMAIL_FROM`), push credentials, custom domain, legal review.
