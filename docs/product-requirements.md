# TRUVEXA Web — Product Requirements (v0.1)

TRUVEXA (Cicerah Technologies Limited): "Question the Claim. Trust the Evidence." AI health-claim verification. This document covers the website in `apps/web`. API contract: `docs/api-contracts.md`; shared types: `packages/shared`.

## Principles (non-negotiable)
- No universal "truth percentage". Each claim has an evidence classification (6 classes) and a SEPARATE potential-harm level.
- Evidence sources are shown as plain text names, never logos, with the line "Referenced as public sources. TRUVEXA is not affiliated with, endorsed by, or partnered with these organizations."
- Every report is labelled "AI-generated analysis" with its `analysis_version`; retracted reports show a prominent banner with the reviewer note; corrected claims show "Corrected by reviewer".
- Credential `not_verified` is never described as fake; the caveat "absence of a record does not mean someone is not a doctor" is always visible.
- No medical advice; never advise stopping medication. The landing-page sample report is hard-coded, labelled "Demonstration data — not a real analysis", and attributed to no real person or video.

## Stack
Next.js 15 (App Router), TypeScript strict, Tailwind 3, Radix + cva (shadcn-style components in `packages/ui`), lucide-react, Supabase auth (`@supabase/ssr`). Packages: `@truvexa/web`, `@truvexa/ui`, `@truvexa/config` (Tailwind preset, tsconfig bases), `@truvexa/shared` (read-only). All API calls go through the shared `createClient` (admin endpoints, absent from the client, go through one `adminApi` helper in `src/lib/api.ts`).

## Routes
Public: `/`, `/about`, `/pricing`, `/evidence`, `/privacy`, `/terms`, `/medical-disclaimer` (legal pages marked "Draft — pending legal review", each with a `#disputes` anchor), `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/corrections` (POST personal-data-requests), `/shared/[token]`, `/auth/callback`.
Authenticated (middleware redirects to `/login?next=`): `/check` (link tab + "Check a claim by text" tab), `/analyzing/[id]`, `/report/[id]`, `/dashboard`, `/history`, `/saved`, `/verify-doctor`, `/supplements`, `/settings`, `/admin` (role-gated: admin sees all tabs; reviewer sees only the review queue).

## Key behaviours
- Analyzing: polls `getAnalysisStatus`; stepper (ingesting, extracting, retrieving, evaluating) with aria-live; `needs_transcript` shows explanation plus transcript form; `failed` shows the API's honest error and retry.
- Report: claim cards (timestamp, original wording, classification badge with icon, harm badge, confidence, uncertainty, verified facts vs assumptions, missing context, clinician questions), citations with retrieval status/study type/population/links, credential checks, limitations, disclaimer. Save/unsave, share/unshare with copy link, correction modal, Download PDF via browser print dialog (print stylesheet; this is print-to-PDF, not a server-generated file).
- Admin review queue: assign, and decision dialog (confirm / correct / retract) with a required reviewer note, original AI output shown alongside, and the item's audit trail; plus an audit-logs tab.
- Auth: Supabase email/password; optional Google/Apple when `NEXT_PUBLIC_SOCIAL_AUTH=true`. Dev session (`truvexa_dev` cookie `dev:<email>`, sent as bearer) only when `NODE_ENV !== production`, `NEXT_PUBLIC_DEV_AUTH=true`, and Supabase unset.
- Pricing: Free is real; Plus/Pro are labelled "Billing coming soon" with no payment wiring.

## Accessibility and SEO
Landmarks, skip link, visible focus rings, labelled controls, aria-live progress, reduced-motion support, non-colour-only badges (icons plus text). Per-page metadata; authenticated pages are `noindex`.

## Known gaps
- Admin request/response shapes for `/admin/*` are not typed in the contract; tables render generically and action payloads (user patch, decision `{decision, classification?, harm_level?, reviewer_note}`, assign `{reviewer_id}`, correction status) are best-guess.
- Display name cannot be edited (no endpoint). Payments are not implemented.
- Legal text is a draft. No automated tests beyond typecheck, lint, build.

---

# Phase 2 — Community Evidence Network (web)

Contract: Phase 2 section of `docs/api-contracts.md` and `packages/shared/src/community.ts`.

## Routes added or changed
- `/supplements` — public, searchable supplement directory (links prominently to the checker). The Phase 1 checker moved to `/supplements/check` (login required); header/footer/dashboard/app-nav/middleware/sitemap updated.
- `/supplements/[slug]` — public profile: ingredients, common products (not interchangeable), marketed uses, evidence by outcome with an EvidenceStrength badge and applicability note, safety concerns, medication interactions (cautions only), regulatory warnings, community summary, citations, last review date, safety-report entry point. If no evidence review has run, an honest "Evidence review not yet run" state is shown. An "AI-generated, not independently clinically verified" label shows unless `review_status` is `human_reviewed`.
- `/community` — published feed with supplement and outcome filters, testimonial notice on every card, disclosure badge, ingredient-level evidence badge, report-this-story. Date order only: no rankings, stars or "top rated".
- `/community/share` (login) — structured form with honeypot `website`, label upload check (type/size, base64), disclosure, anonymous toggle, two required consents; handles `dangerous_advice` (text kept), duplicate (409), and published vs held-for-review.
- `/community/my-stories` (login) — status, moderation note, screening flags, edit, delete with confirmation.
- `/community/guidelines`, `/community/safety` (public page; submitting needs login; urgent-help notice always visible, repeated for serious/life-threatening).
- `/admin/community` (reviewer/admin) — queue with screening flags and moderate (approve/reject/remove/restore, required note), user reports, adverse-event reports, moderation history. Linked from `/admin`.
- Homepage section "Real People. Real Experiences. Real Research."; Community added to header and footer.

## Rules enforced in UI
Community numbers always carry the self-selected caveat; percentages only when `small_sample` is false; duration distribution shown as labelled bars with text counts; empty states say "No experiences yet"; no demo or fabricated stories, stats or citations.

## Known gaps
- The experience feed endpoint has no outcome filter; the outcome filter is applied client-side on the general feed (server-side when a supplement is chosen).
- Supplement filter options come from the first directory page only.
- Admin report PATCH statuses (`in_review`/`resolved`/`dismissed`) and generic tables for reports, adverse events and history are best-guess pending typed admin shapes.
- Edit form cannot prefill `ingredients` (not returned by the API) and requires consents again.
