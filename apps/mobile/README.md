# TRUVEXA mobile (Expo / React Native)

Standalone npm project (not a root workspace member). Shared types/client are imported from `../../packages/shared/src` via the `@truvexa/shared` alias (tsconfig `paths` + Metro `watchFolders`/`extraNodeModules`).

```bash
cd apps/mobile
cp .env.example .env     # set EXPO_PUBLIC_API_URL etc.
npm install
npm run start            # Expo dev server; npm run typecheck | npm run lint
```

The shared client prefixes `/api/v1`, so `EXPO_PUBLIC_API_URL` is the bare origin (e.g. `http://localhost:8000`). On a physical device use your LAN IP.

## Auth
- Supabase (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`); session stored in the OS keychain via expo-secure-store (chunked adapter).
- Dev sign-in (`Bearer dev:<email>`) works only when `__DEV__` is true, `EXPO_PUBLIC_DEV_AUTH=true`, and no Supabase vars are set. It is statically disabled in release builds.

## Deep link (implemented)
`truvexa://check?url=<encoded link>` opens `app/check.tsx`, which prefills the Submit screen (after sign-in if signed out). Test: `npx uri-scheme open "truvexa://check?url=https%3A%2F%2Fyoutu.be%2Fabc" --ios`.

## Share extensions: NOT implemented, NOT tested
Planned design only; do not assume it works.
- **iOS Share Extension**: a Share Extension target (via a config plugin or `expo-share-extension`) accepting URLs/text, writing the URL to an App Group, then opening `truvexa://check?url=...`. Requires a development build / EAS (not Expo Go), App Group entitlement, and Apple review.
- **Android**: an `intent-filter` for `ACTION_SEND` with `text/plain` on the main activity (config plugin), extracting the URL from `EXTRA_TEXT` and routing to `/check`.
Until then, users paste a link or use the deep link above.

## Community Evidence Network (Phase 2)
Tabs: Home, Community, History, Tools, Profile (Saved is a hidden tab, reachable from Home and History). Community hub links to: Explore supplements (`/supplements`, alphabetical or search order, no popularity ranking), Supplement details (`/supplements/[slug]`), Community experiences (`/feed`), Share my experience (`/share`, also edit via `?id=`), My submissions (`/my-submissions`), Safety and research (`/safety`). Home has the "Real People. Real Experiences. Real Research." section. Nothing is fabricated: all content comes from the API, with honest empty states.
- These screens are inside the signed-in app (the API endpoints are public, but the app requires sign-in).
- The `website` honeypot is always sent empty; there is no UI for it.
- The general feed has no server-side outcome filter, so the outcome filter is applied client-side to loaded items there (server-side when a supplement is selected).

## Notes / known gaps
- Web preview works for layout checks only; PDF uses expo-print (native share sheet on devices).
- Shared-report links are built as `${EXPO_PUBLIC_SITE_URL}/shared/<token>` and legal links as `/privacy`, `/terms`, `/medical-disclaimer`; confirm these match the website routes.
- No app icon/splash assets yet (Expo defaults). Push notification registration is not implemented (preference toggle only updates the server flag).
- Not run on a simulator or device in this build; verified by type-check, lint, expo-doctor and JS bundle export only.
