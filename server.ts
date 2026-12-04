import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  calculateBookingPrice,
  generateBookingReference,
  SEAT_HOLD_DURATION_MS,
} from './src/domain/bookingMath';
import {
  generateSeatsForAuditorium,
  recommendSeatsDeterministically,
} from './src/engine/auditoriumGeometry';
import type {
  Booking,
  Seat3D,
  SeatAdvisorPreference,
  SeatCategory,
} from './src/domain/types';
import { CinemaDataIngestionService } from './src/server/ingestion/cinemaDataIngestionService';
import { DistrictMcpService } from './src/server/districtMcp/districtMcpService';
import { fetchTmdbMovieEnrichment } from './src/server/tmdbEnrichment';
import {
  createSquadSession,
  getSquadSession,
  isValidSquadCode,
  joinSquadSession,
  subscribeToSquad,
  suggestMovieToSquad,
  suggestShowtimeToSquad,
  toggleMovieVoteInSquad,
  toggleShowtimeVoteInSquad,
} from './src/server/squadStore';
import { lookupNearbyPlacesForCinema } from './src/server/nearbyPlaces';
import { isAllowedPosterProxyUrl } from './src/engine/auditoriumDesignTemplates';
import { AuthStore } from './src/server/auth/authStore';
import { createAuthRouter, extractSessionToken } from './src/server/auth/authRouter';
import { loadCinemaCollageSets } from './src/server/cinemaCollage';

const ingestionService = new CinemaDataIngestionService();
const districtMcpService = new DistrictMcpService();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const STORE_PATH = path.resolve(__dirname, '.cinescope-data.json');
const AUTH_STORE_PATH = path.resolve(__dirname, '.cinescope-auth.json');
const authStore = new AuthStore(AUTH_STORE_PATH);

interface SeatHoldRecord {
  showId: string;
  seatId: string;
  sessionId: string;
  expiresAt: number;
}

interface PersistedState {
  bookings: Booking[];
  occupiedByShow: Record<string, string[]>;
  holds: SeatHoldRecord[];
}

function createInitialPersistedState(): PersistedState {
  return {
    bookings: [],
    occupiedByShow: {},
    holds: [],
  };
}

function loadState(): PersistedState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && Array.isArray(parsed.bookings) && parsed.occupiedByShow) {
        // Scrub any legacy seeded or fictional movie bookings from previous demo runs
        const cleanedBookings = parsed.bookings.filter(
          (b) =>
            b.id !== 'bk-seed-past-1' &&
            !String(b.movieId ?? '').startsWith('mov-') &&
            !String(b.cinemaId ?? '').startsWith('cin-'),
        );
        const cleanedState: PersistedState = {
          bookings: cleanedBookings,
          occupiedByShow: {},
          holds: Array.isArray(parsed.holds) ? parsed.holds : [],
        };
        if (cleanedBookings.length !== parsed.bookings.length) {
          saveState(cleanedState);
        }
        return cleanedState;
      }
    }
  } catch {
    // Fall back to clean empty state if store is unreadable
  }
  const initial = createInitialPersistedState();
  saveState(initial);
  return initial;
}

function saveState(state: PersistedState): void {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist CineScope store:', err);
  }
}

let db: PersistedState = loadState();

function purgeExpiredHolds(now: number = Date.now()): void {
  const before = db.holds.length;
  db.holds = db.holds.filter((h) => h.expiresAt > now);
  if (db.holds.length !== before) {
    saveState(db);
  }
}

function getLiveSeatsForShow(showId: string, sessionId?: string): Seat3D[] | null {
  const catalog = ingestionService.getCatalogState();
  const show = catalog.shows.find((s) => s.id === showId);
  if (!show || show.status === 'CANCELLED') return null;
  const spec = catalog.auditoriums.find((a) => a.id === show.auditoriumId);
  if (!spec) return null;

  const now = Date.now();
  purgeExpiredHolds(now);

  const occupied = new Set(db.occupiedByShow[show.id] ?? show.initialOccupiedSeats);
  const { seats } = generateSeatsForAuditorium(spec, show.basePrice, occupied);

  const activeHolds = db.holds.filter((h) => h.showId === show.id && h.expiresAt > now);
  const holdMap = new Map(activeHolds.map((h) => [h.seatId, h]));

  return seats.map((seat) => {
    const hold = holdMap.get(seat.id);
    if (!hold || seat.status === 'OCCUPIED') return seat;
    if (sessionId && hold.sessionId === sessionId) {
      return {
        ...seat,
        status: 'SELECTED',
        heldUntil: hold.expiresAt,
        heldBySession: hold.sessionId,
      };
    }
    return {
      ...seat,
      status: 'HELD',
      heldUntil: hold.expiresAt,
      heldBySession: hold.sessionId,
    };
  });
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  ingestionService.startScheduledSync();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'cinescope-api' });
  });

  app.get('/api/onboarding/cinema-collage', async (_req, res) => {
    try {
      const payload = await loadCinemaCollageSets();
      return res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load cinema collage.';
      return res.status(500).json({ error: message, splash: [], signin: [], source: 'unavailable' });
    }
  });

  // Mount complete CineScope Authentication & Account Management API
  app.use(
    '/api/auth',
    createAuthRouter({
      store: authStore,
      onUserDeleted: (deletedUserId) => {
        const before = db.bookings.length;
        db.bookings = db.bookings.filter((b) => b.userId !== deletedUserId);
        if (db.bookings.length !== before) {
          saveState(db);
        }
      },
    }),
  );

  app.get('/api/bootstrap', (req, res) => {
    const resolvedAuth = authStore.resolveSession(extractSessionToken(req));
    const effectiveUserId = resolvedAuth ? resolvedAuth.user.id : 'guest-default';
    const userBookings = db.bookings.filter((b) => b.userId === effectiveUserId);
    const catalogState = ingestionService.getCatalogState();
    res.json({
      movies: catalogState.movies,
      cinemas: catalogState.cinemas,
      auditoriums: catalogState.auditoriums,
      shows: catalogState.shows,
      bookings: userBookings,
      ingestion: catalogState.snapshot,
      dataMode: catalogState.snapshot.overallDataState === 'LIVE' ? 'hybrid-live' : 'demonstration',
    });
  });

  app.get('/api/admin/ingestion/status', (_req, res) => {
    res.json(ingestionService.getSnapshot());
  });

  app.post('/api/admin/ingestion/sync', async (_req, res) => {
    try {
      const snapshot = await ingestionService.triggerManualSync();
      const catalogState = ingestionService.getCatalogState();
      return res.json({
        snapshot,
        movies: catalogState.movies,
        cinemas: catalogState.cinemas,
        auditoriums: catalogState.auditoriums,
        shows: catalogState.shows,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sync run failed.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/api/admin/records/:entityType/:entityId', (req, res) => {
    const { entityType, entityId } = req.params;
    if (entityType !== 'movie' && entityType !== 'cinema' && entityType !== 'show') {
      return res.status(400).json({ error: 'entityType must be movie, cinema, or show.' });
    }
    const record = ingestionService.inspectRecord(entityType, entityId);
    if (!record) {
      return res.status(404).json({ error: 'Record not found in active ingestion store.' });
    }
    return res.json(record);
  });

  app.post('/api/webhooks/:provider', (req, res) => {
    const provider = req.params.provider;
    if (provider !== 'bms' && provider !== 'district') {
      return res.status(400).json({ error: 'Unsupported webhook provider.' });
    }
    const expectedSecret =
      provider === 'bms'
        ? process.env.BOOKMYSHOW_WEBHOOK_SECRET
        : process.env.DISTRICT_WEBHOOK_SECRET;
    if (expectedSecret) {
      const incomingSecret = String(req.headers['x-webhook-secret'] || '');
      if (incomingSecret !== expectedSecret) {
        return res.status(401).json({ error: 'Invalid provider webhook secret.' });
      }
    }

    const result = ingestionService.applyProviderWebhook(provider, req.body);
    if (!result.applied) {
      return res.status(404).json(result);
    }
    return res.json({ ...result, snapshot: ingestionService.getSnapshot() });
  });

  // =========================================================================
  // District MCP Backend Integration Routes (strictly separate from Commercial REST)
  // =========================================================================
  // Non-blocking warm-up discovery of District MCP capabilities on startup
  void districtMcpService.connectAndDiscover().catch(() => {
    // Failure is recorded honestly inside districtMcpService status snapshot
  });

  const parseFiniteCoord = (val: unknown, min: number, max: number): number | null => {
    if (val === undefined || val === null || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };

  app.get('/api/district-mcp/status', (_req, res) => {
    return res.json(districtMcpService.getStatus());
  });

  app.post('/api/district-mcp/connect', async (_req, res) => {
    try {
      const snapshot = await districtMcpService.connectAndDiscover();
      return res.json(snapshot);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'District MCP connection failed.',
        snapshot: districtMcpService.getStatus(),
      });
    }
  });

  app.get('/api/district-mcp/locations', async (req, res) => {
    const q = String(req.query.q ?? '').trim().slice(0, 100);
    if (q.length < 2) {
      return res.status(400).json({ error: 'Query parameter q must be at least 2 characters.' });
    }
    const result = await districtMcpService.resolveLocation(q);
    return res.json(result);
  });

  app.get('/api/district-mcp/discover', async (req, res) => {
    const city = String(req.query.city ?? 'Chennai').trim().slice(0, 80) || 'Chennai';
    const locality = req.query.locality ? String(req.query.locality).trim().slice(0, 100) : null;
    const lat = parseFiniteCoord(req.query.lat, -90, 90);
    const lng = parseFiniteCoord(req.query.lng, -180, 180);
    const isPreciseLocation = String(req.query.precise ?? 'false') === 'true';

    const result = await districtMcpService.discoverMoviesInCity({
      city,
      locality,
      lat,
      lng,
      isPreciseLocation,
    });
    return res.json(result);
  });

  app.get('/api/district-mcp/search', async (req, res) => {
    const keyword = String(req.query.q ?? '').trim().slice(0, 100);
    const city = String(req.query.city ?? 'Chennai').trim().slice(0, 80) || 'Chennai';
    const lat = parseFiniteCoord(req.query.lat, -90, 90);
    const lng = parseFiniteCoord(req.query.lng, -180, 180);
    const isPreciseLocation = String(req.query.precise ?? 'false') === 'true';
    if (keyword.length < 2) {
      return res.status(400).json({ error: 'Search keyword must be at least 2 characters.' });
    }
    const result = await districtMcpService.searchMovies({
      keyword,
      city,
      lat,
      lng,
      isPreciseLocation,
    });
    return res.json(result);
  });

  app.get('/api/district-mcp/movies/:movieId/details', async (req, res) => {
    const movieId = String(req.params.movieId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (!movieId) return res.status(400).json({ error: 'Valid movieId is required.' });
    const city = String(req.query.city ?? 'Chennai').trim().slice(0, 80) || 'Chennai';
    const lat = parseFiniteCoord(req.query.lat, -90, 90);
    const lng = parseFiniteCoord(req.query.lng, -180, 180);
    const result = await districtMcpService.retrieveMovieDetails({ movieId, city, lat, lng });
    return res.json(result);
  });

  app.get('/api/district-mcp/movies/:movieId/showtimes', async (req, res) => {
    const movieId = String(req.params.movieId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (!movieId) return res.status(400).json({ error: 'Valid movieId is required.' });
    const city = String(req.query.city ?? 'Chennai').trim().slice(0, 80) || 'Chennai';
    const locality = req.query.locality ? String(req.query.locality).trim().slice(0, 100) : null;
    const dateRaw = req.query.date ? String(req.query.date).trim() : undefined;
    const date = dateRaw && /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : undefined;
    const languageId = req.query.languageId
      ? String(req.query.languageId).trim().slice(0, 60)
      : undefined;
    const cinemaName = req.query.cinemaName
      ? String(req.query.cinemaName).trim().slice(0, 80)
      : undefined;
    const lat = parseFiniteCoord(req.query.lat, -90, 90);
    const lng = parseFiniteCoord(req.query.lng, -180, 180);
    const isPreciseLocation = String(req.query.precise ?? 'false') === 'true';

    const result = await districtMcpService.findAvailableShows({
      movieId,
      city,
      locality,
      date,
      languageId,
      cinemaName,
      lat,
      lng,
      isPreciseLocation,
    });
    return res.json(result);
  });

  app.get('/api/district-mcp/shows/:cinemaId/:sessionId/seats', async (req, res) => {
    const cinemaId = String(req.params.cinemaId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
    const sessionId = String(req.params.sessionId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (!cinemaId || !sessionId) {
      return res.status(400).json({ error: 'Valid cinemaId and sessionId are required.' });
    }
    const result = await districtMcpService.retrieveSeatAvailabilityAndPricing({
      cinemaId,
      sessionId,
    });
    return res.json(result);
  });

  app.post('/api/district-mcp/booking/hold', async (req, res) => {
    const body = (req.body ?? {}) as {
      cinemaId?: string;
      sessionId?: string;
      seatLabels?: string[];
      explicitUserConfirmation?: boolean;
    };
    const result = await districtMcpService.createSeatHold({
      cinemaId: String(body.cinemaId ?? ''),
      sessionId: String(body.sessionId ?? ''),
      seatLabels: Array.isArray(body.seatLabels) ? body.seatLabels.map(String) : [],
      explicitUserConfirmation: body.explicitUserConfirmation === true,
    });
    return res.status(result.allowed ? 200 : 403).json(result);
  });

  app.post('/api/district-mcp/booking/pay', async (req, res) => {
    const body = (req.body ?? {}) as { explicitUserConfirmation?: boolean };
    const result = await districtMcpService.initiateBookingOrPayment({
      action: 'PAYMENT',
      explicitUserConfirmation: body.explicitUserConfirmation === true,
    });
    return res.status(result.allowed ? 200 : 403).json(result);
  });

  app.post('/api/district-mcp/booking/cancel', async (req, res) => {
    const body = (req.body ?? {}) as { explicitUserConfirmation?: boolean };
    const result = await districtMcpService.initiateBookingOrPayment({
      action: 'CANCEL_PAYMENT',
      explicitUserConfirmation: body.explicitUserConfirmation === true,
    });
    return res.status(result.allowed ? 200 : 403).json(result);
  });

  // =========================================================================
  // Supplementary TMDB Metadata & Verified IMAX Spotlight Discovery
  // =========================================================================
  app.get('/api/tmdb/enrich', async (req, res) => {
    const title = String(req.query.title ?? '').trim().slice(0, 120);
    const year = req.query.year ? String(req.query.year).trim().slice(0, 10) : null;
    const movieId = req.query.movieId ? String(req.query.movieId).trim().slice(0, 64) : null;
    const languages = req.query.languages
      ? String(req.query.languages)
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 10)
      : undefined;
    if (title.length < 2) {
      return res.status(400).json({ error: 'Valid movie title is required.' });
    }
    const result = await fetchTmdbMovieEnrichment({ movieId, title, year, languages });
    return res.json(result);
  });

  const imaxSpotlightCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const IMAX_CACHE_TTL_MS = 3 * 60 * 1000;

  app.get('/api/district-mcp/imax-spotlight', async (req, res) => {
    const city = String(req.query.city ?? 'Chennai').trim().slice(0, 80) || 'Chennai';
    const cacheKey = city.toLowerCase();
    const cached = imaxSpotlightCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.payload);
    }

    try {
      const discovery = await districtMcpService.discoverMoviesInCity({ city });
      const liveMovies = discovery.movies ?? [];

      const inspected = await Promise.all(
        liveMovies.slice(0, 8).map(async (movie) => {
          const [showtimesRes, tmdbMeta] = await Promise.all([
            districtMcpService
              .findAvailableShows({ movieId: movie.districtMovieId, city })
              .catch(() => null),
            fetchTmdbMovieEnrichment({
              movieId: movie.districtMovieId,
              title: movie.title,
              year: movie.releaseDate,
              languages: movie.languages,
            }).catch(() => null),
          ]);

          const localImaxShows: Array<{
            showtimeId: string;
            cinemaId: string;
            cinemaName: string;
            cinemaLocality: string | null;
            date: string;
            startTime12: string;
            startTime24: string;
            language: string;
            format: string;
            screenName: string;
            minPrice: number | null;
            availableSeats: number | null;
            availabilityState: string;
          }> = [];

          if (showtimesRes) {
            for (const cinema of showtimesRes.cinemas) {
              for (const s of cinema.shows) {
                const isImaxShow =
                  /\bimax\b/i.test(s.format) || /\bimax\b/i.test(s.auditoriumName || '');
                if (isImaxShow) {
                  localImaxShows.push({
                    showtimeId: s.districtShowId,
                    cinemaId: cinema.districtCinemaId,
                    cinemaName: cinema.name,
                    cinemaLocality: cinema.locality,
                    date: s.date,
                    startTime12: s.startTime12,
                    startTime24: s.startTime24,
                    language: s.language,
                    format: s.format,
                    screenName: s.physicalScreenNumber || s.auditoriumName,
                    minPrice: s.minPrice,
                    availableSeats: s.availableSeats,
                    availabilityState: s.availabilityState,
                  });
                }
              }
            }
          }

          return { movie, localImaxShows, tmdbMeta };
        }),
      );

      const imaxMovies: Array<{
        movie: (typeof liveMovies)[number];
        classification:
          | 'SHOWING_IN_IMAX_LOCAL'
          | 'OFFICIALLY_RELEASED_IN_IMAX'
          | 'VERIFIED_IMAX_COMPATIBLE';
        classificationLabel: string;
        localScreeningCount: number;
        localCinemaCount: number;
        formats: string[];
        minPrice: number | null;
        backdropUrl: string | null;
        rating: number | null;
        shows: (typeof inspected)[number]['localImaxShows'];
      }> = [];

      const imaxCinemaMap = new Map<
        string,
        {
          cinemaId: string;
          cinemaName: string;
          locality: string | null;
          formats: Set<string>;
          minPrice: number | null;
          movies: Set<string>;
          shows: Array<
            (typeof inspected)[number]['localImaxShows'][number] & {
              movieId: string;
              movieTitle: string;
              moviePosterUrl: string | null;
            }
          >;
        }
      >();

      for (const entry of inspected) {
        const hasLocalImax = entry.localImaxShows.length > 0;
        const tmdbClass = entry.tmdbMeta?.imaxClassification ?? null;

        if (hasLocalImax) {
          const cinemaIds = new Set(entry.localImaxShows.map((s) => s.cinemaId));
          const formats = Array.from(new Set(entry.localImaxShows.map((s) => s.format)));
          const prices = entry.localImaxShows
            .map((s) => s.minPrice)
            .filter((p): p is number => typeof p === 'number' && p > 0);

          imaxMovies.push({
            movie: entry.movie,
            classification: 'SHOWING_IN_IMAX_LOCAL',
            classificationLabel: `Showing in IMAX in ${city}`,
            localScreeningCount: entry.localImaxShows.length,
            localCinemaCount: cinemaIds.size,
            formats,
            minPrice: prices.length > 0 ? Math.min(...prices) : null,
            backdropUrl: entry.tmdbMeta?.backdropUrl ?? entry.movie.posterUrl,
            rating: entry.tmdbMeta?.rating ?? null,
            shows: entry.localImaxShows,
          });

          for (const show of entry.localImaxShows) {
            let c = imaxCinemaMap.get(show.cinemaId);
            if (!c) {
              c = {
                cinemaId: show.cinemaId,
                cinemaName: show.cinemaName,
                locality: show.cinemaLocality,
                formats: new Set(),
                minPrice: show.minPrice,
                movies: new Set(),
                shows: [],
              };
              imaxCinemaMap.set(show.cinemaId, c);
            }
            c.formats.add(show.format);
            c.movies.add(entry.movie.title);
            if (
              typeof show.minPrice === 'number' &&
              show.minPrice > 0 &&
              (c.minPrice === null || show.minPrice < c.minPrice)
            ) {
              c.minPrice = show.minPrice;
            }
            c.shows.push({
              ...show,
              movieId: entry.movie.districtMovieId,
              movieTitle: entry.movie.title,
              moviePosterUrl: entry.movie.posterUrl,
            });
          }
        } else if (tmdbClass) {
          imaxMovies.push({
            movie: entry.movie,
            classification: tmdbClass,
            classificationLabel:
              tmdbClass === 'OFFICIALLY_RELEASED_IN_IMAX'
                ? 'Officially Released in IMAX'
                : 'Verified IMAX-Compatible',
            localScreeningCount: 0,
            localCinemaCount: 0,
            formats: ['IMAX'],
            minPrice: null,
            backdropUrl: entry.tmdbMeta?.backdropUrl ?? entry.movie.posterUrl,
            rating: entry.tmdbMeta?.rating ?? null,
            shows: [],
          });
        }
      }

      const imaxCinemas = Array.from(imaxCinemaMap.values()).map((c) => ({
        cinemaId: c.cinemaId,
        cinemaName: c.cinemaName,
        locality: c.locality,
        formats: Array.from(c.formats),
        minPrice: c.minPrice,
        movies: Array.from(c.movies),
        shows: c.shows.sort((a, b) => a.startTime24.localeCompare(b.startTime24)),
      }));

      const payload = {
        city,
        retrievedAt: new Date().toISOString(),
        localImaxCount: imaxCinemas.reduce((sum, c) => sum + c.shows.length, 0),
        movies: imaxMovies,
        imaxCinemas,
        emptyMessage: 'No confirmed IMAX screenings are available in your city right now.',
      };

      imaxSpotlightCache.set(cacheKey, { expiresAt: Date.now() + IMAX_CACHE_TTL_MS, payload });
      return res.json(payload);
    } catch {
      return res.json({
        city,
        retrievedAt: new Date().toISOString(),
        localImaxCount: 0,
        movies: [],
        imaxCinemas: [],
        emptyMessage: 'No confirmed IMAX screenings are available in your city right now.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // Live City Cinemas Aggregator (Auditorium Explorer — strictly live venues)
  // --------------------------------------------------------------------------
  const cityCinemasCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const CITY_CINEMAS_CACHE_TTL_MS = 4 * 60 * 1000;

  app.get('/api/district-mcp/cinemas', async (req, res) => {
    const city = String(req.query.city || 'Chennai').trim();
    const cacheKey = city.toLowerCase();
    const cached = cityCinemasCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.payload);
    }

    try {
      const discovery = await districtMcpService.discoverMoviesInCity({ city });
      const topMovies = discovery.movies.slice(0, 6);

      const cinemaMap = new Map<
        string,
        {
          cinemaId: string;
          cinemaName: string;
          locality: string | null;
          address: string | null;
          amenities: Set<string>;
          formats: Set<string>;
          screens: Set<string>;
          movies: Map<string, { movieId: string; title: string; posterUrl: string | null }>;
          minPrice: number | null;
          shows: Array<{
            showtimeId: string;
            cinemaId: string;
            cinemaName: string;
            cinemaLocality: string | null;
            movieId: string;
            movieTitle: string;
            moviePosterUrl: string | null;
            screenName: string;
            date: string;
            startTime12: string;
            startTime24: string;
            language: string;
            format: string;
            minPrice: number | null;
            availableSeats: number | null;
            availabilityState: string;
          }>;
        }
      >();

      await Promise.all(
        topMovies.map(async (movie) => {
          try {
            const stRes = await districtMcpService.findAvailableShows({
              movieId: movie.districtMovieId,
              city,
            });
            for (const c of stRes.cinemas) {
              let entry = cinemaMap.get(c.districtCinemaId);
              if (!entry) {
                entry = {
                  cinemaId: c.districtCinemaId,
                  cinemaName: c.name,
                  locality: c.locality ?? null,
                  address: c.address ?? null,
                  amenities: new Set<string>(),
                  formats: new Set<string>(),
                  screens: new Set<string>(),
                  movies: new Map(),
                  minPrice: null,
                  shows: [],
                };
                cinemaMap.set(c.districtCinemaId, entry);
              }
              for (const am of c.amenities ?? []) {
                if (am) entry.amenities.add(am);
              }
              entry.movies.set(movie.districtMovieId, {
                movieId: movie.districtMovieId,
                title: movie.title,
                posterUrl: movie.posterUrl ?? null,
              });
              for (const show of c.shows) {
                const screenLabel = show.physicalScreenNumber || show.auditoriumName || 'Screen';
                if (show.format) entry.formats.add(show.format);
                if (screenLabel) entry.screens.add(screenLabel);
                if (
                  typeof show.minPrice === 'number' &&
                  show.minPrice > 0 &&
                  (entry.minPrice === null || show.minPrice < entry.minPrice)
                ) {
                  entry.minPrice = show.minPrice;
                }
                entry.shows.push({
                  showtimeId: show.districtShowId,
                  cinemaId: c.districtCinemaId,
                  cinemaName: c.name,
                  cinemaLocality: c.locality ?? null,
                  movieId: movie.districtMovieId,
                  movieTitle: movie.title,
                  moviePosterUrl: movie.posterUrl ?? null,
                  screenName: screenLabel,
                  date: show.date,
                  startTime12: show.startTime12,
                  startTime24: show.startTime24,
                  language: show.language,
                  format: show.format,
                  minPrice: show.minPrice ?? null,
                  availableSeats: show.availableSeats ?? null,
                  availabilityState: show.availabilityState,
                });
              }
            }
          } catch {
            // Skip individual movie errors without failing whole city list
          }
        }),
      );

      const cinemasList = Array.from(cinemaMap.values())
        .map((c) => ({
          cinemaId: c.cinemaId,
          cinemaName: c.cinemaName,
          locality: c.locality,
          address: c.address,
          amenities: Array.from(c.amenities),
          formats: Array.from(c.formats).sort(),
          screens: Array.from(c.screens),
          movies: Array.from(c.movies.values()),
          minPrice: c.minPrice,
          shows: c.shows.sort((a, b) => a.startTime24.localeCompare(b.startTime24)),
        }))
        .sort((a, b) => b.shows.length - a.shows.length);

      const payload = {
        city,
        retrievedAt: new Date().toISOString(),
        freshness: cinemasList.length > 0 ? 'LIVE' : 'EMPTY',
        cinemas: cinemasList,
      };
      cityCinemasCache.set(cacheKey, {
        expiresAt: Date.now() + CITY_CINEMAS_CACHE_TTL_MS,
        payload,
      });
      return res.json(payload);
    } catch {
      return res.json({
        city,
        retrievedAt: new Date().toISOString(),
        freshness: 'UNAVAILABLE',
        cinemas: [],
      });
    }
  });

  // --------------------------------------------------------------------------
  // Nearby Dining & Cafes Lookup (Allowlisted OpenStreetMap — Movie Night Planner)
  // --------------------------------------------------------------------------
  app.get('/api/places/nearby', async (req, res) => {
    const cinemaName = String(req.query.cinemaName || '').trim();
    const locality = String(req.query.locality || '').trim();
    const city = String(req.query.city || 'Chennai').trim();
    if (!cinemaName && !locality) {
      return res.status(400).json({ error: 'Cinema name or locality is required.' });
    }
    const result = await lookupNearbyPlacesForCinema({ cinemaName, locality, city });
    return res.json(result);
  });

  // --------------------------------------------------------------------------
  // CineScope Squad Collaborative Booking Routes (Server-Authoritative + SSE)
  // --------------------------------------------------------------------------
  app.post('/api/squad/sessions', (req, res) => {
    const { hostName, city, title } = (req.body ?? {}) as {
      hostName?: string;
      city?: string;
      title?: string;
    };
    const created = createSquadSession({
      hostName: hostName ?? 'Cinema Host',
      city: city ?? 'Chennai',
      title,
    });
    return res.status(201).json(created);
  });

  app.get('/api/squad/sessions/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!isValidSquadCode(code)) {
      return res.status(400).json({ error: 'Invalid Squad code format.' });
    }
    const session = getSquadSession(code);
    if (!session) {
      return res.status(404).json({ error: 'Squad session not found or expired.' });
    }
    return res.json({ session });
  });

  app.get('/api/squad/sessions/:code/stream', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!isValidSquadCode(code)) {
      return res.status(400).json({ error: 'Invalid Squad code format.' });
    }
    const session = getSquadSession(code);
    if (!session) {
      return res.status(404).json({ error: 'Squad session not found or expired.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSession = (s: unknown) => {
      res.write(`event: squad\ndata: ${JSON.stringify(s)}\n\n`);
    };

    sendSession(session);
    const unsubscribe = subscribeToSquad(code, sendSession);
    const heartbeat = setInterval(() => {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  app.post('/api/squad/sessions/:code/join', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const { participantName } = (req.body ?? {}) as { participantName?: string };
    const result = joinSquadSession({ code, participantName: participantName ?? '' });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/squad/sessions/:code/movies', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const body = (req.body ?? {}) as {
      participantId?: string;
      movieId?: string;
      title?: string;
      posterUrl?: string | null;
      languages?: string[];
      genres?: string[];
    };
    const result = suggestMovieToSquad({
      code,
      participantId: body.participantId ?? '',
      movieId: body.movieId ?? '',
      title: body.title ?? '',
      posterUrl: body.posterUrl ?? null,
      languages: body.languages,
      genres: body.genres,
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/squad/sessions/:code/movies/vote', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const { participantId, movieId } = (req.body ?? {}) as {
      participantId?: string;
      movieId?: string;
    };
    const result = toggleMovieVoteInSquad({
      code,
      participantId: participantId ?? '',
      movieId: movieId ?? '',
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/squad/sessions/:code/showtimes', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const { participantId, showtime } = (req.body ?? {}) as {
      participantId?: string;
      showtime?: Parameters<typeof suggestShowtimeToSquad>[0]['showtime'];
    };
    if (!showtime) {
      return res.status(400).json({ error: 'Showtime payload is required.' });
    }
    const result = suggestShowtimeToSquad({
      code,
      participantId: participantId ?? '',
      showtime,
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/squad/sessions/:code/showtimes/vote', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const { participantId, showtimeId } = (req.body ?? {}) as {
      participantId?: string;
      showtimeId?: string;
    };
    const result = toggleShowtimeVoteInSquad({
      code,
      participantId: participantId ?? '',
      showtimeId: showtimeId ?? '',
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/shows/:showId/revalidate', async (req, res) => {
    const showId = req.params.showId;
    const { seatIds, sessionId } = (req.body ?? {}) as {
      seatIds?: string[];
      sessionId?: string;
    };
    const now = Date.now();
    purgeExpiredHolds(now);

    const catalog = ingestionService.getAllShowsIncludingCancelled();
    const show = catalog.find((s) => s.id === showId);
    const occupied = new Set(db.occupiedByShow[showId] ?? show?.initialOccupiedSeats ?? []);
    const conflictingHolds = new Set(
      db.holds
        .filter((h) => h.showId === showId && h.sessionId !== sessionId && h.expiresAt > now)
        .map((h) => h.seatId),
    );

    const result = await ingestionService.revalidateShowSeats({
      showId,
      seatIds: Array.isArray(seatIds) ? seatIds : [],
      currentlyOccupied: occupied,
      conflictingHolds,
    });
    return res.json(result);
  });

  app.get('/api/shows/:showId/seats', (req, res) => {
    const showId = req.params.showId;
    const sessionId = String(req.query.sessionId || '');
    const catalog = ingestionService.getCatalogState();
    const show = catalog.shows.find((s) => s.id === showId);
    if (!show) {
      return res.status(404).json({ error: 'Show not found or cancelled.' });
    }
    const auditorium = catalog.auditoriums.find((a) => a.id === show.auditoriumId);
    const seats = getLiveSeatsForShow(showId, sessionId);
    if (!auditorium || !seats) {
      return res.status(404).json({ error: 'Auditorium inventory unavailable.' });
    }
    return res.json({
      show,
      auditorium,
      seats,
      serverTime: Date.now(),
    });
  });

  app.post('/api/shows/:showId/hold', (req, res) => {
    const showId = req.params.showId;
    const { seatIds, sessionId } = req.body as { seatIds?: string[]; sessionId?: string };

    if (!sessionId || !Array.isArray(seatIds)) {
      return res.status(400).json({ error: 'Invalid hold request parameters.' });
    }
    if (seatIds.length > 6) {
      return res.status(400).json({ error: 'You can select up to 6 seats per booking.' });
    }

    const catalog = ingestionService.getCatalogState();
    const show = catalog.shows.find((s) => s.id === showId);
    if (!show || show.status === 'CANCELLED') {
      return res.status(404).json({ error: 'Show not found or has been cancelled.' });
    }

    const now = Date.now();
    purgeExpiredHolds(now);

    const occupied = new Set(db.occupiedByShow[showId] ?? show.initialOccupiedSeats);
    const liveSeats = getLiveSeatsForShow(showId, sessionId) ?? [];
    const seatById = new Map(liveSeats.map((s) => [s.id, s]));

    // Validate all requested seats atomically before mutating state
    for (const seatId of seatIds) {
      const seat = seatById.get(seatId);
      if (!seat) {
        return res.status(400).json({ error: `Seat ${seatId} does not exist in this auditorium.` });
      }
      if (occupied.has(seatId)) {
        return res.status(409).json({ error: `Seat ${seatId} has already been booked.` });
      }
      const conflictingHold = db.holds.find(
        (h) =>
          h.showId === showId &&
          h.seatId === seatId &&
          h.sessionId !== sessionId &&
          h.expiresAt > now,
      );
      if (conflictingHold) {
        return res
          .status(409)
          .json({ error: `Seat ${seatId} is temporarily held by another guest.` });
      }
    }

    // Replace holds for this session on this show
    const heldUntil = now + SEAT_HOLD_DURATION_MS;
    db.holds = db.holds.filter((h) => !(h.showId === showId && h.sessionId === sessionId));
    for (const seatId of seatIds) {
      db.holds.push({ showId, seatId, sessionId, expiresAt: heldUntil });
    }
    saveState(db);

    const updatedSeats = getLiveSeatsForShow(showId, sessionId) ?? [];
    return res.json({ heldUntil, seats: updatedSeats });
  });

  app.delete('/api/shows/:showId/hold', (req, res) => {
    const showId = req.params.showId;
    const { sessionId } = (req.body ?? {}) as { sessionId?: string };
    if (sessionId) {
      db.holds = db.holds.filter((h) => !(h.showId === showId && h.sessionId === sessionId));
      saveState(db);
    }
    return res.json({ released: true });
  });

  app.post('/api/bookings', async (req, res) => {
    const {
      showId,
      seatIds,
      sessionId,
      userId,
      simulatedPaymentToken,
      paymentMethodLabel,
    } = req.body as {
      showId?: string;
      seatIds?: string[];
      sessionId?: string;
      userId?: string;
      simulatedPaymentToken?: string;
      paymentMethodLabel?: string;
    };

    if (
      !showId ||
      !Array.isArray(seatIds) ||
      seatIds.length === 0 ||
      !sessionId ||
      !simulatedPaymentToken
    ) {
      return res.status(400).json({ error: 'Incomplete booking confirmation request.' });
    }

    const catalog = ingestionService.getCatalogState();
    const show = catalog.shows.find((s) => s.id === showId);
    if (!show || show.status === 'CANCELLED') {
      return res.status(404).json({ error: 'Show not found or has been cancelled.' });
    }

    const movie = catalog.movies.find((m) => m.id === show.movieId);
    const cinema = catalog.cinemas.find((c) => c.id === show.cinemaId);
    const audi = catalog.auditoriums.find((a) => a.id === show.auditoriumId);
    if (!movie || !cinema || !audi) {
      return res.status(500).json({ error: 'Catalog integrity error for selected show.' });
    }

    const now = Date.now();
    purgeExpiredHolds(now);

    const occupied = new Set(db.occupiedByShow[showId] ?? show.initialOccupiedSeats);
    const conflictingHolds = new Set(
      db.holds
        .filter((h) => h.showId === showId && h.sessionId !== sessionId && h.expiresAt > now)
        .map((h) => h.seatId),
    );

    // Mandatory pre-booking revalidation against authoritative provider / server inventory
    const revalidation = await ingestionService.revalidateShowSeats({
      showId,
      seatIds,
      currentlyOccupied: occupied,
      conflictingHolds,
    });
    if (!revalidation.available) {
      return res.status(409).json({ error: revalidation.message });
    }

    const generated = generateSeatsForAuditorium(audi, revalidation.updatedBasePrice, occupied);
    const seatById = new Map(generated.seats.map((s) => [s.id, s]));

    const confirmedSeatRecords: Seat3D[] = [];
    for (const seatId of seatIds) {
      const seat = seatById.get(seatId);
      if (!seat) {
        return res.status(400).json({ error: `Invalid seat ID: ${seatId}` });
      }
      if (occupied.has(seatId)) {
        return res
          .status(409)
          .json({ error: `Seat ${seatId} was just booked by another user.` });
      }
      if (conflictingHolds.has(seatId)) {
        return res
          .status(409)
          .json({ error: `Seat ${seatId} is currently held by another session.` });
      }
      confirmedSeatRecords.push(seat);
    }

    // Server-side authoritative price recalculation
    const priceBreakdown = calculateBookingPrice(confirmedSeatRecords);
    const seatCategories: Record<string, SeatCategory> = {};
    for (const s of confirmedSeatRecords) {
      seatCategories[s.id] = s.category;
    }

    // Transactional commit: mark seats occupied and clear holds
    const nextOccupied = Array.from(new Set([...occupied, ...seatIds]));
    db.occupiedByShow[showId] = nextOccupied;
    db.holds = db.holds.filter(
      (h) => !(h.showId === showId && (h.sessionId === sessionId || seatIds.includes(h.seatId))),
    );

    const resolvedAuth = authStore.resolveSession(extractSessionToken(req));
    const booking: Booking = {
      id: `bk-${Date.now().toString(36)}`,
      bookingReference: generateBookingReference(Date.now() + seatIds.length * 997),
      userId: resolvedAuth ? resolvedAuth.user.id : 'guest-default',
      showId: show.id,
      movieId: movie.id,
      movieTitle: movie.title,
      moviePoster: movie.poster,
      cinemaId: cinema.id,
      cinemaName: cinema.name,
      cinemaLocality: cinema.locality,
      auditoriumName: audi.name,
      date: show.date,
      startTime: show.startTime,
      language: show.language,
      format: show.format,
      seatIds: [...seatIds].sort(),
      seatCategories,
      priceBreakdown,
      bookingStatus: 'UPCOMING',
      paymentStatus: 'SIMULATED_PAID',
      paymentMethodLabel: paymentMethodLabel || 'Simulated Payment',
      isSimulated: true,
      createdAt: new Date().toISOString(),
    };

    db.bookings.unshift(booking);
    saveState(db);

    return res.status(201).json({ booking });
  });

  app.post('/api/bookings/:bookingId/cancel', (req, res) => {
    const booking = db.bookings.find((b) => b.id === req.params.bookingId);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    if (booking.userId !== 'guest-default') {
      const resolvedAuth = authStore.resolveSession(extractSessionToken(req));
      if (!resolvedAuth || resolvedAuth.user.id !== booking.userId) {
        return res.status(403).json({ error: 'You are not authorized to cancel this booking.' });
      }
    }
    if (booking.bookingStatus !== 'UPCOMING') {
      return res.status(400).json({ error: 'Only upcoming bookings can be cancelled.' });
    }

    booking.bookingStatus = 'CANCELLED';
    booking.paymentStatus = 'REFUNDED';

    const existing = db.occupiedByShow[booking.showId] ?? [];
    db.occupiedByShow[booking.showId] = existing.filter(
      (seatId) => !booking.seatIds.includes(seatId),
    );
    saveState(db);

    return res.json({ booking });
  });

  // -------------------------------------------------------------------------
  // Gemini AI Endpoints (grounded strictly in deterministic geometry & catalog)
  // -------------------------------------------------------------------------

  app.post('/api/ai/seat-advisor', async (req, res) => {
    const { showId, sessionId, preference, groupSize, customNote } = req.body as {
      showId?: string;
      sessionId?: string;
      preference?: SeatAdvisorPreference;
      groupSize?: number;
      customNote?: string;
    };

    if (!showId || !preference) {
      return res.status(400).json({ error: 'showId and preference are required.' });
    }

    const catalog = ingestionService.getCatalogState();
    const show = catalog.shows.find((s) => s.id === showId);
    if (!show) return res.status(404).json({ error: 'Show not found.' });
    const spec = catalog.auditoriums.find((a) => a.id === show.auditoriumId);
    const seats = getLiveSeatsForShow(showId, sessionId);
    if (!spec || !seats) return res.status(404).json({ error: 'Seat inventory unavailable.' });

    // 1. Deterministic geometry engine computes exact verified available candidates
    const candidates = recommendSeatsDeterministically(
      seats,
      spec,
      preference,
      groupSize ?? 2,
    );

    if (candidates.length === 0) {
      return res.json({
        preference,
        groupSize: groupSize ?? 2,
        recommendedSeatIds: [],
        alternateGroups: [],
        explanation:
          'No contiguous group of available seats matches that exact group size in this showtime. Try reducing group size or splitting across adjacent rows.',
        mode: 'demonstration',
        groundingNote:
          'Computed deterministically from live auditorium seat inventory and 3D coordinates.',
      });
    }

    const topCandidate = candidates[0];
    const ai = getGeminiClient();

    if (!ai) {
      return res.json({
        preference,
        groupSize: groupSize ?? 2,
        recommendedSeatIds: topCandidate.seatIds,
        alternateGroups: candidates,
        explanation: `Demonstration Mode (Gemini API key not configured): Based on exact 3D auditorium coordinates, ${topCandidate.seatIds.join(', ')} offers ${topCandidate.deterministicReason.toLowerCase()}`,
        mode: 'demonstration',
        groundingNote:
          'Seat availability and coordinates are computed deterministically by CineScope Geometry Engine.',
      });
    }

    try {
      const prompt = [
        `You are CineScope Seat Advisor for an Indian cinema booking app.`,
        `The deterministic 3D geometry engine has ALREADY selected the best available seats from real inventory.`,
        `DO NOT invent seat IDs, prices, or dimensions. Only explain why the chosen candidate fits the user's request.`,
        `Auditorium: ${spec.name} (${spec.format}, reconstruction confidence: ${spec.reconstructionConfidence}).`,
        `User preference: ${preference}, group size: ${groupSize ?? 2}${customNote ? `, note: "${customNote}"` : ''}.`,
        `Top deterministic seat candidate: ${JSON.stringify(topCandidate)}`,
        `Alternate candidates: ${JSON.stringify(candidates.slice(1))}`,
        `Write a crisp 2-sentence explanation referencing exact seat IDs, distance in meters, and horizontal/vertical angles.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanation: {
                type: Type.STRING,
                description: 'Concise 2-sentence explanation grounded strictly in the provided seat metrics.',
              },
            },
            required: ['explanation'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as { explanation?: string };
      return res.json({
        preference,
        groupSize: groupSize ?? 2,
        recommendedSeatIds: topCandidate.seatIds,
        alternateGroups: candidates,
        explanation: parsed.explanation || topCandidate.deterministicReason,
        mode: 'gemini',
        groundingNote:
          'Gemini reasoning grounded strictly in CineScope deterministic 3D geometry & live seat inventory.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini request failed.';
      return res.status(502).json({
        error: `Seat Advisor AI error: ${message}`,
      });
    }
  });

  app.post('/api/ai/discover', async (req, res) => {
    const { query } = req.body as { query?: string };
    const cleanQuery = (query ?? '').trim();
    if (!cleanQuery) {
      return res.status(400).json({ error: 'Please enter a movie or cinema preference to search.' });
    }

    const ai = getGeminiClient();
    const catalog = ingestionService.getCatalogState();
    const catalogSnapshot = {
      movies: catalog.movies.map((m) => ({
        id: m.id,
        title: m.title,
        genres: m.genres,
        languages: m.languages,
        formats: m.formats,
        rating: m.rating,
        status: m.status,
        description: m.description,
      })),
      cinemas: catalog.cinemas.map((c) => ({
        id: c.id,
        name: c.name,
        city: c.city,
        locality: c.locality,
        formats: c.formats,
        amenities: c.amenities,
      })),
    };

    if (!ai) {
      const q = cleanQuery.toLowerCase();
      const matchedMovies = catalog.movies.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.genres.some((g) => q.includes(g.toLowerCase())) ||
          m.languages.some((l) => q.includes(l.toLowerCase())) ||
          m.formats.some((f) => q.includes(f.toLowerCase())),
      );
      const matchedCinemas = catalog.cinemas.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.formats.some((f) => q.includes(f.toLowerCase())) ||
          c.amenities.some((a) => a.toLowerCase().includes(q)),
      );

      const fallbackMovies = matchedMovies.length > 0 ? matchedMovies : catalog.movies.slice(0, 2);
      return res.json({
        query: cleanQuery,
        matchedMovieIds: fallbackMovies.map((m) => m.id),
        matchedCinemaIds: matchedCinemas.map((c) => c.id),
        summary: `Demonstration Mode: Matched ${fallbackMovies.length} title(s) from the CineScope catalog for "${cleanQuery}".`,
        mode: 'demonstration',
      });
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Match the user's cinema query strictly against this CineScope catalog. Never invent movies, cinemas, prices, or showtimes.\nQuery: "${cleanQuery}"\nCatalog: ${JSON.stringify(catalogSnapshot)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchedMovieIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              matchedCinemaIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              summary: {
                type: Type.STRING,
              },
            },
            required: ['matchedMovieIds', 'matchedCinemaIds', 'summary'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        matchedMovieIds?: string[];
        matchedCinemaIds?: string[];
        summary?: string;
      };

      const validMovieIds = new Set(catalog.movies.map((m) => m.id));
      const validCinemaIds = new Set(catalog.cinemas.map((c) => c.id));

      return res.json({
        query: cleanQuery,
        matchedMovieIds: (parsed.matchedMovieIds ?? []).filter((id) => validMovieIds.has(id)),
        matchedCinemaIds: (parsed.matchedCinemaIds ?? []).filter((id) => validCinemaIds.has(id)),
        summary: parsed.summary || 'Filtered catalog based on your preferences.',
        mode: 'gemini',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Discovery AI request failed.';
      return res.status(502).json({ error: `AI Discovery error: ${message}` });
    }
  });

  app.post('/api/ai/analyze-auditorium', async (req, res) => {
    const { description, imageBase64, mimeType } = req.body as {
      description?: string;
      imageBase64?: string;
      mimeType?: string;
    };

    const cleanDesc = (description ?? '').trim();
    if (!cleanDesc && !imageBase64) {
      return res.status(400).json({ error: 'Provide an auditorium description or authorised photo.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.json({
        estimatedRows: 8,
        estimatedSeatsPerRow: 12,
        estimatedScreenWidthMeters: 14.0,
        estimatedFloorSlopeDeg: 11.5,
        aislePattern: 'Central aisle + dual side aisles (estimated)',
        confidence: 'ESTIMATED',
        notes:
          'Demonstration Mode: Inferred approximate auditorium geometry from submitted spec text. Real-world automated reconstruction requires authorised partner blueprints or calibrated surveys.',
        mode: 'demonstration',
      });
    }

    try {
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64 && mimeType) {
        parts.push({ inlineData: { mimeType, data: imageBase64 } });
      }
      parts.push({
        text: `Analyze this authorised cinema auditorium input for CineScope's Cinema Reconstruction Engine. Estimate plausible structural parameters (rows 5-12, seatsPerRow 8-14, screenWidthMeters 10-20, floorSlopeDeg 8-16). Always classify inferred visuals as ESTIMATED or TEMPLATE, never VERIFIED.\nNotes: ${cleanDesc || 'Authorised auditorium image'}`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              estimatedRows: { type: Type.INTEGER },
              estimatedSeatsPerRow: { type: Type.INTEGER },
              estimatedScreenWidthMeters: { type: Type.NUMBER },
              estimatedFloorSlopeDeg: { type: Type.NUMBER },
              aislePattern: { type: Type.STRING },
              confidence: { type: Type.STRING },
              notes: { type: Type.STRING },
            },
            required: [
              'estimatedRows',
              'estimatedSeatsPerRow',
              'estimatedScreenWidthMeters',
              'estimatedFloorSlopeDeg',
              'aislePattern',
              'confidence',
              'notes',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        estimatedRows: Math.max(5, Math.min(12, Number(parsed.estimatedRows) || 8)),
        estimatedSeatsPerRow: Math.max(8, Math.min(14, Number(parsed.estimatedSeatsPerRow) || 12)),
        estimatedScreenWidthMeters: Math.max(
          10,
          Math.min(20, Number(parsed.estimatedScreenWidthMeters) || 14),
        ),
        estimatedFloorSlopeDeg: Math.max(
          8,
          Math.min(16, Number(parsed.estimatedFloorSlopeDeg) || 11.5),
        ),
        aislePattern: String(parsed.aislePattern || 'Central aisle'),
        confidence: parsed.confidence === 'TEMPLATE' ? 'TEMPLATE' : 'ESTIMATED',
        notes: String(parsed.notes || 'Estimated auditorium geometry generated.'),
        mode: 'gemini',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Image analysis failed.';
      return res.status(502).json({ error: `Reconstruction AI error: ${message}` });
    }
  });

  // SSRF-safe allowlisted movie poster proxy for WebGL 3D auditorium screen textures
  app.get('/api/poster-proxy', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!isAllowedPosterProxyUrl(rawUrl)) {
      return res.status(400).json({ error: 'Poster URL is not on the allowed image CDN list.' });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      let currentUrl = rawUrl;
      let upstream: Response | null = null;

      for (let hops = 0; hops < 3; hops++) {
        upstream = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            Accept: 'image/webp,image/avif,image/jpeg,image/png,*/*;q=0.8',
            'User-Agent': 'CineScope-PosterRenderer/1.0',
          },
        });

        if (upstream.status >= 300 && upstream.status < 400) {
          const location = upstream.headers.get('location');
          if (!location) {
            return res.status(502).json({ error: 'Invalid poster redirect.' });
          }
          const nextUrl = new URL(location, currentUrl).toString();
          if (!isAllowedPosterProxyUrl(nextUrl)) {
            return res.status(403).json({ error: 'Redirect target is not allowed.' });
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }

      if (!upstream || !upstream.ok) {
        return res.status(502).json({ error: 'Failed to retrieve poster artwork.' });
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!contentType.startsWith('image/') || contentType.includes('svg')) {
        return res.status(415).json({ error: 'Unsupported poster content type.' });
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 5 * 1024 * 1024) {
        return res.status(413).json({ error: 'Poster image exceeds size limits.' });
      }

      res.setHeader('Content-Type', contentType.split(';')[0]);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(Buffer.from(arrayBuf));
    } catch {
      return res.status(502).json({ error: 'Poster artwork request timed out or failed.' });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Guarantee every /api/* route always responds with JSON (never falls through to SPA index.html)
  app.use('/api', (req, res) => {
    return res.status(404).json({
      error: 'API endpoint not found.',
      path: req.originalUrl,
    });
  });

  app.use(
    '/api',
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const message =
        err instanceof Error ? err.message : 'Unexpected server error while handling API request.';
      console.error('[CineScope API Error]', req.method, req.originalUrl, message);
      if (res.headersSent) return;
      return res.status(500).json({ error: message });
    },
  );

  // Serve downloadable Codex handoff export archive with attachment headers in dev & prod
  app.get('/downloads/CineScope_Codex_Handoff.zip', (_req, res) => {
    const publicZip = path.resolve(__dirname, 'public', 'downloads', 'CineScope_Codex_Handoff.zip');
    const rootZip = path.resolve(__dirname, 'CineScope_Codex_Handoff.zip');
    const targetPath = fs.existsSync(publicZip) ? publicZip : fs.existsSync(rootZip) ? rootZip : null;
    if (!targetPath) {
      return res.status(404).json({ error: 'CineScope_Codex_Handoff.zip is not currently available.' });
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="CineScope_Codex_Handoff.zip"');
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(targetPath);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CineScope server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
