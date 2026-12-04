# CineScope Data Sources & Integrity Policy

CineScope enforces a **strict anti-fabrication architecture**: every film playing in a city, every cinema venue, every showtime, and every localized/dubbed screening status must come from verified live sources or verified metadata.

## 1. Primary Theatrical Inventory — District MCP & Partner Adapters

- **Modules**:
  - `src/server/districtMcp/districtMcpClient.ts`
  - `src/server/districtMcp/districtMcpNormalizer.ts`
  - `src/server/districtMcp/districtMcpService.ts`
  - `src/server/ingestion/cinemaDataIngestionService.ts`
- **Role**: Sole source of truth for:
  - Active Indian cities supported for live cinema discovery
  - Currently playing theatrical films (`DistrictMovie`)
  - Live available screening languages per film (`languages`, `formats`, `showtimes`)
  - Cinema venues, screens, showtime slots, pricing tiers, and seat availability
- **Endpoints exposed to the frontend**:
  - `/api/district/movies`, `/api/district/cinemas`, `/api/district/showtimes`, `/api/district/seats`
- **Policy**: Never fabricate showtimes, cinema venues, or dubbed screening availability when District does not list a title in that language.

## 2. Supplementary Film Metadata — TMDB

- **Modules**:
  - `src/server/tmdbEnrichment.ts`
  - `src/server/cinemaCollage.ts`
  - `src/services/tmdbEnrichmentClient.ts`
- **Role**: Strictly supplementary metadata enrichment for real titles already returned by District (or classic cinema collage posters on the splash screen):
  - Verified `original_language` (ISO 639-1 code normalized to canonical language name, e.g., `ta → Tamil`, `hi → Hindi`, `te → Telugu`, `en → English`, `ml → Malayalam`, `kn → Kannada`)
  - Cast, crew, official trailers, runtime, synopsis, and high-resolution poster/backdrop fallbacks
- **Strict Binding**:
  - Responses carry `movieId` and `matched: boolean`.
  - Frontend enrichment (`CinemaCollectionRail.tsx`) and the pure classifier (`src/engine/industryClassification.ts`) reject mismatched `movieId` records so metadata from one movie can never bleed onto another.

## 3. Original vs. Dubbed Classification Rules

Implemented in `src/engine/industryClassification.ts`:

1. **Determine Verified Original Language**:
   - Prefer `movie.originalLanguage` if explicitly provided by District.
   - Otherwise use TMDB `originalLanguage` / `originalLanguageCode` **only if** `matched === true` and `movieId` matches `movie.districtMovieId`.
   - If neither exists, `originalLanguage` remains `null`.
2. **Determine Live Theatrical Languages**:
   - Extracted exclusively from live District `movie.languages` (normalized cleanly).
3. **Classify for a Selected Industry (e.g., Kollywood · Tamil)**:
   - **`ORIGINAL`**: `originalLanguage` is verified AND matches the industry's target language(s). Displayed first with a subtle `ORIGINAL` indicator.
   - **`DUBBED`**: `originalLanguage` is verified AND does **not** match the industry's target language(s) AND live District theatrical listings confirm the movie is screening in the target language(s). Displayed in a separate section below with a gold `DUBBED` badge and `Original: <Language>` metadata.
   - **`UNVERIFIED`**: Live District listings include the target language, but verified `originalLanguage` is unavailable. Rendered cleanly without fabricating either `ORIGINAL` or `DUBBED` badges.
4. **Empty Sections & Deduplication**:
   - Empty dubbed sections are completely omitted.
   - Movies are deduplicated by `districtMovieId` within each section.

## 4. Optional Integrations

- **Gemini API (`GEMINI_API_KEY`)**: Used strictly for optional AI Seat Advisor & discovery helper copy — never used to generate fictional movies, showtimes, or cinema inventory.
- **Google Places (`GOOGLE_PLACES_API_KEY`)**: Optional venue address/nearby context enrichment (`src/server/nearbyPlaces.ts`).
- **SMTP / Google OAuth (`SMTP_*`, `GOOGLE_CLIENT_*`)**: Optional production email delivery and Google Sign-In; defaults cleanly to local token preview / email-password + guest auth when unset.
