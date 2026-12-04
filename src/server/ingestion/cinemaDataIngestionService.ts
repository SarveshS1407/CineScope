import { AUDITORIUM_SPECS, CINEMAS, CITIES, MOVIES, SHOWS } from '../../data/catalog';
import type {
  AuditoriumSpec,
  Cinema,
  CityCoverageEntry,
  CityName,
  DataState,
  IngestionSnapshot,
  Movie,
  ProviderRecordRef,
  ProviderStatusRecord,
  ScreeningDiscrepancy,
  SeatRevalidationResponse,
  Show,
} from '../../domain/types';
import {
  BMSProvider,
  type FetchLike,
  type ProviderWebhookEvent,
} from './bmsProvider';
import { DistrictProvider } from './districtProvider';

export interface IngestionCatalogState {
  movies: Movie[];
  cinemas: Cinema[];
  auditoriums: AuditoriumSpec[];
  shows: Show[];
  snapshot: IngestionSnapshot;
}

interface TmdbMovieSummary {
  id: number;
  title?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  original_language?: string;
  genre_ids?: number[];
}

interface TmdbMovieDetailResponse extends TmdbMovieSummary {
  tagline?: string;
  runtime?: number | null;
  genres?: Array<{ id: number; name: string }>;
  credits?: {
    cast?: Array<{ name?: string; character?: string }>;
    crew?: Array<{ name?: string; job?: string; department?: string }>;
  };
  videos?: {
    results?: Array<{ site?: string; type?: string; key?: string; official?: boolean }>;
  };
}

const TMDB_LANG_MAP: Record<string, string> = {
  ta: 'Tamil',
  en: 'English',
  hi: 'Hindi',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  mr: 'Marathi',
  bn: 'Bengali',
};

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Action',
  18: 'Drama',
  36: 'Historical',
  10402: 'Musical',
  878: 'Sci-Fi',
  53: 'Thriller',
  9648: 'Thriller',
};

export function normalizeDeduplicationKey(title: string, secondary?: string): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const cleanSecondary = (secondary ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${cleanTitle}::${cleanSecondary}`;
}

export function deduplicateMovies(primary: Movie[], secondary: Movie[]): {
  merged: Movie[];
  deduplicatedCount: number;
} {
  const seen = new Map<string, Movie>();
  let deduplicatedCount = 0;

  for (const movie of [...primary, ...secondary]) {
    const year = (movie.releaseDate || '').slice(0, 4);
    const key = normalizeDeduplicationKey(movie.title, year);
    const existing = seen.get(key);
    if (existing) {
      deduplicatedCount += 1;
      const mergedRecords: ProviderRecordRef[] = [
        ...(existing.providerRecords ?? []),
        ...(movie.providerRecords ?? []),
      ];
      seen.set(key, {
        ...existing,
        // Enrich missing metadata from supplementary providers without overriding primary inventory
        description:
          existing.description.includes('pending') && movie.description
            ? movie.description
            : existing.description,
        director: existing.director || movie.director,
        cast: existing.cast.length > 0 ? existing.cast : movie.cast,
        crew: existing.crew.length > 0 ? existing.crew : movie.crew,
        poster: existing.poster || movie.poster,
        backdrop: existing.backdrop || movie.backdrop,
        providerRecords: mergedRecords.length > 0 ? mergedRecords : existing.providerRecords,
      });
      continue;
    }
    seen.set(key, movie);
  }

  return { merged: Array.from(seen.values()), deduplicatedCount };
}

export function deduplicateCinemas(primary: Cinema[], secondary: Cinema[]): {
  merged: Cinema[];
  deduplicatedCount: number;
} {
  const seen = new Map<string, Cinema>();
  let deduplicatedCount = 0;

  for (const cinema of [...primary, ...secondary]) {
    // Strict match requires name + locality + city so distinct venues with similar names are NEVER merged
    const key = normalizeDeduplicationKey(`${cinema.name} ${cinema.locality}`, cinema.city);
    const existing = seen.get(key);
    if (existing) {
      deduplicatedCount += 1;
      seen.set(key, {
        ...existing,
        providerMappings: {
          ...existing.providerMappings,
          ...cinema.providerMappings,
        },
        providerRecords: [
          ...(existing.providerRecords ?? []),
          ...(cinema.providerRecords ?? []),
        ],
      });
      continue;
    }
    seen.set(key, cinema);
  }

  return { merged: Array.from(seen.values()), deduplicatedCount };
}

/**
 * Deduplicates screenings across BMS and District using strict identity:
 * movie + cinema + auditorium + date + startTime + language + format.
 * Preserves BOTH provider records and booking links, and explicitly records
 * price or availability discrepancies without fabricating merged values.
 */
export function deduplicateScreenings(
  bmsShows: Show[],
  districtShows: Show[],
  moviesById: Map<string, Movie>,
  cinemasById: Map<string, Cinema>,
  audisById: Map<string, AuditoriumSpec>,
): {
  merged: Show[];
  deduplicatedCount: number;
  discrepancyCount: number;
} {
  const map = new Map<string, Show>();
  let deduplicatedCount = 0;
  let discrepancyCount = 0;

  const makeKey = (s: Show): string => {
    const movieTitle = moviesById.get(s.movieId)?.title ?? s.movieId;
    const cinema = cinemasById.get(s.cinemaId);
    const cinemaIdentity = cinema ? `${cinema.name}::${cinema.city}` : s.cinemaId;
    const audi = audisById.get(s.auditoriumId);
    const audiIdentity = audi ? `screen-${audi.screenNumber}` : s.auditoriumId;
    return [
      normalizeDeduplicationKey(movieTitle, cinemaIdentity),
      audiIdentity,
      s.date,
      s.startTime,
      s.language.toLowerCase(),
      s.format.toLowerCase(),
    ].join('|');
  };

  for (const show of [...bmsShows, ...districtShows]) {
    const key = makeKey(show);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, show);
      continue;
    }

    deduplicatedCount += 1;
    const discrepancies: ScreeningDiscrepancy[] = [...(existing.discrepancies ?? [])];

    if (existing.basePrice !== show.basePrice) {
      discrepancies.push({
        field: 'price',
        bmsValue: existing.providerSources?.includes('bms') ? existing.basePrice : show.basePrice,
        districtValue: show.providerSources?.includes('district')
          ? show.basePrice
          : existing.basePrice,
        note: `Provider price difference: BMS ₹${
          existing.providerSources?.includes('bms') ? existing.basePrice : show.basePrice
        } vs District ₹${
          show.providerSources?.includes('district') ? show.basePrice : existing.basePrice
        }`,
      });
      discrepancyCount += 1;
    }

    if (existing.availabilityLabel !== show.availabilityLabel) {
      discrepancies.push({
        field: 'availability',
        bmsValue: existing.providerSources?.includes('bms')
          ? existing.availabilityLabel
          : show.availabilityLabel,
        districtValue: show.providerSources?.includes('district')
          ? show.availabilityLabel
          : existing.availabilityLabel,
        note: `Availability differs between BMS and District — revalidate before booking.`,
      });
      discrepancyCount += 1;
    }

    const combinedSources = Array.from(
      new Set([...(existing.providerSources ?? []), ...(show.providerSources ?? [])]),
    );

    map.set(key, {
      ...existing,
      providerSources: combinedSources,
      providerRecords: [...(existing.providerRecords ?? []), ...(show.providerRecords ?? [])],
      bookingLinks: {
        ...existing.bookingLinks,
        ...show.bookingLinks,
      },
      discrepancies: discrepancies.length > 0 ? discrepancies : undefined,
      // If either authoritative provider cancels the screening, mark cancelled rather than falsely sellable
      status:
        existing.status === 'CANCELLED' || show.status === 'CANCELLED'
          ? 'CANCELLED'
          : existing.status ?? 'ACTIVE',
      availabilityLabel:
        existing.status === 'CANCELLED' || show.status === 'CANCELLED'
          ? 'Cancelled'
          : existing.availabilityLabel,
    });
  }

  return {
    merged: Array.from(map.values()),
    deduplicatedCount,
    discrepancyCount,
  };
}

export interface IngestionEnvConfig {
  tmdbAccessToken?: string;
  tmdbApiKey?: string;
  bookMyShowBaseUrl?: string;
  bookMyShowApiKey?: string;
  bookMyShowClientId?: string;
  bookMyShowWebhookSecret?: string;
  districtBaseUrl?: string;
  districtApiKey?: string;
  districtOrgId?: string;
  districtWebhookSecret?: string;
  googlePlacesApiKey?: string;
}

const DEFAULT_REFRESH_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

export class CinemaDataIngestionService {
  private readonly env: IngestionEnvConfig;
  private readonly fetchImpl: FetchLike;
  private readonly refreshIntervalMs: number;
  private readonly bmsProvider: BMSProvider;
  private readonly districtProvider: DistrictProvider;
  private timer: ReturnType<typeof setInterval> | null = null;

  private movies: Movie[] = [];
  private cinemas: Cinema[] = [];
  private auditoriums: AuditoriumSpec[] = [];
  private shows: Show[] = [];

  private lastTmdbMovies: Movie[] = [];
  private lastTmdbSyncAt: string | null = null;
  private syncRunCount = 0;
  private lastSyncAt: string = new Date().toISOString();
  private lastCheckedAt: string = new Date().toISOString();
  private nextScheduledSyncAt: string = new Date(
    Date.now() + DEFAULT_REFRESH_INTERVAL_MS,
  ).toISOString();
  private deduplicatedRecords = 0;
  private discrepancyCount = 0;
  private fixtureModeActive = false;

  private providerStatuses: ProviderStatusRecord[] = [];
  private webhookEventsApplied = 0;

  constructor(options?: {
    env?: IngestionEnvConfig;
    fetchImpl?: FetchLike;
    refreshIntervalMs?: number;
  }) {
    this.env = options?.env ?? {
      tmdbAccessToken: process.env.TMDB_ACCESS_TOKEN,
      tmdbApiKey: process.env.TMDB_API_KEY,
      bookMyShowBaseUrl: process.env.BOOKMYSHOW_PARTNER_BASE_URL,
      bookMyShowApiKey: process.env.BOOKMYSHOW_PARTNER_API_KEY,
      bookMyShowClientId: process.env.BOOKMYSHOW_PARTNER_CLIENT_ID,
      bookMyShowWebhookSecret: process.env.BOOKMYSHOW_WEBHOOK_SECRET,
      districtBaseUrl: process.env.DISTRICT_PARTNER_BASE_URL,
      districtApiKey: process.env.DISTRICT_PARTNER_API_KEY,
      districtOrgId: process.env.DISTRICT_PARTNER_ORG_ID,
      districtWebhookSecret: process.env.DISTRICT_WEBHOOK_SECRET,
      googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY,
    };
    this.fetchImpl = options?.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.refreshIntervalMs = options?.refreshIntervalMs ?? DEFAULT_REFRESH_INTERVAL_MS;

    this.bmsProvider = new BMSProvider(
      {
        baseUrl: this.env.bookMyShowBaseUrl,
        apiKey: this.env.bookMyShowApiKey,
        clientId: this.env.bookMyShowClientId,
        webhookSecret: this.env.bookMyShowWebhookSecret,
      },
      this.fetchImpl,
    );

    this.districtProvider = new DistrictProvider(
      {
        baseUrl: this.env.districtBaseUrl,
        apiKey: this.env.districtApiKey,
        orgId: this.env.districtOrgId,
        webhookSecret: this.env.districtWebhookSecret,
      },
      this.fetchImpl,
    );

    this.providerStatuses = this.buildInitialProviderStatuses();
  }

  private buildInitialProviderStatuses(): ProviderStatusRecord[] {
    return [
      this.bmsProvider.buildBaseStatus(),
      this.districtProvider.buildBaseStatus(),
      {
        id: 'tmdb',
        name: 'TMDB (The Movie Database) API v3',
        role: 'Supplementary movie metadata, posters, cast, crew, runtimes & trailers (never replaces BMS/District screenings)',
        connectionState:
          this.env.tmdbAccessToken || this.env.tmdbApiKey ? 'CACHED' : 'AWAITING_CREDENTIALS',
        dataState: 'UNAVAILABLE',
        commercialAccessType:
          'Official REST API v3 (Attribution required; commercial license required for commercial deployment)',
        updateMechanism: 'SCHEDULED_POLLING',
        supportedCities: [],
        attributionNotice:
          'This product uses the TMDB API but is not endorsed or certified by TMDB.',
        lastSyncAt: null,
        lastAttemptedSyncAt: null,
        freshnessSeconds: null,
        recordsFetched: { movies: 0, cinemas: 0, auditoriums: 0, shows: 0, seatMaps: 0 },
        failedRequests: 0,
        missingFields: [],
        lastError: null,
        authFailure:
          this.env.tmdbAccessToken || this.env.tmdbApiKey
            ? null
            : 'TMDB_ACCESS_TOKEN or TMDB_API_KEY not configured.',
        rateLimitStatus: 'Awaiting API key',
        requiredEnvVars: ['TMDB_ACCESS_TOKEN (or TMDB_API_KEY)'],
        integrationChecklist: [
          'Register an application key at developer.themoviedb.org.',
          'Configure TMDB_ACCESS_TOKEN or TMDB_API_KEY in server environment secrets.',
          'Use TMDB strictly to enrich metadata — never as a source of screenings or ticket inventory.',
        ],
      },
      {
        id: 'venue_specs',
        name: 'CineScope Venue Geometry Registry',
        role: 'Classifies verified vs estimated auditorium geometry without fabricating movie listings',
        connectionState: 'CACHED',
        dataState: 'UNAVAILABLE',
        commercialAccessType:
          'Strictly verified or explicitly labelled estimated geometry — zero fabricated movies or showtimes',
        updateMechanism: 'MANUAL_AND_POLLING',
        supportedCities: [],
        lastSyncAt: new Date().toISOString(),
        lastAttemptedSyncAt: new Date().toISOString(),
        freshnessSeconds: 0,
        recordsFetched: {
          movies: 0,
          cinemas: 0,
          auditoriums: 0,
          shows: 0,
          seatMaps: 0,
        },
        failedRequests: 0,
        missingFields: [],
        lastError: null,
        authFailure: null,
        rateLimitStatus: 'Active',
        requiredEnvVars: [],
        integrationChecklist: [
          'Zero fabricated movies, cinemas, showtimes, or sample seat layouts are served.',
          'All theatrical listings originate exclusively from live District MCP responses.',
        ],
      },
    ];
  }

  private async fetchTmdbJson<T>(pathAndQuery: string): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const hasBearer = Boolean(this.env.tmdbAccessToken);
      const separator = pathAndQuery.includes('?') ? '&' : '?';
      const url = hasBearer
        ? `https://api.themoviedb.org/3${pathAndQuery}`
        : `https://api.themoviedb.org/3${pathAndQuery}${separator}api_key=${encodeURIComponent(
            this.env.tmdbApiKey ?? '',
          )}`;

      const headers: Record<string, string> = { Accept: 'application/json' };
      if (hasBearer) {
        headers.Authorization = `Bearer ${this.env.tmdbAccessToken}`;
      }

      const res = await this.fetchImpl(url, { headers, signal: controller.signal });
      if (!res.ok) {
        throw new Error(`TMDB HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timeout);
    }
  }

  private mapTmdbMovie(
    detail: TmdbMovieDetailResponse,
    status: 'NOW_SHOWING' | 'COMING_SOON',
    retrievedAt: string,
  ): { movie: Movie; missingFields: string[] } {
    const missingFields: string[] = [];
    const directorEntry = detail.credits?.crew?.find((c) => c.job === 'Director');
    if (!directorEntry?.name) missingFields.push(`tmdb:${detail.id}:director`);

    const cast = (detail.credits?.cast ?? [])
      .slice(0, 6)
      .filter((c) => Boolean(c.name))
      .map((c) => ({
        name: c.name as string,
        role: c.character || 'Featured Cast',
      }));
    if (cast.length === 0) missingFields.push(`tmdb:${detail.id}:cast`);

    const crew = (detail.credits?.crew ?? [])
      .filter(
        (c) =>
          Boolean(c.name) &&
          ['Director', 'Original Music Composer', 'Director of Photography', 'Screenplay', 'Writer'].includes(
            c.job || '',
          ),
      )
      .slice(0, 4)
      .map((c) => ({
        name: c.name as string,
        department: c.job || c.department || 'Crew',
      }));

    const ytTrailer = detail.videos?.results?.find(
      (v) => v.site === 'YouTube' && v.type === 'Trailer' && v.key,
    );

    const genres =
      detail.genres && detail.genres.length > 0
        ? detail.genres.slice(0, 3).map((g) => g.name)
        : (detail.genre_ids ?? [])
            .map((id) => TMDB_GENRE_MAP[id])
            .filter(Boolean)
            .slice(0, 3);

    const primaryLanguage = TMDB_LANG_MAP[detail.original_language ?? 'en'] ?? 'English';
    const posterUrl = detail.poster_path
      ? `https://image.tmdb.org/t/p/w500${detail.poster_path}`
      : '';
    const backdropUrl = detail.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${detail.backdrop_path}`
      : posterUrl;

    if (!detail.runtime) missingFields.push(`tmdb:${detail.id}:runtime`);

    const movie: Movie = {
      id: `tmdb-${detail.id}`,
      title: detail.title || 'Untitled Release',
      tagline: detail.tagline || 'Theatrical metadata via TMDB API v3.',
      description: detail.overview || 'Synopsis unavailable from upstream metadata provider.',
      poster: posterUrl,
      backdrop: backdropUrl,
      genres: genres.length > 0 ? genres : ['Drama'],
      durationMinutes: detail.runtime && detail.runtime > 0 ? detail.runtime : 128,
      certification: 'UA 13+',
      originalLanguage: primaryLanguage,
      languages: [primaryLanguage],
      formats: ['2D Standard'],
      releaseDate: detail.release_date || retrievedAt.slice(0, 10),
      rating: detail.vote_average ? Number(detail.vote_average.toFixed(1)) : 0,
      ratingSource: 'TMDB',
      votesCount:
        detail.vote_count && detail.vote_count >= 1000
          ? `${(detail.vote_count / 1000).toFixed(1)}K`
          : String(detail.vote_count ?? 0),
      director: directorEntry?.name,
      status,
      featured: status === 'NOW_SHOWING',
      trending: (detail.vote_count ?? 0) > 250,
      recommended: (detail.vote_average ?? 0) >= 7.0,
      trailerDuration: ytTrailer ? 'Official' : 'Unavailable',
      trailerCaption: ytTrailer
        ? 'Official YouTube Trailer via TMDB'
        : 'Authorised trailer stream unavailable',
      trailerUrl: ytTrailer?.key ? `https://www.youtube.com/watch?v=${ytTrailer.key}` : null,
      cast,
      crew,
      sourceProvider: 'tmdb',
      sourceId: `tmdb:${detail.id}`,
      providerRecords: [
        {
          provider: 'tmdb',
          externalId: String(detail.id),
          sourceUrl: `https://www.themoviedb.org/movie/${detail.id}`,
          lastSyncedAt: retrievedAt,
        },
      ],
      retrievedAt,
      dataState: 'LIVE',
    };

    return { movie, missingFields };
  }

  private async syncTmdbProvider(nowIso: string): Promise<{
    movies: Movie[];
    status: ProviderStatusRecord;
  }> {
    const baseStatus = this.buildInitialProviderStatuses().find((p) => p.id === 'tmdb')!;
    const hasCreds = Boolean(this.env.tmdbAccessToken || this.env.tmdbApiKey);

    if (!hasCreds) {
      return {
        movies: [],
        status: {
          ...baseStatus,
          connectionState: 'AWAITING_CREDENTIALS',
          dataState: 'UNAVAILABLE',
          lastSyncAt: null,
          lastAttemptedSyncAt: nowIso,
          freshnessSeconds: null,
          lastError: null,
        },
      };
    }

    let failedRequests = 0;
    const missingFields: string[] = [];

    try {
      const [nowPlaying, upcoming] = await Promise.all([
        this.fetchTmdbJson<{ results?: TmdbMovieSummary[] }>(
          '/movie/now_playing?region=IN&language=en-US&page=1',
        ),
        this.fetchTmdbJson<{ results?: TmdbMovieSummary[] }>(
          '/movie/upcoming?region=IN&language=en-US&page=1',
        ),
      ]);

      const nowList = (nowPlaying.results ?? []).slice(0, 6);
      const upcomingList = (upcoming.results ?? []).slice(0, 4);

      const detailedMovies: Movie[] = [];
      for (const item of [
        ...nowList.map((m) => ({ item: m, status: 'NOW_SHOWING' as const })),
        ...upcomingList.map((m) => ({ item: m, status: 'COMING_SOON' as const })),
      ]) {
        try {
          const detail = await this.fetchTmdbJson<TmdbMovieDetailResponse>(
            `/movie/${item.item.id}?append_to_response=credits,videos`,
          );
          const mapped = this.mapTmdbMovie(detail, item.status, nowIso);
          detailedMovies.push(mapped.movie);
          missingFields.push(...mapped.missingFields);
        } catch {
          failedRequests += 1;
          const fallbackMapped = this.mapTmdbMovie(item.item, item.status, nowIso);
          detailedMovies.push(fallbackMapped.movie);
        }
      }

      this.lastTmdbMovies = detailedMovies;
      this.lastTmdbSyncAt = nowIso;

      return {
        movies: detailedMovies,
        status: {
          ...baseStatus,
          connectionState: 'LIVE',
          dataState: 'LIVE',
          lastSyncAt: nowIso,
          lastAttemptedSyncAt: nowIso,
          freshnessSeconds: 0,
          recordsFetched: {
            movies: detailedMovies.length,
            cinemas: 0,
            auditoriums: 0,
            shows: 0,
            seatMaps: 0,
          },
          failedRequests,
          missingFields: missingFields.slice(0, 8),
          lastError: null,
          authFailure: null,
          rateLimitStatus: 'Healthy (TMDB API v3)',
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TMDB request failed';
      const hasCache = this.lastTmdbMovies.length > 0 && this.lastTmdbSyncAt !== null;
      const cachedMovies = this.lastTmdbMovies.map((m) => ({
        ...m,
        dataState: 'CACHED' as DataState,
      }));
      return {
        movies: cachedMovies,
        status: {
          ...baseStatus,
          connectionState: hasCache ? 'CACHED' : 'DEGRADED',
          dataState: hasCache ? 'CACHED' : 'UNAVAILABLE',
          lastSyncAt: this.lastTmdbSyncAt,
          lastAttemptedSyncAt: nowIso,
          freshnessSeconds: this.lastTmdbSyncAt
            ? Math.max(0, Math.round((Date.now() - Date.parse(this.lastTmdbSyncAt)) / 1000))
            : null,
          recordsFetched: {
            movies: cachedMovies.length,
            cinemas: 0,
            auditoriums: 0,
            shows: 0,
            seatMaps: 0,
          },
          failedRequests: failedRequests + 1,
          missingFields: ['tmdb_live_fetch_failed'],
          lastError: message,
        },
      };
    }
  }

  public async triggerManualSync(): Promise<IngestionSnapshot> {
    const nowIso = new Date().toISOString();
    this.syncRunCount += 1;
    this.lastCheckedAt = nowIso;

    const [bmsResult, districtResult, tmdbResult] = await Promise.all([
      this.bmsProvider.syncCatalog(CITIES, nowIso),
      this.districtProvider.syncCatalog(CITIES, nowIso),
      this.syncTmdbProvider(nowIso),
    ]);

    const hasAuthorisedInventory =
      bmsResult.shows.length > 0 ||
      districtResult.shows.length > 0 ||
      bmsResult.cinemas.length > 0 ||
      districtResult.cinemas.length > 0;

    if (hasAuthorisedInventory) {
      // Live/Cached Authorised BMS + District path (NEVER mixes fabricated fixtures into live ticketing!)
      this.fixtureModeActive = false;
      const movieMergePrimary = deduplicateMovies(bmsResult.movies, districtResult.movies);
      const movieEnriched = deduplicateMovies(movieMergePrimary.merged, tmdbResult.movies);
      const cinemaMerge = deduplicateCinemas(bmsResult.cinemas, districtResult.cinemas);
      const allAudis = [...bmsResult.auditoriums, ...districtResult.auditoriums];

      const moviesById = new Map(movieEnriched.merged.map((m) => [m.id, m]));
      const cinemasById = new Map(cinemaMerge.merged.map((c) => [c.id, c]));
      const audisById = new Map(allAudis.map((a) => [a.id, a]));

      const showMerge = deduplicateScreenings(
        bmsResult.shows,
        districtResult.shows,
        moviesById,
        cinemasById,
        audisById,
      );

      this.movies = movieEnriched.merged;
      this.cinemas = cinemaMerge.merged;
      this.auditoriums = allAudis;
      this.shows = showMerge.merged;
      this.deduplicatedRecords =
        movieMergePrimary.deduplicatedCount +
        movieEnriched.deduplicatedCount +
        cinemaMerge.deduplicatedCount +
        showMerge.deduplicatedCount;
      this.discrepancyCount = showMerge.discrepancyCount;
    } else {
      // Neither BMS nor District commercial REST partner credentials are active.
      // NEVER serve fabricated movies, cinemas, showtimes, or standalone TMDB entries.
      // Live theatrical discovery is served exclusively by DistrictMcpService.
      this.fixtureModeActive = false;
      this.movies = [];
      this.cinemas = [];
      this.auditoriums = [];
      this.shows = [];
      this.deduplicatedRecords = 0;
      this.discrepancyCount = 0;
    }

    const venueStatus: ProviderStatusRecord = {
      ...this.buildInitialProviderStatuses().find((p) => p.id === 'venue_specs')!,
      connectionState: 'CACHED',
      dataState: 'UNAVAILABLE',
      lastSyncAt: nowIso,
      lastAttemptedSyncAt: nowIso,
      freshnessSeconds: 0,
      recordsFetched: { movies: 0, cinemas: 0, auditoriums: 0, shows: 0, seatMaps: 0 },
    };

    this.providerStatuses = [bmsResult.status, districtResult.status, tmdbResult.status, venueStatus];
    this.lastSyncAt = nowIso;
    this.nextScheduledSyncAt = new Date(Date.now() + this.refreshIntervalMs).toISOString();

    return this.getSnapshot();
  }

  /**
   * Handles authorised provider webhook / incremental sync events immediately,
   * reflecting added, cancelled, rescheduled, or repriced screenings.
   */
  public applyProviderWebhook(
    provider: 'bms' | 'district',
    event: ProviderWebhookEvent,
  ): { applied: boolean; updatedShow?: Show; message: string } {
    const nowIso = new Date().toISOString();
    this.lastCheckedAt = nowIso;

    const targetShow = this.shows.find(
      (s) =>
        s.id === event.showId ||
        s.sourceId === `${provider}:${event.externalShowId}` ||
        s.providerRecords?.some(
          (r) => r.provider === provider && r.externalId === event.externalShowId,
        ),
    );

    if (!targetShow) {
      return {
        applied: false,
        message: `No matching screening found for ${provider}:${event.externalShowId}`,
      };
    }

    this.webhookEventsApplied += 1;

    if (event.eventType === 'SHOWTIME_CANCELLED') {
      targetShow.status = 'CANCELLED';
      targetShow.availabilityLabel = 'Cancelled';
      targetShow.lastCheckedAt = nowIso;
      return {
        applied: true,
        updatedShow: targetShow,
        message: `Screening ${targetShow.id} marked CANCELLED via ${provider.toUpperCase()} event.`,
      };
    }

    if (event.eventType === 'SHOWTIME_RESCHEDULED' && event.newStartTime) {
      targetShow.startTime = event.newStartTime;
      targetShow.status = 'RESCHEDULED';
      targetShow.lastCheckedAt = nowIso;
      return {
        applied: true,
        updatedShow: targetShow,
        message: `Screening ${targetShow.id} rescheduled to ${event.newStartTime}.`,
      };
    }

    if (event.eventType === 'PRICE_UPDATED' && typeof event.newBasePrice === 'number') {
      targetShow.basePrice = event.newBasePrice;
      targetShow.lastCheckedAt = nowIso;
      return {
        applied: true,
        updatedShow: targetShow,
        message: `Screening ${targetShow.id} base price updated to ₹${event.newBasePrice}.`,
      };
    }

    if (event.eventType === 'SEAT_STATUS_CHANGED') {
      const occupiedSet = new Set(targetShow.initialOccupiedSeats);
      for (const sId of event.occupiedSeatIds ?? []) occupiedSet.add(sId);
      for (const sId of event.releasedSeatIds ?? []) occupiedSet.delete(sId);
      targetShow.initialOccupiedSeats = Array.from(occupiedSet);
      targetShow.lastCheckedAt = nowIso;
      return {
        applied: true,
        updatedShow: targetShow,
        message: `Seat availability synced for ${targetShow.id}.`,
      };
    }

    targetShow.lastCheckedAt = nowIso;
    return { applied: true, updatedShow: targetShow, message: 'Event recorded.' };
  }

  /**
   * Revalidates seat availability & pricing immediately before booking handoff.
   * Uses live BMS/District partner endpoints when configured, or verifies
   * against authoritative server fixture state with explicit source labelling.
   */
  public async revalidateShowSeats(params: {
    showId: string;
    seatIds: string[];
    currentlyOccupied: Set<string>;
    conflictingHolds: Set<string>;
  }): Promise<SeatRevalidationResponse> {
    const nowIso = new Date().toISOString();
    const show = this.shows.find((s) => s.id === params.showId);

    if (!show) {
      return {
        showId: params.showId,
        available: false,
        showStatus: 'CANCELLED',
        unavailableSeatIds: params.seatIds,
        updatedBasePrice: 0,
        priceChanged: false,
        revalidationSource: 'test_fixture',
        dataState: 'UNAVAILABLE',
        verifiedAt: nowIso,
        message: 'Screening no longer exists in catalog.',
      };
    }

    if (show.status === 'CANCELLED') {
      return {
        showId: show.id,
        available: false,
        showStatus: 'CANCELLED',
        unavailableSeatIds: params.seatIds,
        updatedBasePrice: show.basePrice,
        priceChanged: false,
        revalidationSource: show.sourceProvider === 'bookmyshow_partner'
          ? 'bms_partner'
          : show.sourceProvider === 'district_partner'
            ? 'district_partner'
            : 'test_fixture',
        dataState: show.dataState ?? 'SAMPLE',
        verifiedAt: nowIso,
        message: 'This screening has been cancelled by the venue and is no longer available.',
      };
    }

    // Check live BMS provider if this screening belongs to BMS and credentials are active
    const bmsRecord = show.providerRecords?.find((r) => r.provider === 'bms');
    if (bmsRecord && this.bmsProvider.isConfigured()) {
      const liveCheck = await this.bmsProvider.revalidateSeatsBeforeBooking(
        bmsRecord.externalId,
        params.seatIds,
      );
      if (liveCheck.checked) {
        const priceChanged =
          typeof liveCheck.updatedBasePrice === 'number' &&
          liveCheck.updatedBasePrice !== show.basePrice;
        if (priceChanged && typeof liveCheck.updatedBasePrice === 'number') {
          show.basePrice = liveCheck.updatedBasePrice;
        }
        if (liveCheck.showStatus === 'CANCELLED') {
          show.status = 'CANCELLED';
          show.availabilityLabel = 'Cancelled';
        }
        show.lastCheckedAt = nowIso;
        return {
          showId: show.id,
          available: liveCheck.available,
          showStatus: liveCheck.showStatus,
          unavailableSeatIds: liveCheck.unavailableSeatIds,
          updatedBasePrice: show.basePrice,
          priceChanged,
          revalidationSource: 'bms_partner',
          dataState: 'LIVE',
          verifiedAt: nowIso,
          message: liveCheck.available
            ? 'Seat availability and pricing verified live with BookMyShow Partner API.'
            : 'One or more selected seats became unavailable on BookMyShow.',
        };
      }
    }

    // Check live District provider if configured
    const districtRecord = show.providerRecords?.find((r) => r.provider === 'district');
    if (districtRecord && this.districtProvider.isConfigured()) {
      const liveCheck = await this.districtProvider.revalidateSeatsBeforeBooking(
        districtRecord.externalId,
        params.seatIds,
      );
      if (liveCheck.checked) {
        const priceChanged =
          typeof liveCheck.updatedBasePrice === 'number' &&
          liveCheck.updatedBasePrice !== show.basePrice;
        if (priceChanged && typeof liveCheck.updatedBasePrice === 'number') {
          show.basePrice = liveCheck.updatedBasePrice;
        }
        if (liveCheck.showStatus === 'CANCELLED') {
          show.status = 'CANCELLED';
          show.availabilityLabel = 'Cancelled';
        }
        show.lastCheckedAt = nowIso;
        return {
          showId: show.id,
          available: liveCheck.available,
          showStatus: liveCheck.showStatus,
          unavailableSeatIds: liveCheck.unavailableSeatIds,
          updatedBasePrice: show.basePrice,
          priceChanged,
          revalidationSource: 'district_partner',
          dataState: 'LIVE',
          verifiedAt: nowIso,
          message: liveCheck.available
            ? 'Seat availability and pricing verified live with District Partner API.'
            : 'One or more selected seats became unavailable on District.',
        };
      }
    }

    // Test Fixture / Local authoritative seat lock revalidation (clearly labelled SAMPLE)
    const unavailableSeatIds = params.seatIds.filter(
      (id) => params.currentlyOccupied.has(id) || params.conflictingHolds.has(id),
    );
    show.lastCheckedAt = nowIso;

    return {
      showId: show.id,
      available: unavailableSeatIds.length === 0,
      showStatus: show.status ?? 'ACTIVE',
      unavailableSeatIds,
      updatedBasePrice: show.basePrice,
      priceChanged: false,
      revalidationSource: 'test_fixture',
      dataState: show.dataState ?? 'SAMPLE',
      verifiedAt: nowIso,
      message:
        unavailableSeatIds.length === 0
          ? 'Revalidated against Test Fixture server inventory (Awaiting live BMS/District partner authorisation).'
          : `Seats no longer available: ${unavailableSeatIds.join(', ')}`,
    };
  }

  public inspectRecord(entityType: 'movie' | 'cinema' | 'show', entityId: string) {
    if (entityType === 'movie') {
      const record = this.movies.find((m) => m.id === entityId);
      if (!record) return null;
      return {
        entityType,
        id: record.id,
        label: record.title,
        sourceProvider: record.sourceProvider ?? 'sample_catalog',
        sourceId: record.sourceId ?? `fixture:${record.id}`,
        dataState: record.dataState ?? 'SAMPLE',
        retrievedAt: record.retrievedAt ?? this.lastSyncAt,
        providerRecords: record.providerRecords ?? [],
        rawSummary: {
          originalLanguage: record.originalLanguage ?? record.languages[0],
          languages: record.languages,
          formats: record.formats,
          status: record.status,
          releaseDate: record.releaseDate,
        },
      };
    }

    if (entityType === 'cinema') {
      const record = this.cinemas.find((c) => c.id === entityId);
      if (!record) return null;
      const screens = this.auditoriums
        .filter((a) => a.cinemaId === record.id)
        .map((a) => ({
          id: a.id,
          screenNumber: a.screenNumber,
          name: a.name,
          format: a.format,
          audioTechnology: a.audioSpec.audioTechnology,
          speakerCountVerified: a.audioSpec.speakerCountVerified,
          geometryClassification: a.geometryClassification ?? a.reconstructionConfidence,
          providerMappings: a.providerMappings ?? {},
        }));
      return {
        entityType,
        id: record.id,
        label: `${record.name} (${record.city})`,
        sourceProvider: record.sourceProvider ?? 'sample_catalog',
        sourceId: record.sourceId ?? `fixture:${record.id}`,
        dataState: record.dataState ?? 'SAMPLE',
        retrievedAt: record.retrievedAt ?? this.lastSyncAt,
        providerMappings: record.providerMappings ?? {},
        providerRecords: record.providerRecords ?? [],
        screens,
      };
    }

    const show = this.shows.find((s) => s.id === entityId);
    if (!show) return null;
    const movie = this.movies.find((m) => m.id === show.movieId);
    const cinema = this.cinemas.find((c) => c.id === show.cinemaId);
    const auditorium = this.auditoriums.find((a) => a.id === show.auditoriumId);
    return {
      entityType,
      id: show.id,
      label: `${movie?.title ?? show.movieId} @ ${cinema?.name ?? show.cinemaId} (${show.date} ${show.startTime})`,
      sourceProvider: show.sourceProvider ?? 'sample_catalog',
      providerSources: show.providerSources ?? ['test_fixture'],
      sourceId: show.sourceId ?? `fixture:${show.id}`,
      dataState: show.dataState ?? 'SAMPLE',
      status: show.status ?? 'ACTIVE',
      lastCheckedAt: show.lastCheckedAt ?? this.lastCheckedAt,
      providerRecords: show.providerRecords ?? [],
      discrepancies: show.discrepancies ?? [],
      bookingLinks: show.bookingLinks ?? {},
      auditoriumMapping: auditorium
        ? {
            id: auditorium.id,
            screenNumber: auditorium.screenNumber,
            format: auditorium.format,
            audio: auditorium.audioSpec.audioTechnology,
            providerMappings: auditorium.providerMappings ?? {},
          }
        : null,
    };
  }

  public startScheduledSync(): void {
    if (this.timer) return;
    void this.triggerManualSync();
    this.timer = setInterval(() => {
      void this.triggerManualSync();
    }, this.refreshIntervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  public stopScheduledSync(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private buildCityCoverage(): CityCoverageEntry[] {
    const bmsStatus = this.providerStatuses.find((p) => p.id === 'bookmyshow_partner');
    const districtStatus = this.providerStatuses.find((p) => p.id === 'district_partner');

    return CITIES.map((city) => {
      const cityCinemas = this.cinemas.filter((c) => c.city === city);
      const cinemaIds = new Set(cityCinemas.map((c) => c.id));
      const activeCityShows = this.shows.filter(
        (s) => cinemaIds.has(s.cinemaId) && s.status !== 'CANCELLED',
      );
      const activeMovieIds = new Set(activeCityShows.map((s) => s.movieId));
      const tamilShowsCount = activeCityShows.filter((s) => s.language === 'Tamil').length;

      const bmsSupportsCity = bmsStatus?.supportedCities.includes(city);
      const districtSupportsCity = districtStatus?.supportedCities.includes(city);

      const bmsState: DataState = bmsSupportsCity
        ? bmsStatus?.dataState ?? 'UNAVAILABLE'
        : 'UNAVAILABLE';
      const districtState: DataState = districtSupportsCity
        ? districtStatus?.dataState ?? 'UNAVAILABLE'
        : 'UNAVAILABLE';

      let effectiveDataState: DataState = 'UNAVAILABLE';
      if (bmsState === 'LIVE' || districtState === 'LIVE') {
        effectiveDataState = 'LIVE';
      } else if (bmsState === 'CACHED' || districtState === 'CACHED') {
        effectiveDataState = 'CACHED';
      } else if (activeCityShows.length > 0) {
        effectiveDataState = 'SAMPLE';
      }

      return {
        city,
        bmsState,
        districtState,
        effectiveDataState,
        moviesCount: activeMovieIds.size,
        cinemasCount: cityCinemas.length,
        showsCount: activeCityShows.length,
        tamilShowsCount,
      };
    });
  }

  public getSnapshot(): IngestionSnapshot {
    const liveMovies = this.movies.filter((m) => m.dataState === 'LIVE').length;
    const bmsStatus = this.providerStatuses.find((p) => p.id === 'bookmyshow_partner');
    const districtStatus = this.providerStatuses.find((p) => p.id === 'district_partner');

    const anyTicketingLive =
      bmsStatus?.connectionState === 'LIVE' || districtStatus?.connectionState === 'LIVE';
    const anyTicketingCached =
      bmsStatus?.connectionState === 'CACHED' || districtStatus?.connectionState === 'CACHED';

    // Never label overall catalog as LIVE unless an actual BMS or District ticketing feed is LIVE
    const overallDataState: DataState = anyTicketingLive
      ? 'LIVE'
      : anyTicketingCached
        ? 'CACHED'
        : 'UNAVAILABLE';

    const activeShows = this.shows.filter((s) => s.status !== 'CANCELLED');
    const cancelledShows = this.shows.filter((s) => s.status === 'CANCELLED').length;
    const citiesWithVenues = new Set(this.cinemas.map((c) => c.city)).size;

    const providersWithFreshness = this.providerStatuses.map((p) => ({
      ...p,
      freshnessSeconds: p.lastSyncAt
        ? Math.max(0, Math.round((Date.now() - Date.parse(p.lastSyncAt)) / 1000))
        : null,
    }));

    return {
      overallDataState,
      fixtureModeActive: this.fixtureModeActive,
      lastSyncAt: this.lastSyncAt,
      lastCheckedAt: this.lastCheckedAt,
      nextScheduledSyncAt: this.nextScheduledSyncAt,
      refreshIntervalMs: this.refreshIntervalMs,
      syncRunCount: this.syncRunCount,
      totals: {
        citiesSupported: CITIES.length,
        citiesWithVenues,
        movies: this.movies.length,
        liveMovies,
        cinemas: this.cinemas.length,
        auditoriums: this.auditoriums.length,
        shows: activeShows.length,
        cancelledShows,
        deduplicatedRecords: this.deduplicatedRecords,
        discrepancyCount: this.discrepancyCount,
      },
      cityCoverage: this.buildCityCoverage(),
      providers: providersWithFreshness,
      tmdbAttributionActive: liveMovies > 0,
    };
  }

  public getCatalogState(): IngestionCatalogState {
    return {
      movies: this.movies,
      cinemas: this.cinemas,
      auditoriums: this.auditoriums,
      // Only expose non-cancelled shows as bookable active screenings
      shows: this.shows.filter((s) => s.status !== 'CANCELLED'),
      snapshot: this.getSnapshot(),
    };
  }

  public getAllShowsIncludingCancelled(): Show[] {
    return this.shows;
  }
}
