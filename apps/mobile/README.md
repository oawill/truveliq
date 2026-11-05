# Truveliq mobile (Expo / React Native)

Truveliq AI by Cicerah Technologies Limited. *Question the Claim. Trust the Evidence.* (Formerly TRUVEXA: see "Brand migration" below.)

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
`truveliq://check?url=<encoded link>` (primary) and the legacy `truvexa://check?url=<encoded link>` (still registered, so old links keep working) open `app/check.tsx`, which prefills the Submit screen (after sign-in if signed out). Test: `npx uri-scheme open "truveliq://check?url=https%3A%2F%2Fyoutu.be%2Fabc" --ios`.

## Share extensions: NOT implemented, NOT tested
Planned design only; do not assume it works.
- **iOS Share Extension**: a Share Extension target (via a config plugin or `expo-share-extension`) accepting URLs/text, writing the URL to an App Group, then opening `truveliq://check?url=...`. Requires a development build / EAS (not Expo Go), App Group entitlement, and Apple review.
- **Android**: an `intent-filter` for `ACTION_SEND` with `text/plain` on the main activity (config plugin), extracting the URL from `EXTRA_TEXT` and routing to `/check`.
Until then, users paste a link or use the deep link above.

## Community Evidence Network (Phase 2)
Tabs: Home, Community, History, Tools, Profile (Saved is a hidden tab, reachable from Home and History). Community hub links to: Explore supplements (`/supplements`, alphabetical or search order, no popularity ranking), Supplement details (`/supplements/[slug]`), Community experiences (`/feed`), Share my experience (`/share`, also edit via `?id=`), My submissions (`/my-submissions`), Safety and research (`/safety`). Home has the "Real People. Real Experiences. Real Research." section. Nothing is fabricated: all content comes from the API, with honest empty states.
- These screens are inside the signed-in app (the API endpoints are public, but the app requires sign-in).
- The `website` honeypot is always sent empty; there is no UI for it.
- The general feed has no server-side outcome filter, so the outcome filter is applied client-side to loaded items there (server-side when a supplement is selected).

## Evidence Watch (Phase 3)
Tabs: Home, Watch, Community, Tools, Profile. History and Saved are hidden tabs reached from Home. A bell with an unread badge sits in the tab headers and opens `/notifications` (inbox, per-category settings, push control).
Routes: `/watch` (dashboard: official safety alerts first, research, assessment changes, source status), `/following` (list, unfollow, add by supplement search / free-text benefit / claim from history), `/updates`, `/alerts` and `/alerts/[id]`, `/notifications`. Follow controls are on Supplement Details (ingredient, product, benefit rows) and on report claim cards; Supplement Details also shows published assessment history. My Submissions supports follow-ups and a revision timeline. `possible_name_match` alerts are labelled as unverified possible matches.

### Push notifications (implemented, NOT tested on a real device)
- Uses `expo-notifications`. Nothing is requested until the user taps "Enable push notifications"; that action requests OS permission, gets the Expo push token with `EXPO_PUBLIC_EAS_PROJECT_ID`, and calls `registerPushToken`. Denied permission, missing project id, simulators and web are reported honestly in the UI.
- Taps are routed by `deep_link {kind, ref}` in the payload (also from a killed app via `useLastNotificationResponse`).
- Sign-out calls `removePushToken` (best effort) before clearing the session.
- Credentials you must set up before push can work: run `eas init` and set `EXPO_PUBLIC_EAS_PROJECT_ID`; **Android**: a Firebase (FCM v1) service account key uploaded via `eas credentials` plus `google-services.json`; **iOS**: an APNs key, configured through EAS (`eas credentials`) on a paid Apple Developer account. Push needs a development/preview/production build, not Expo Go, and a physical device. Do not assume delivery works until tested on hardware.

## Brand migration (TRUVEXA to Truveliq)
Display name, UI copy, icons/splash, PDF header and the Android notification channel are now Truveliq. The URL schemes are `["truveliq", "truvexa"]`.
These identifiers intentionally keep the old name:
- `ios.bundleIdentifier` and `android.package` (`com.cicerah.truvexa`), `slug` (`truvexa`): changing them breaks installed dev builds, EAS/Expo project linkage and push credentials.
- npm package names `@truvexa/mobile` and `@truvexa/shared` (the alias path to the shared package), SecureStore keys `truvexa.dev_email` and `truvexa.push_token`, and the legacy `TruvexaApiError`/`TruvexaClient` aliases exported by the shared package (the app uses the `Truveliq*` names).
A controlled migration would mean: register new bundle id/package in App Store Connect and Play Console (new app records, or a transfer plan), create a new EAS project and update `slug`/projectId, re-issue APNs/FCM credentials and push tokens, ship a release that reads both old and new SecureStore keys, keep the `truvexa` scheme until old links have aged out, then rename the npm packages.
Default site URL fallback is the currently deployed Vercel URL `https://truvexa-web.vercel.app` (no custom domain is assumed) (set `EXPO_PUBLIC_SITE_URL` to override).

## Notes / known gaps
- Web preview works for layout checks only; PDF uses expo-print (native share sheet on devices).
- Shared-report links are built as `${EXPO_PUBLIC_SITE_URL}/shared/<token>` and legal links as `/privacy`, `/terms`, `/medical-disclaimer`; confirm these match the website routes.
- No app icon/splash assets yet (Expo defaults). Push notification registration is not implemented (preference toggle only updates the server flag).
- Not run on a simulator or device in this build; verified by type-check, lint, expo-doctor and JS bundle export only.
