# CineScope

**CineScope** is a full-stack movie discovery and cinema exploration application with interactive 2D/3D seat previews. It uses React 19, TypeScript, Vite, Tailwind CSS v4, Three.js, Motion, Express, and Capacitor for Android packaging.

## Features

- **Cinematic Entry & Onboarding**: Animated splash showcase, email/password authentication, guest browsing with guest-to-account conversion, email verification, password reset, and clean city selection across major Indian metros.
- **Live Theatrical Discovery**: District guest discovery is read-only; commercial live listings and booking inventory require provider authorization and credentials.
- **Explore by Cinema Industry (Original vs. Dubbed)**: Strict separation of verified original-language productions (`ORIGINAL` indicator) and officially dubbed theatrical releases (`DUBBED` poster badge + original language metadata) across Kollywood, Bollywood, Hollywood, Tollywood, Mollywood, Telugu & Malayalam, and Kannada.
- **Interactive 2D & 3D Auditorium Seat Views**: Synchronized 2D seat-map picker and interactive Three.js 3D auditorium preview when a provider supplies a seat map.
- **Discovery Tools**: MoodMatch discovery, Movie DNA comparison, IMAX Spotlight, Squad group voting rooms, and personal Cinema Passport / Watchlist / Bookings views.
- **Redesigned Brand System**: Deep obsidian (`#0B0C10`), rich theatrical burgundy (`#7C1D2E` / `#9E2A3B`), and champagne gold (`#D9B779`) emblem combining a stylized `C`, 35mm film-strip perforations, and an integrated play triangle, with horizontal, symbol-only, app-icon/favicon, and monochrome SVG variants in `public/brand/`.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Motion (`motion/react`), Three.js, Lucide Icons
- **Backend**: Express 4 (`server.ts`, run via `tsx`), `@modelcontextprotocol/sdk` (District MCP client), `@google/genai` (optional AI seat advisor), Zod
- **Android**: Capacitor 8 shell with native status bar, keyboard-resize, and hardware-back support
- **Testing**: Bun's test runner for unit tests; Playwright for browser journeys

## Local Setup

### Prerequisites
- Node.js 20+ (or Bun 1.2+)
- npm or bun

### Installation & Running

1. **Install dependencies**:
   ```bash
   bun install --frozen-lockfile
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Fill in any optional keys you want to activate (e.g., `TMDB_ACCESS_TOKEN` or `TMDB_API_KEY` for cast/trailers/original-language enrichment, `GEMINI_API_KEY` for AI Seat Advisor, `SMTP_*` for live email delivery). Never commit `.env`.

3. **Start the full-stack dev server** (Express + Vite middleware on port `3000`):
   ```bash
   bun run dev
   ```
   Open `http://localhost:3000`.

4. **Type-check & build for production**:
   ```bash
   bun run lint
   bun run build
   bun run start
   ```

5. **Run unit tests**:
   ```bash
   bun test src
   ```

6. **Run browser end-to-end checks** (Chrome is required):
   ```bash
   bun run test:e2e
   ```

## Documentation

- [`CODEX_HANDOFF.md`](./CODEX_HANDOFF.md) — Guide for continuing development in OpenAI Codex / GitHub
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Frontend, backend, state, routing, and engine architecture
- [`DATA_SOURCES.md`](./DATA_SOURCES.md) — District live listings, TMDB supplementary metadata, and strict anti-fabrication rules
- [`GITHUB_WORKFLOW.md`](./GITHUB_WORKFLOW.md) — Recommended branching, commit, PR, and Codex collaboration workflow
- [`docs/MOBILE_EXPERIENCE_PLAN.md`](./docs/MOBILE_EXPERIENCE_PLAN.md) — Audited mobile and Android development milestones, gates, and data constraints
- [`docs/ANDROID.md`](./docs/ANDROID.md) — Capacitor debug build, device installation, and release-signing instructions
- [`CINESCOPE_COMPLETION_MATRIX.md`](./CINESCOPE_COMPLETION_MATRIX.md) — feature-by-feature status and evidence
- [`RELEASE_VERIFICATION_REPORT.md`](./RELEASE_VERIFICATION_REPORT.md) — current release checks and external blockers
- [`docs/WEB_DEPLOYMENT.md`](./docs/WEB_DEPLOYMENT.md) — production deployment prerequisites and commands
- [`CHANGELOG.md`](./CHANGELOG.md) — Summary of recent UI rework, brand redesign, and feature history

## Android debug build

Install Android Studio and the Android SDK (API 26 or newer). For live backend access, configure `VITE_API_BASE_URL` in the build environment to the deployed, public HTTPS origin that serves the CineScope API. When configured, the Android build script checks `/api/health` and refuses localhost or non-HTTPS origins. Without it, the script can still build an offline-capable debug APK; API-backed account and cinema services remain unavailable. It never embeds server credentials.

```bash
bun install --frozen-lockfile
bun run android:debug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. A deployable, authorized cinema feed is needed to verify live movie/showtime/seat journeys. Seat selection in this app is a preview unless the booking provider confirms a reservation; no payment flow is included.

## Release readiness

The web production build and local live guest discovery are verifiable, but this repository does not contain a configured hosting account or public API origin. The Android debug package therefore cannot reach remote account/discovery services until the owner supplies a deployed HTTPS API origin. Guest District access is read-only; booking holds and reservation confirmation require commercial provider authorization. Do not distribute a debug-signed APK as a production release. See the [completion matrix](./CINESCOPE_COMPLETION_MATRIX.md) and [release verification report](./RELEASE_VERIFICATION_REPORT.md) for exact evidence and remaining dependencies.
