# Truveliq

**Question the Claim. Trust the Evidence.**
AI-Powered Health Claim Verification & Evidence Intelligence for web, iOS and Android. Built by Cicerah Technologies Limited.

> Brand note: the product was formerly named TRUVEXA. Package scope `@truvexa/*`, environment variable names (`TRUVEXA_ENV` etc.; `TRUVELIQ_ENV` is also read first), database names, app/bundle ids and existing migrations intentionally keep the old identifiers. See `docs/rebrand.md`.

Truveliq is an educational fact-checking platform, not medical advice. It classifies claims as *supported*, *partially supported*, *unsupported / insufficient evidence*, *contradicted*, *misleading*, or *unable to assess*, and rates potential harm separately from accuracy. It never fabricates citations and never gives a single "truth percentage".

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js (App Router) website |
| `apps/mobile` | Expo / React Native app (standalone npm project) |
| `apps/api` | FastAPI backend, pipeline, evidence clients |
| `packages/shared` | Shared TS types, labels, typed API client |
| `packages/ui`, `packages/config` | UI components, shared config |
| `supabase/migrations` | Postgres schema, RLS, pgvector |
| `docs/` | Architecture, PRD, API contract, safety policy, deployment |

## Quick start

```bash
cp .env.example .env            # fill in what you have; all keys optional for local dev
npm install                     # web + shared (npm workspaces)
npm run dev:api                 # http://localhost:8000  (needs Python 3.9+)
npm run dev:web                 # http://localhost:3000
cd apps/mobile && npm install && npm run start
```

Without Supabase, set `TRUVEXA_ENV=development` (or `TRUVELIQ_ENV=development`, which takes precedence) and `NEXT_PUBLIC_DEV_AUTH=true` for local-only dev sign-in. Without an AI key the pipeline reports "AI unavailable" instead of inventing results.

See `docs/api-contracts.md` (binding API contract), `docs/safety-policy.md`, and `docs/deployment.md`.
