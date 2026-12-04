# CineScope Mobile Experience Development Plan

## Audit baseline

CineScope is an existing React 19, TypeScript, Vite, Tailwind CSS, Three.js, and Express application. It already contains onboarding screens, server-backed email authentication, guest browsing, persisted city preferences, District MCP read-only discovery, movie search/details/showtimes, a 2D seat map, and a Three.js auditorium viewer. The milestones below preserve these implementations and extend their shared domain models.

The `main` branch tracks the existing GitHub repository. Each completed milestone should receive its own conventional commit and be pushed without rewriting remote history.

## Milestones

| Milestone | Scope | Completion gate |
| --- | --- | --- |
| 1. Launch and onboarding | Splash initialization state, real auth/guest entry, supported-city defaults and persistence, first-launch and returning-user routing | Unit/type checks pass; first-launch, returning-user, and guest transitions are visually checked where browser tooling permits |
| 2. Mobile UI and navigation | Lazy-load major screens; use dynamic viewport and safe-area sizing for shared header/navigation; improve navigation touch target labels | Code checks pass; visual checks at small Android, standard phone, tablet, and desktop remain pending because the browser automation bridge is unavailable |
| 3. Discovery flow | Trace live city context through movies, search, details, cinemas, formats, and showtimes; make loading/error/empty states explicit | Read-only API responses are source-backed; no synthetic inventory appears on failures |
| 4. Data-driven 2D seats | Normalize source-provided seat IDs, coordinates, rows, categories, availability, aisles, and prices; show unavailable-layout state when data is incomplete | Unit coverage plus tests against authorized live seat-map responses |
| 5. 3D auditorium system | Add distinct visualization templates and connect 2D/3D selection to the same seat IDs and selection state | Geometry and state-sync tests; mobile interaction and performance checks |
| 6. Interactions and animation | Add selective transitions, loading and selection feedback, reduced-motion behavior, and lifecycle-aware animation | No blocking motion, console failures, or unnecessary continuous rendering |
| 7. Performance and Android integration | Profile startup, images, API handling, memory, and 3D; evaluate Capacitor; configure safe areas, status bar, back button, lifecycle, and deployed API origin | Packaged app uses a reachable HTTPS backend, never localhost; Android build tooling available |
| 8. End-to-end and APK delivery | Automate core journeys, test emulator/device behavior, build debug APK, document release signing without private keys | APK installs and primary flows run; remaining provider/device limitations are documented |

## Data and integration constraints

- District or another authorized provider remains the source for actual cinemas, showtimes, seat layouts, availability, and booking confirmation.
- TMDB and Google Places are supplementary and remain optional credentials.
- Guest read-only District discovery is available in the current environment. Commercial seat holds and booking must remain disabled until District authorization is granted.
- Payment integration is excluded. Do not introduce payment UI or fabricated confirmation.
- Google OAuth and production email require owner-provided credentials. A disabled, explained Google option is preferable to a fake sign-in path.
- If no verified auditorium layout is available, label it unavailable; do not present generic geometry as the exact theatre layout.
- Android packaging requires a deployed HTTPS backend endpoint and Android build tools. Never embed secrets or signing keys in the app or repository.
