# CineScope Mobile Experience Development Plan

## Audit baseline

CineScope is an existing React 19, TypeScript, Vite, Tailwind CSS, Three.js, and Express application. It already contains onboarding screens, server-backed email authentication, guest browsing, persisted city preferences, District MCP read-only discovery, movie search/details/showtimes, a 2D seat map, and a Three.js auditorium viewer. The milestones below preserve these implementations and extend their shared domain models.

The `main` branch tracks the existing GitHub repository. Each completed milestone should receive its own conventional commit and be pushed without rewriting remote history.

## Milestones

| Milestone | Scope | Completion gate |
| --- | --- | --- |
| 1. Launch and onboarding | Splash initialization state, real auth/guest entry, supported-city defaults and persistence, first-launch and returning-user routing | Unit/type checks pass; first-launch, returning-user, and guest transitions are visually checked where browser tooling permits |
| 2. Mobile UI and navigation | Lazy-load major screens; use dynamic viewport and safe-area sizing for shared header/navigation; improve navigation touch target labels | Code checks pass; visual checks at small Android, standard phone, tablet, and desktop remain pending because the browser automation bridge is unavailable |
| 3. Discovery flow | Trace live city context through movies, search, details, cinemas, formats, and showtimes; make loading/error/empty states explicit | Initial source audit complete; endpoint walkthrough and visual verification remain pending |
| 4. Data-driven 2D seats | Normalize source-provided seat IDs, coordinates, rows, categories, availability, aisles, and prices; show unavailable-layout state when data is incomplete | District-backed layout normalization and tests exist; live-response validation remains pending |
| 5. 3D auditorium system | Add distinct visualization templates and connect 2D/3D selection to the same seat IDs and selection state | Six template definitions and shared 2D/3D seat state exist; visual/device performance checks remain pending |
| 6. Interactions and animation | Add selective transitions, loading and selection feedback, reduced-motion behavior, and lifecycle-aware animation | Existing motion primitives respect reduced motion in key areas; full lifecycle and console audit remains pending |
| 7. Performance and Android integration | Profile startup, images, API handling, memory, and 3D; evaluate Capacitor; configure safe areas, status bar, back button, lifecycle, and deployed API origin | Capacitor shell, native status bar/keyboard/back behavior, lazy 3D import, and HTTPS API-origin validation are configured; deployed origin and on-device profiling remain pending |
| 8. End-to-end and APK delivery | Automate core journeys, test emulator/device behavior, build debug APK, document release signing without private keys | Android project and signing instructions exist; offline debug APK build is now permitted; emulator/device installation, API-backed journeys, and provider-backed flows remain pending |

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
- No Android emulator image or connected test device is available; visual device testing and APK installation are still required.
