# Changelog

All notable changes to **CineScope** are documented in this file.

## [Unreleased] — Mobile Experience

### Added
- Added a requirement-by-requirement `CINESCOPE_COMPLETION_MATRIX.md` and a release evidence/blocker report.
- Added a live District poster fallback for the web splash and sign-in collage when TMDB credentials are not set. The collage uses verified current movie poster URLs, excludes non-HTTPS or missing artwork, keeps the two screen sets separate, and preloads the images with a bounded wait.
- Added Playwright browser smoke journeys for first-launch splash/sign-in/guest/city/home, live discovery response shape, direct movie detail routes, and mobile-width overflow checks.
- Added a deployment guide for the existing single-process Express/Vite production architecture; no host is selected or implied.
- Recorded the distinction between current read-only District MCP discovery and commercially authorized booking APIs.

### Fixed
- Added a visible classic-film collage fallback to the splash and sign-in screens when TMDB poster data is unavailable, using typographic artwork rather than fabricated poster images.
- Clarified that verified movie listings require the secure CineScope live service in Android builds without an API origin.
- Brightened the splash artwork around the central brand spotlight and tightened the sign-in layout for smaller phone screens.
- Removed simulated checkout, simulated paid reservations, local reconstructed-seat holds, and fake confirmation/cancellation responses. Booking now reports unavailable until an authorized provider reservation flow is integrated.
- Relabeled the thermal ticket UI as a seat-selection preview and state explicitly that no seat is held and no ticket or booking confirmation exists.
- Clear legacy local seat holds and simulated booking records on server startup.
- Report unavailable catalog data accurately instead of labeling an empty feed as demonstration data.
- Bound homepage movie and IMAX discovery requests to 10 seconds so a slow/unavailable District connection reaches the retry state promptly.
- Split the Three.js auditorium canvas into an on-demand chunk, loaded only when a user switches to 3D.
- Prevented missing API configuration in an offline Android build from throwing during splash collage setup and unmounting the React app.
- Corrected Android hardware-back routing so SPA routes return through CineScope history and direct deep links fall back to Home before app exit.
- Verified Discover → Android hardware Back → Home on the API 35 emulator.
- Built and installed the debug APK on an API 35 emulator; verified fresh-install guest onboarding through city selection, home, and cinema navigation with the live feed unavailable.
- Matched Android splash, status-bar, and navigation-bar surfaces to CineScope's dark canvas and explicitly applied light status-bar glyphs after native startup.

### Changed
- Made onboarding city selection start with the user's saved supported city, defaulting to Chennai when no valid preference exists.
- Validated saved guest and legacy city preferences against CineScope's supported city list.
- Changed the splash progress value to reflect completed authentication and collage initialization checks only; decorative poster loading no longer implies invented progress.
- Kept Google sign-in visible in onboarding and disabled it with an explanation until OAuth is configured.
- Added safe-area spacing for the mobile header and bottom navigation, improved tab-label readability, and sized the app against the dynamic viewport.
- Lazy-loaded major routes behind an accessible CineScope loading state, reducing the initial JavaScript chunk from about 2.25 MB to 718 KB in the production build.

### Added
- Added city validation and truthful splash-progress unit coverage.
- Added [`docs/MOBILE_EXPERIENCE_PLAN.md`](./docs/MOBILE_EXPERIENCE_PLAN.md) with audited milestones, completion gates, and provider/Android constraints.
- Added Capacitor 8 Android shell configuration, native back-button/status-bar/keyboard settings, and a debug build script that verifies a configured HTTPS CineScope API or produces an explicit offline-capable APK when no API origin is set.
- Make `bun run android:debug` emit the shareable `CineScope-debug.apk` alongside Gradle's default debug artifact.
- Added a shared API-origin resolver for native and web API requests and restricted credentialed CORS to Capacitor local origins.
- Built and verified an offline-capable Android debug APK; live services remain unavailable until a CineScope HTTPS API and authorized providers are configured.

## [2026-12-04] — Repository Initialization

### Changed
- Set the package name to `cinescope` and aligned the Bun lockfile metadata.
- Updated setup and verification instructions to use Bun, matching `bun.lock`.
- Removed the placeholder Gemini value from `.env.example`; API credentials remain optional and must be supplied by the project owner.
- Connected this checkout to the existing GitHub `main` history without replacing its initial commit.

## [2026-12] — Industry Separation Rework, Brand Redesign & Codex Handoff

### Added
- **Original vs. Dubbed Industry Classification Engine (`src/engine/industryClassification.ts`)**:
  - Pure, unit-tested classification pipeline separating verified original-language productions from officially dubbed theatrical releases across `Kollywood · Tamil`, `Bollywood · Hindi`, `Hollywood · English`, `Tollywood · Telugu`, `Mollywood · Malayalam`, `Telugu & Malayalam`, `Kannada`, and `All Playing`.
  - Strict anti-fabrication guardrails: requires verified `originalLanguage` (from District or `movieId`-matched TMDB metadata) and live District theatrical language availability before assigning `ORIGINAL` or `DUBBED`.
  - Unit test suite (`src/engine/industryClassification.test.ts`, 7 test cases).
- **Standalone Brand SVG Asset Library (`public/brand/`)**:
  - `cinescope-logo-horizontal.svg` (Primary horizontal lockup)
  - `cinescope-symbol.svg` (Compact symbol-only mark)
  - `cinescope-app-icon.svg` (512×512 app icon)
  - `cinescope-logo-monochrome-dark.svg` & `cinescope-logo-monochrome-light.svg`
- **Codex Handoff Documentation Suite**:
  - `README.md`, `CODEX_HANDOFF.md`, `ARCHITECTURE.md`, `DATA_SOURCES.md`, `GITHUB_WORKFLOW.md`, `CHANGELOG.md`.
- **Downloadable Handoff Export**:
  - Express attachment route `GET /downloads/CineScope_Codex_Handoff.zip` serving the clean, secret-free repository export.

### Changed
- **Explore by Cinema Industry (`src/components/home/CinemaCollectionRail.tsx`)**:
  - Reworked into strictly ordered sections: Original-language films first (with subtle `ORIGINAL` indicator), followed by a clearly separated Dubbed section (with champagne-gold `DUBBED` poster badge and `Original: <Language>` metadata).
  - Independent horizontal carousels with desktop floating arrows, smooth scrolling, conditional progress tracks when scrollable, and responsive mobile swiping.
  - Empty dubbed sections are automatically omitted; `Telugu & Malayalam` preserves per-movie original language distinction.
- **TMDB & District Metadata Plumbing (`src/server/tmdbEnrichment.ts`, `src/server/districtMcp/`)**:
  - Exposed normalized `originalLanguage` and `originalLanguageCode` on TMDB enrichment responses and optional `originalLanguage` passthrough on District movies.
- **Complete CineScope Logo Redesign (`src/domain/brandIdentity.ts`, `src/components/brand/CineScopeBrandMark.tsx`, `public/favicon.svg`, `public/cinescope-app-icon.svg`)**:
  - Redesigned emblem combining a sculpted `C`, 35mm film-strip sprocket perforations, and an integrated play triangle in deep obsidian (`#0B0C10`), rich burgundy (`#7C1D2E` / `#9E2A3B`), and champagne gold (`#D9B779`).
  - Upgraded wordmark typography to clean modern geometric `DM Sans` with dark, light, and monochrome variants.
  - Added the redesigned logo to `CinemaCraftTriviaFooter` (`src/components/interaction/CinemaEasterEggs.tsx`) and refreshed browser favicon & app icons.
- **City Selection UI Cleanup (`CinematicCitySelection.tsx`, `CitySelectorModal.tsx`, `CityArrivalTransition.tsx`)**:
  - Removed landmark/attraction subtitle labels so city cards cleanly display only the city name.

### Preserved
- Existing movie discovery, search, theatre listings, showtimes, 2D/3D auditorium seat views, booking flow & receipt generator, IMAX spotlight, Squad rooms, auth & guest conversion flows, and responsive layouts remain intact.
