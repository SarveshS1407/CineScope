# CineScope Architecture

## 1. High-Level System Overview

CineScope uses a unified Node.js/Express + React/Vite architecture designed to run from a single server process (`server.ts`) on port `3000`:

```text
Browser (React 19 + Tailwind v4 + Three.js + Motion)
   │
   ├── REST JSON (/api/*) ──► Express Server (server.ts)
   │                             ├── Auth Module (src/server/auth/)
   │                             │     ├── PBKDF2 password hashing & httpOnly cookie sessions
   │                             │     ├── Email verification & password reset tokens
   │                             │     └── Optional SMTP / Google OAuth 2.0
   │                             ├── District MCP Service (src/server/districtMcp/)
   │                             │     ├── Live cities, movies, cinemas, showtimes, seat maps
   │                             │     └── Normalizer -> canonical DistrictMovie / Showtime types
   │                             ├── TMDB Enrichment (src/server/tmdbEnrichment.ts)
   │                             │     └── Strict movieId-matched original_language, cast, trailers
   │                             ├── Commercial Ingestion Adapters (src/server/ingestion/)
   │                             │     └── Partner-ready BMS & District REST/webhook connectors
   │                             ├── Squad Rooms (src/server/squadStore.ts)
   │                             └── Image & Poster Proxy (/api/poster-proxy)
   │
   └── Dev: Vite Middleware (SPA) | Prod: Express Static (dist/)
```

## 2. Frontend Architecture (`src/`)

### Entry & Navigation Flow
- `src/main.tsx` mounts `<AuthProvider>`, `<BrandIdentityProvider>`, and `<App />`.
- `src/App.tsx` manages top-level route/tab state (`home`, `discover`, `cinemas`, `squad`, `mycinema`, plus detail views for movie details, cinema details, showtime selection, booking flow, and profile).
- Initial entry flow is driven by `src/domain/onboardingFlow.ts`:
  1. `CinematicSplash` (`src/components/onboarding/CinematicSplash.tsx`) — animated collage & redesigned logo reveal.
  2. `CinematicSignInEntry` (`src/components/onboarding/CinematicSignInEntry.tsx`) — sign in, create account, or continue as guest.
  3. `CinematicCitySelection` (`src/components/onboarding/CinematicCitySelection.tsx`) — city grid with architectural silhouettes and clean city-only labels.
  4. `CityArrivalTransition` → `HomeView`.

### Discovery & "Explore by Cinema Industry"
- `src/components/home/CinemaCollectionRail.tsx` renders dynamic cinema-industry tabs (`All Playing`, `Kollywood · Tamil`, `Bollywood · Hindi`, `Hollywood · English`, `Tollywood · Telugu`, `Mollywood · Malayalam`, `Telugu & Malayalam`, `Kannada`).
- Pure classification lives in `src/engine/industryClassification.ts` (decoupled from React and fully unit-tested in `industryClassification.test.ts`):
  - Resolves verified `originalLanguage` (from District if provided, else strictly `movieId`-matched TMDB `original_language`).
  - Checks live theatrical audio/language availability (`extractAvailableTheatricalLanguages`).
  - Splits results into `original`, `dubbed`, and `unverified` arrays with strict deduplication by `districtMovieId`.
- Independent `HorizontalPosterCarousel` tracks provide smooth horizontal scrolling, floating edge arrows on desktop, compact inline arrows + progress track when scrollable, and poster badges (`ORIGINAL` on originals, gold `DUBBED` + original-language metadata on dubbed releases).

### Interactive 2D/3D Seat Experience
- `src/engine/auditoriumGeometry.ts`, `auditoriumDesignTemplates.ts`, `districtSeatLayout.ts`, `seatInspection.ts`, and `seatSense.ts` compute deterministic auditorium geometry, screen sightlines, viewing angles, and seat scoring.
- `src/components/auditorium/` synchronizes 2D seat selection with a Three.js 3D auditorium perspective renderer wrapped in `Auditorium3DErrorBoundary.tsx`.
- `src/components/booking/CinematicTicketGenerator.tsx` renders interactive ticket/billing slips with deterministic SVG QR codes (`QrTicketSvg`).

### Motion & Visual System
- `src/components/motion/` and `src/utils/cinemaMotionEngine.ts` coordinate ambient cursor responses, poster tilt physics, Cinema Midnight session accents, and reduced-motion safeguards.
- `src/domain/brandIdentity.ts` + `src/components/brand/CineScopeBrandMark.tsx` power all logo variants (horizontal, symbol, app-icon, favicon, monochrome, splash) and dynamic `<link rel="icon">` syncing.

## 3. Testing Strategy

Pure business logic and backend modules are decoupled from React and covered by `node:test` suites (`*.test.ts`):
- `src/engine/industryClassification.test.ts` — original vs. dubbed classification, unverified safety, deduplication
- `src/engine/auditoriumGeometry.test.ts`, `auditoriumDesignTemplates.test.ts`, `auditoriumValidator.test.ts`, `districtSeatLayout.test.ts`, `seatInspection.test.ts` — 2D/3D auditorium & seat layout invariants
- `src/engine/cinemaClassification.test.ts`, `movieIntelligence.test.ts`, `visualVariationEngine.test.ts`
- `src/domain/brandIdentity.test.ts`, `onboardingFlow.test.ts`, `auth.test.ts`
- `src/server/auth/authStore.test.ts`, `src/server/districtMcp/districtMcpNormalizer.test.ts`

Run pure logic and backend tests with `bun test src`. Run browser journeys separately with `bun run test:e2e`. The Playwright suite exercises fresh onboarding, real poster loading, live discovery, deep-link movie details, current showtimes, provider-backed seat maps, template switching and honest booking status. These checks do not establish production OAuth, provider reservation, or payment behavior. See `CINESCOPE_COMPLETION_MATRIX.md` for verified scope.

## 4. Runtime and release boundaries

- Web development runs Express and Vite together. Production runs Express serving `dist/` and `/api/*` from the same Node process.
- Android is a Capacitor WebView embedding the same Vite output. `VITE_API_BASE_URL` is compiled into the native bundle as the public HTTPS API origin; no secret belongs in that variable.
- District guest MCP permits current read-only discovery and seat inspection in this environment. Seat holds and bookings remain disabled until commercial authorization is configured.
- Authentication and Squad state currently use local JSON stores. A single durable shared production database is a separate deployment prerequisite.
- The 3D auditorium is lazy loaded. The build still reports a large 3D chunk; it is a known optimization item, not an error.
