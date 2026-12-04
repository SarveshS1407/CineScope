# CineScope Mobile Experience Development Plan

## Audit baseline

CineScope is an existing React 19, TypeScript, Vite, Tailwind CSS, Three.js, and Express application. It already contains onboarding screens, server-backed email authentication, guest browsing, persisted city preferences, District MCP read-only discovery, movie search/details/showtimes, a 2D seat map, and a Three.js auditorium viewer. The milestones below preserve these implementations and extend their shared domain models.

The `main` branch tracks the existing GitHub repository. Each completed milestone should receive its own conventional commit and be pushed without rewriting remote history.

## Milestones

| Milestone | Scope | Completion gate |
| --- | --- | --- |
| 1. Launch and onboarding | Splash initialization state, real auth/guest entry, supported-city defaults and persistence, first-launch and returning-user routing | Unit/type checks pass; fresh-install splash → guest → Chennai city selection → homepage was visually verified on an API 35 Android emulator; returning-user and real-auth flows still need provider credentials |
| 2. Mobile UI and navigation | Lazy-load major screens; use dynamic viewport and safe-area sizing for shared header/navigation; improve navigation touch target labels | API 35 emulator visual checks passed at phone width (411 dp) for guest, city selection, home empty-feed state, and cinema tab, and at tablet width (1280 dp) for home; tablet homepage had no horizontal overflow. Desktop remains pending |
| 3. Discovery flow | Trace live city context through movies, search, details, cinemas, formats, and showtimes; make loading/error/empty states explicit | Initial source audit complete; endpoint walkthrough and visual verification remain pending |
| 4. Data-driven 2D seats | Normalize source-provided seat IDs, coordinates, rows, categories, availability, aisles, and prices; show unavailable-layout state when data is incomplete | District-backed layout normalization and tests exist; live-response validation remains pending |
| 5. 3D auditorium system | Add distinct visualization templates and connect 2D/3D selection to the same seat IDs and selection state | Six template definitions and shared 2D/3D seat state exist; visual/device performance checks remain pending |
| 6. Interactions and animation | Add selective transitions, loading and selection feedback, reduced-motion behavior, and lifecycle-aware animation | Existing motion primitives respect reduced motion in key areas; full lifecycle and console audit remains pending |
| 7. Performance and Android integration | Profile startup, images, API handling, memory, and 3D; evaluate Capacitor; configure safe areas, status bar, back button, lifecycle, and deployed API origin | Capacitor shell, native status bar/keyboard/back behavior, dark system bars, lazy 3D import, and HTTPS API-origin validation are configured; API 35 emulator verified Discover → Android Back → Home; physical-device and 3D performance profiling remain pending |
| 8. End-to-end and APK delivery | Automate core journeys, test emulator/device behavior, build debug APK, document release signing without private keys | Offline debug APK built, signature verified, installed on API 35 emulator, and fresh-install splash → guest → city → home plus cinema navigation visually checked; live movies/showtimes/seats/booking and 3D seat flow need authorized live services |

## Data and integration constraints

- District or another authorized provider remains the source for actual cinemas, showtimes, seat layouts, availability, and booking confirmation.
- TMDB and Google Places are supplementary and remain optional credentials.
- Guest read-only District discovery is available in the current environment. Commercial seat holds and booking must remain disabled until District authorization is granted.
- Payment integration is excluded. Do not introduce payment UI or fabricated confirmation.
- Google OAuth and production email require owner-provided credentials. A disabled, explained Google option is preferable to a fake sign-in path.
- If no verified auditorium layout is available, label it unavailable; do not present generic geometry as the exact theatre layout.
- Android packaging requires Android build tools. Live backend functionality requires a deployed HTTPS API origin. Never embed secrets or signing keys in the app or repository.

## Booking and data-integrity correction

The retired local checkout path simulated Razorpay, generated booking references, and marked seats occupied using locally reconstructed geometry. It has been removed. The booking API now returns an explicit unavailable response until a provider-authorized reservation API is integrated; legacy local holds are discarded on startup. Seat selection and its ticket-style preview are not a reservation or ticket. The bootstrap data mode reports `unavailable` when no live catalog is available, rather than calling empty data a demonstration catalog.

## Current external blockers

- District remains guest read-only in this environment; it does not authorize commercial seat holds or booking.
- A deployable HTTPS API origin has not been supplied for API-backed Android functionality.
- No physical Android device is connected; emulator verification is complete for the offline navigation path.

## Android delivery and offline emulator verification

- Installable debug APK: `android/app/build/outputs/apk/debug/CineScope-debug.apk` (debug key; for testing only).
- Verified package: `com.cinescope.app`, Android API 35 arm64 emulator, debug signature valid.
- Verified fresh-install path: splash → guest → Chennai selection → homepage; home and cinema tabs rendered with explicit unavailable live-feed states and no sample movie data. Native status and navigation bars use the dark CineScope canvas with high-contrast white system icons.
- Verified Android hardware Back from `/discover` returns to `/` and leaves the app open; direct deep-link fallback behavior is covered by unit tests.
- Initial offline APK launch exposed a synchronous missing-API exception in splash collage setup. The native entry now falls back cleanly when the API origin is unset; the rebuilt APK was installed and the journey rerun successfully.
- The emulator run does not verify provider-backed movie discovery, theatre inventory, seat-map accuracy from a live theatre, 2D/3D seat interaction, booking, or payment. Booking and payment are unavailable by design until authorized reservation APIs exist; payment is out of scope.
