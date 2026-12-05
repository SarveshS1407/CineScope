# CineScope — Codex Handoff Guide

This document prepares the **CineScope** repository for seamless continuation in **OpenAI Codex** and GitHub-hosted workflows.

## 1. Quick Orientation

CineScope is a **single-server full-stack TypeScript application**:
- **Entry point**: `server.ts` starts an Express server on `PORT` (default `3000`) that serves all `/api/*` endpoints and mounts Vite middleware in development (`NODE_ENV !== 'production'`) or static `dist/` assets in production.
- **Frontend root**: `index.html` → `src/main.tsx` → `src/App.tsx`.
- **Styling**: Tailwind CSS v4 loaded via `@import "tailwindcss";` in `src/index.css`. Avoid creating separate CSS modules or inline style sprawl when Tailwind utility classes suffice.

## 2. Critical Project Invariants (Do Not Break)

1. **Strict Live Data Integrity**:
   - **Never** invent movies, fictional showtimes, fake theatres, or synthetic dubbed classifications.
   - Live theatrical inventory (movies playing in a city, cinemas, showtimes, localized audio versions, and seat availability) comes exclusively from the District integration (`src/server/districtMcp/` and `src/server/ingestion/`).
   - TMDB (`src/server/tmdbEnrichment.ts`) is **strictly supplementary** (official `original_language`, synopsis, cast, crew, trailers, and verified poster/backdrop fallback).
2. **Original vs. Dubbed Classification (`src/engine/industryClassification.ts`)**:
   - A movie is marked `ORIGINAL` for an industry only when verified `originalLanguage` matches the industry's target language(s).
   - A movie is marked `DUBBED` **only** when live theatrical listings confirm screening availability in the target language AND verified `originalLanguage !== targetLanguage`.
   - When `originalLanguage` is unknown or unmatched, classify as `UNVERIFIED` — never fabricate a `DUBBED` or `ORIGINAL` label.
3. **Onboarding & Navigation Flow**:
   - Required initial sequence: `CinematicSplash` → `CinematicSignInEntry` (Sign In / Sign Up / Continue as Guest) → `CinematicCitySelection` → `CityArrivalTransition` → `HomeView`.
   - City cards intentionally show **only the city name** (no attraction/landmark subtitles in the UI).
4. **Brand Identity System**:
   - Centralized in `src/domain/brandIdentity.ts`, `src/components/brand/CineScopeBrandMark.tsx`, and `src/components/common/CineScopeLogo.tsx`.
   - Default concept is `'cinematic-c'` (deep obsidian `#0B0C10`, rich burgundy `#7C1D2E`/`#9E2A3B`, champagne gold `#D9B779`, stylized `C` + 35mm film perforations + integrated play triangle, `DM Sans` wordmark).
   - Standalone SVG exports live in `public/brand/`, `public/favicon.svg`, and `public/cinescope-app-icon.svg`.
5. **Security & Secrets**:
   - Never hardcode API keys or commit `.env`, `.cinescope-auth.json`, or `.cinescope-data.json`.
   - Keep all third-party credentials server-side via `/api/*` proxy routes.
6. **Booking & Android API**:
   - Do not treat a selected seat or preview receipt as a provider reservation or ticket. Booking and seat holds remain disabled until an authorized provider reservation API is connected.
   - Packaged Android requests use `VITE_API_BASE_URL` when configured; it must be a deployed HTTPS API origin. The debug build can also run without it for offline shell verification, while API-backed screens report the service as unavailable. When set, the build checks `/api/health` and rejects localhost origins.
   - Native CORS is limited to Capacitor's local HTTPS origins; never enable broad credentialed CORS.

## 3. Verification Commands for Codex Tasks

Run these after every meaningful change:

```bash
# 1. Type-check entire codebase
bun run lint

# 2. Run pure-logic & backend unit test suite
bun test src

# 3. Verify production client bundle compiles cleanly
bun run build

# 4. Run browser journey checks (Chrome required)
bun run test:e2e
```

## 4. High-Impact Areas for Next Iterations

- **Persistent Production Database**: `src/server/auth/authStore.ts` and `src/server/squadStore.ts` currently persist locally to JSON files (`.cinescope-auth.json` / `.cinescope-data.json`, gitignored). Migrating these repositories to PostgreSQL/Supabase/Firestore while keeping the same store interfaces is the cleanest next backend milestone.
- **Commercial Partner Ticketing**: `src/server/ingestion/` already isolates provider adapters for BookMyShow and District commercial partner APIs; wire official B2B credentials via `.env` once approved.
- **Expanded Original-Language Coverage**: When `TMDB_ACCESS_TOKEN` or `TMDB_API_KEY` is configured, `CinemaCollectionRail.tsx` automatically enriches live titles via `/api/tmdb/enrich`. Adding a server-side batch enrichment endpoint (`/api/tmdb/enrich-batch`) would further reduce client waterfall latency for large metro slates.
- **E2E Regression Suite**: Extend the initial Playwright smoke specs to cover industry sections, live showtime-to-seat-map selection, 2D/3D sync and each design template. Real booking remains blocked until commercial authorization.

## 5. Key Directory Map

| Path | Responsibility |
| --- | --- |
| `server.ts` | Express API routes, MCP/TMDB/Gemini proxies, static/Vite middleware |
| `src/App.tsx` | Primary SPA view orchestration, navigation bar, modals, onboarding state |
| `src/engine/` | Pure testable domain logic (industry classification, 3D auditorium geometry, seat sense, visual variation) |
| `src/domain/` | Auth, brand identity, onboarding flow, and data integrity domain types/helpers |
| `src/components/home/` | Homepage stage carousel, `CinemaCollectionRail` (Explore by Cinema Industry), IMAX spotlight |
| `src/components/auditorium/` | Synchronized 2D seat map & Three.js 3D auditorium viewer |
| `src/components/onboarding/` | Splash, sign-in entry, city selection, arrival transition |
| `src/components/brand/` | Brand context, `CineScopeBrandMark`, comparison gallery |
| `src/server/` | Auth router/store/mailer, District MCP client/normalizer, TMDB enrichment, ingestion adapters |
| `public/brand/` | Standalone SVG exports (horizontal, symbol, app-icon, monochrome dark/light) |

## 6. Mobile Experience Milestones

See [`docs/MOBILE_EXPERIENCE_PLAN.md`](./docs/MOBILE_EXPERIENCE_PLAN.md) for the audited, incremental plan covering onboarding, responsive screens, source-backed 2D seats, synchronized 3D auditorium views, Android integration, and APK verification. Preserve the live-data, booking-authorization, and no-payment constraints in that plan.
