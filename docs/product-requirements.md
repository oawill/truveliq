# Truveliq Web — Product Requirements (v0.1)

Truveliq (Cicerah Technologies Limited): "Question the Claim. Trust the Evidence." AI health-claim verification. This document covers the website in `apps/web`. API contract: `docs/api-contracts.md`; shared types: `packages/shared`.

## Principles (non-negotiable)
- No universal "truth percentage". Each claim has an evidence classification (6 classes) and a SEPARATE potential-harm level.
- Evidence sources are shown as plain text names, never logos, with the line "Referenced as public sources. Truveliq is not affiliated with, endorsed by, or partnered with these organizations."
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

---

# Phase 3 — Evidence Watch (web)

Contract: Phase 3 section of `docs/api-contracts.md` and `packages/shared/src/watch.ts`.

## Routes (all authenticated; middleware updated)
- `/evidence-watch` — dashboard: followed count, last checked, unread notifications, official safety alerts listed first and visually prominent, followed items, latest research (with the "a new study does not by itself change our assessment" note), assessment changes, source-status panel (connected / pending / error with reason, never assumed), notification preference summary.
- `/evidence-watch/following` — followed items with unfollow, search, type filter, sort, load-more; add-follow control (directory search for ingredient or product, free-text benefit claim, or a claim from a completed analysis). No medical history is collected.
- `/evidence-watch/updates` — research updates: search, source / change-type / supplement / followed-only filters, newest or oldest, cursor load-more. Each item shows source, date, DOI or source id, study type, human vs animal, change-type badge (icon and text), note, original link, retrieved time and provenance.
- `/evidence-watch/alerts` and `/evidence-watch/alerts/[id]` — official alerts with status clearly shown. `possible_name_match` always reads "Unverified possible match — verify the product details yourself"; active alerts sort above others.
- `/notifications` and a bell with unread count in the header and app nav: mark read, mark all read, open the deep link (report, supplement, alert, update, experience).
- `/settings/notifications` — per-category in-app toggle, email frequency, push toggle (noted as for the mobile app), timezone; defaults described; linked from `/settings`.
- `/admin/watch` (reviewer: assessment review queue only; admin: all) — assessment review queue (current published version beside the proposed one, required note), ingestion runs and source health with a run-ingest trigger per source, alert status controls, delivery logs. Linked from `/admin`.

## Follow and history
Follow/Unfollow on supplement profiles (ingredient), on each evidence-by-outcome row (benefit claim), and on report claim cards (analyzed claim); signed-out users get a sign-in prompt. Supplement profiles show "Evidence assessment history" with an honest empty state. `/community/my-stories` has "Add a follow-up" and a revision timeline (revision 0 preserved) with the "personal report, not proof of causation" notice; public cards have a "Check for follow-ups" control.

## Known gaps
- No "has follow-ups" flag exists on public `Experience`, so the public card control loads the history on demand rather than appearing only when follow-ups exist.
- Alerts have no authority/jurisdiction query parameter; that filter applies to loaded items only. Alerts ordering puts active first within the loaded page.
- Research-update deep links open the updates list at an anchor, which only resolves if the item is on a loaded page (there is no update-by-id endpoint).
- Product follows are not offered separately (products have no slug); only ingredient-level follows from profiles, plus product follows chosen in the directory search.
- Admin payload shapes for ingestion runs, deliveries and the alert-status body are best-guess; tables render generically. The assessment-review list is assumed to return `AssessmentVersion` rows.
- Nothing was exercised against a live API (endpoints not available); only friendly error states and route availability were checked.


---

# Rebrand: Truveliq

The product is now **Truveliq** (product name "Truveliq AI", company Cicerah Technologies Limited, tagline "Question the Claim. Trust the Evidence."). This was a brand migration only: routes, behaviour and API usage are unchanged.

- Tokens: Tailwind preset carries the brand colours (navy #0B1F3B, teal #00A88E, emerald #16A34A, blue #2563EB, amber #F59E0B, red #DC2626, surface #F8FAFC, ink #0F172A). White text on #00A88E is only about 3:1, so buttons and small teal text use teal-700 (#007A68) or darker; the exact brand teal is used for large or decorative elements.
- Assets from `/brand` are copied to `apps/web/public`; `Logo` renders the shield mark with a live-text wordmark (light and dark variants).
- Home: hero, evidence-sources strip (plain text, no-affiliation statement), then server-fetched Supplement research, Community experiences and official safety alerts (short timeout; honest empty or error states), How Truveliq Works, features, classification legend. `/search` queries the supplement directory.
- SEO: title "Truveliq | AI Health Claim Checker & Evidence Research", per-page "| Truveliq" titles, Open Graph and Twitter cards, canonical URLs, sitemap, robots, web manifest and JSON-LD (Organization, WebSite with SearchAction), all built from `NEXT_PUBLIC_SITE_URL`.
- Intentionally unchanged internal identifiers: `@truvexa/*` package scopes, the `truvexa_dev` dev-session cookie, env var names, API paths.
- Not built: Videos, Courses, "Popular topics" and "Trending claims" (no real features or content exist).
