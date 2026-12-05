# CineScope release verification report

Status: **local production-mode verification complete; not deployed or production-signed**  
Verification date: 2026-12-05  
Repository: `https://github.com/SarveshS1407/CineScope`  
Branch: `main`

## Release identity

The application source/build commit is `9ea7842f842d758234ed72a07170b63bbf4c2bf9`. The release identifiers are **CineScope 0.0.0 (web package)** and **CineScope Android 1.0 (debug variant)**, matching `package.json` and `android/app/build.gradle`. Both builds came from this committed app source tree. The APK uses Android's debug key, not a production release keystore.

## What was verified

- `bun run lint` — passed (`tsc --noEmit`).
- `bun test` — 133 passed, 0 failed across 26 files.
- `bun run build` — passed as part of the clean Android build. Vite emitted the production bundle; it warned that the 3D (656 kB) and main (732 kB) chunks exceed 500 kB before gzip.
- `GET /api/health` — passed locally.
- District guest discovery for Chennai — live response, 10 current movie listings.
- District showtimes — sample response had 27 cinemas, 15 with screenings and 32 showtimes.
- District seat map — one sample show returned a live 131-seat inventory.
- Production-mode Express static serving — `/api/health` and direct `/movie/237240` returned HTTP 200; SPA deep-link fallback worked.
- Chrome — homepage rendered all 10 current Chennai titles and their provider posters; direct detail showed movie metadata and live theatre/showtime information. No application exception was raised.
- Responsive check — movie detail at 390×844 CSS px had no document-level horizontal overflow.
- `bun run test:e2e` against the production-mode server — 3 passed. Tests verified multiple loaded real poster assets on both onboarding screens; searchable city selection; all 10 live homepage movie cards; direct movie detail; responsive width; live current showtime into a source-backed 2D seat map; seat state persists in 3D; all six design templates can be switched; preview summary is honest; provider booking status stays unavailable.
- Android API 35 arm64 emulator — final debug APK installed and launched after clearing app data. Splash, sign-in, city selector and home rendered. Home showed 0 films and an explicit live-service-unavailable message because the package has no public API origin. No crash observed in the launch path.
- Visual evidence screenshots were saved by Playwright under `test-results/` and inspected. See `release-evidence/screenshots/` for retained copies.

## Release configuration and blockers

- Public web deployment URL: **not deployed**; no configured host or hosting credentials were found.
- API origin: `VITE_API_BASE_URL` is unset. Browser-local web can use the local Express server; an Android package without a public HTTPS origin cannot use remote account/discovery services.
- District MCP: guest read-only discovery is available. Commercial seat holds/reservations and confirmation are disabled pending provider authorization and credentials.
- TMDB, Google OAuth, Google Places, SMTP, and Gemini credentials are not configured.
- Android release signing key is not present. Any APK produced here is debug-signed and must not be represented as a production-signed release.
- No real booking confirmation or payment journey was tested; no fake booking was created.

## Feature disposition

The source includes splash/auth/guest/city onboarding, live read-only discovery, movie search/details, original/dubbed classification, showtimes, provider-backed seat maps where available, a shared seat model and six 3D auditorium templates. Unit and browser verification cover only the journeys listed above. 3D seat synchronization on live data, all templates on Android hardware, production auth providers, cross-device persistence, real reservation and booking confirmation remain unverified or blocked. See [`CINESCOPE_COMPLETION_MATRIX.md`](./CINESCOPE_COMPLETION_MATRIX.md) for the requirement-by-requirement status.

## Deliverables

- Android package: `com.cinescope.app`, version 1.0 / versionCode 1, debug signed with APK Signature Scheme v2. Emulator install and launch succeeded. This is an installable evaluation build; it is not suitable for production distribution.
- APK file: `/Users/kingpin/Downloads/CineScope_Android_Release.apk` (13 MB), SHA-256 `76d9656179c83bc4e014750f1cec002e03a2aba2baa0f4810bf09a5ac1ff3497`. `apksigner verify` passed and the APK was installed from this build on the API 35 emulator.
- Git source/archive SHA: `9ea7842` is the app and E2E source commit. Documentation/report changes are committed after it; no application source changed after the verified APK build.
- Complete source ZIP: `/Users/kingpin/Downloads/CineScope_Project_Source.zip`. It is generated from the final pushed `main` tree; local `.env`, local data stores, build caches and `.git` history are excluded. Its SHA-256 is included in the delivery summary.
- Visual captures are in [`release-evidence/screenshots/`](./release-evidence/screenshots/).
- Public web URL: none; no deployment occurred.
