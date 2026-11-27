# Go live: Supabase + Render + Vercel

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

## 2. Render (API)
1. render.com → **New → Blueprint** → select the GitHub repository. It reads `render.yaml`.
2. Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (the secret key), `ANTHROPIC_API_KEY`, `NCBI_EMAIL`.
3. Deploy, then open `https://<service>.onrender.com/api/v1/health` — it should return `"status":"ok"`.

## 3. Vercel (website)
In the `truvexa-web` project → **Settings → Environment Variables** (Production):

| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | the Render URL, no trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable / anon key |
| `NEXT_PUBLIC_SITE_URL` | `https://truvexa-web.vercel.app` |

Do **not** set `NEXT_PUBLIC_DEV_AUTH`. Redeploy: `npx vercel@latest --prod`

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
