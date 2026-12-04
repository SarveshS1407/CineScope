import { DistrictMcpClient } from './districtMcpClient';
import {
  getCurrentIstDate,
  normalizeDiscoveryMovies,
  normalizeLocationSearchResponse,
  normalizeMovieDetailsResponse,
  normalizeMovieShowtimesResponse,
  normalizeSearchResponse,
  normalizeSeatMapResponse,
  type DistrictSearchCinemaHit,
} from './districtMcpNormalizer';
import type {
  DistrictDiscoveryResult,
  DistrictLocationCandidate,
  DistrictMcpStatusSnapshot,
  DistrictMovie,
  DistrictSeatMapResult,
  DistrictShowtimesResult,
} from './types';

interface CacheEntry<T> {
  data: T;
  storedAtMs: number;
}

const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes short-lived cache for transient outage resilience

/**
 * Fallback reference coordinates ONLY used if District's own `consumer.location_search`
 * fails to return a place for a city name. Whenever `consumer.location_search` succeeds,
 * District's returned place coordinates are used directly.
 */
const CITY_FALLBACK_COORDS: Record<string, { lat: number; lng: number }> = {
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  'Delhi NCR': { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Kolkata: { lat: 22.5726, lng: 88.3639 },
  Kochi: { lat: 9.9312, lng: 76.2673 },
  Coimbatore: { lat: 11.0168, lng: 76.9558 },
  Ahmedabad: { lat: 23.0225, lng: 72.5714 },
  Jaipur: { lat: 26.9124, lng: 75.7873 },
  Lucknow: { lat: 26.8467, lng: 80.9462 },
  Chandigarh: { lat: 30.7333, lng: 76.7794 },
  Indore: { lat: 22.7196, lng: 75.8577 },
  Visakhapatnam: { lat: 17.6868, lng: 83.2185 },
};

export interface SensitiveOperationResult {
  allowed: boolean;
  requiresCommercialApproval: boolean;
  requiresExplicitConfirmation: boolean;
  requiresUserLogin: boolean;
  status: DistrictMcpStatusSnapshot['status'];
  message: string;
  data?: unknown;
}

/**
 * CineScope-facing backend service layer for District MCP.
 * Implements separate service methods mapped to actual discovered District MCP operations.
 * Never fabricates movies, cinemas, distances, showtimes, seat counts, or prices.
 */
export class DistrictMcpService {
  private readonly client: DistrictMcpClient;
  private readonly discoveryCache = new Map<string, CacheEntry<DistrictDiscoveryResult>>();
  private readonly showtimesCache = new Map<string, CacheEntry<DistrictShowtimesResult>>();
  private readonly resolvedCityCoords = new Map<string, { lat: number; lng: number; label: string }>();

  constructor(client?: DistrictMcpClient) {
    this.client = client ?? new DistrictMcpClient();
  }

  public getStatus(): DistrictMcpStatusSnapshot {
    return this.client.getStatusSnapshot();
  }

  public async connectAndDiscover(): Promise<DistrictMcpStatusSnapshot> {
    return this.client.ensureConnected();
  }

  /**
   * Resolves a city, locality, mall, or landmark via District's `consumer.location_search`.
   */
  public async resolveLocation(searchedText: string): Promise<{
    places: DistrictLocationCandidate[];
    retrievedAt: string;
    freshness: 'LIVE' | 'UNAVAILABLE';
    error?: string;
  }> {
    const retrievedAt = new Date().toISOString();
    const q = searchedText.trim();
    if (q.length < 2) {
      return { places: [], retrievedAt, freshness: 'UNAVAILABLE', error: 'Query too short.' };
    }
    try {
      const res = await this.client.executeOperation('consumer.location_search', {
        searched_text: q,
      });
      if (res.isError) {
        return { places: [], retrievedAt, freshness: 'UNAVAILABLE', error: res.rawText.slice(0, 220) };
      }
      const places = normalizeLocationSearchResponse(res.parsed);
      return { places, retrievedAt, freshness: 'LIVE' };
    } catch (err) {
      return {
        places: [],
        retrievedAt,
        freshness: 'UNAVAILABLE',
        error: err instanceof Error ? err.message : 'District location search failed.',
      };
    }
  }

  /**
   * Resolves effective lat/lng coordinates for a city/locality or verified device coordinates.
   */
  private async resolveEffectiveCoordinates(params: {
    city: string;
    locality?: string | null;
    lat?: number | null;
    lng?: number | null;
    isPreciseLocation?: boolean;
  }): Promise<{
    coords: { lat: number; lng: number } | null;
    label: string;
    mode: DistrictDiscoveryResult['locationMode'];
    nearbyVerified: boolean;
  }> {
    if (
      params.isPreciseLocation &&
      typeof params.lat === 'number' &&
      typeof params.lng === 'number' &&
      Number.isFinite(params.lat) &&
      Number.isFinite(params.lng) &&
      Math.abs(params.lat) <= 90 &&
      Math.abs(params.lng) <= 180 &&
      !(params.lat === 0 && params.lng === 0)
    ) {
      return {
        coords: { lat: params.lat, lng: params.lng },
        label: params.locality
          ? `${params.locality} (Your Location)`
          : `${params.city} (Your Device Location)`,
        mode: 'PRECISE_DEVICE',
        nearbyVerified: true,
      };
    }

    // Manual locality explicitly selected with coordinates from District location_search
    if (
      params.locality &&
      typeof params.lat === 'number' &&
      typeof params.lng === 'number' &&
      Number.isFinite(params.lat) &&
      Number.isFinite(params.lng)
    ) {
      return {
        coords: { lat: params.lat, lng: params.lng },
        label: `${params.locality}, ${params.city}`,
        mode: 'MANUAL_LOCALITY',
        nearbyVerified: true,
      };
    }

    // Look up locality or city using District's own location_search
    const query = params.locality ? `${params.locality}, ${params.city}` : params.city;
    const cacheKey = query.toLowerCase();
    const cached = this.resolvedCityCoords.get(cacheKey);
    if (cached) {
      return {
        coords: { lat: cached.lat, lng: cached.lng },
        label: cached.label,
        mode: params.locality ? 'MANUAL_LOCALITY' : 'SELECTED_CITY',
        nearbyVerified: Boolean(params.locality),
      };
    }

    const locRes = await this.resolveLocation(query);
    const preferred =
      locRes.places.find((p) => p.type === 'city' || p.type === 'locality' || p.type === 'subzone') ??
      locRes.places[0];
    if (preferred) {
      const label = params.locality ? `${preferred.name}, ${params.city}` : preferred.name;
      this.resolvedCityCoords.set(cacheKey, {
        lat: preferred.lat,
        lng: preferred.lng,
        label,
      });
      return {
        coords: { lat: preferred.lat, lng: preferred.lng },
        label,
        mode: params.locality ? 'MANUAL_LOCALITY' : 'SELECTED_CITY',
        nearbyVerified: Boolean(params.locality),
      };
    }

    const fallback = CITY_FALLBACK_COORDS[params.city] ?? null;
    return {
      coords: fallback,
      label: params.locality ? `${params.locality}, ${params.city}` : params.city,
      mode: params.locality ? 'MANUAL_LOCALITY' : 'SELECTED_CITY',
      nearbyVerified: false,
    };
  }

  /**
   * 1. Discover movies currently showing in a city or near the user's location.
   */
  public async discoverMoviesInCity(params: {
    city: string;
    locality?: string | null;
    lat?: number | null;
    lng?: number | null;
    isPreciseLocation?: boolean;
  }): Promise<DistrictDiscoveryResult> {
    const retrievedAt = new Date().toISOString();
    const queryDateIst = getCurrentIstDate();
    const resolved = await this.resolveEffectiveCoordinates(params);
    const cacheKey = `${params.city}|${params.locality ?? ''}|${resolved.coords?.lat.toFixed(2) ?? 'none'}|${resolved.coords?.lng.toFixed(2) ?? 'none'}`;

    if (!resolved.coords) {
      return {
        locationLabel: resolved.label,
        city: params.city,
        locality: params.locality ?? null,
        coordinatesUsed: null,
        locationMode: resolved.mode,
        nearbyVerified: false,
        queryDateIst,
        movies: [],
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness: 'UNAVAILABLE',
        status: this.client.getStatusSnapshot().status,
        error: `Could not resolve coordinates for "${resolved.label}". Please pick a city or search a locality manually.`,
      };
    }

    try {
      const res = await this.client.executeOperation('consumer.discovery', {
        layout_type: 'movies_home_v2',
        lat: resolved.coords.lat,
        lng: resolved.coords.lng,
        request_type: 'initial',
      });

      if (res.isError) {
        throw new Error(res.rawText.slice(0, 220) || 'District discovery returned an error.');
      }

      const movies = normalizeDiscoveryMovies(res.parsed, retrievedAt, 'LIVE');
      const result: DistrictDiscoveryResult = {
        locationLabel: resolved.label,
        city: params.city,
        locality: params.locality ?? null,
        coordinatesUsed: resolved.coords,
        locationMode: resolved.mode,
        nearbyVerified: resolved.nearbyVerified,
        queryDateIst,
        movies,
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness: 'LIVE',
        status: this.client.getStatusSnapshot().status,
      };
      this.discoveryCache.set(cacheKey, { data: result, storedAtMs: Date.now() });
      return result;
    } catch (err) {
      const cached = this.discoveryCache.get(cacheKey);
      if (cached && Date.now() - cached.storedAtMs < CACHE_TTL_MS * 4) {
        return {
          ...cached.data,
          freshness: 'CACHED',
          movies: cached.data.movies.map((m) => ({ ...m, freshness: 'CACHED' })),
          status: this.client.getStatusSnapshot().status,
          error: `Live District refresh failed (${err instanceof Error ? err.message : 'unavailable'}). Showing cached response from ${cached.data.retrievedAt}.`,
        };
      }
      return {
        locationLabel: resolved.label,
        city: params.city,
        locality: params.locality ?? null,
        coordinatesUsed: resolved.coords,
        locationMode: resolved.mode,
        nearbyVerified: resolved.nearbyVerified,
        queryDateIst,
        movies: [],
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness: 'UNAVAILABLE',
        status: this.client.getStatusSnapshot().status,
        error: err instanceof Error ? err.message : 'District MCP movie discovery is currently unavailable.',
      };
    }
  }

  /**
   * 2. Search movies by keyword via `consumer.search`.
   */
  public async searchMovies(params: {
    keyword: string;
    city: string;
    lat?: number | null;
    lng?: number | null;
    isPreciseLocation?: boolean;
  }): Promise<{
    movies: DistrictMovie[];
    cinemas: DistrictSearchCinemaHit[];
    retrievedAt: string;
    freshness: 'LIVE' | 'UNAVAILABLE';
    error?: string;
  }> {
    const retrievedAt = new Date().toISOString();
    const keyword = params.keyword.trim();
    if (keyword.length < 2) {
      return {
        movies: [],
        cinemas: [],
        retrievedAt,
        freshness: 'UNAVAILABLE',
        error: 'Enter at least 2 characters.',
      };
    }
    const resolved = await this.resolveEffectiveCoordinates({
      city: params.city,
      lat: params.lat,
      lng: params.lng,
      isPreciseLocation: params.isPreciseLocation,
    });
    if (!resolved.coords) {
      return {
        movies: [],
        cinemas: [],
        retrievedAt,
        freshness: 'UNAVAILABLE',
        error: 'Location coordinates are required by District search.',
      };
    }

    try {
      const res = await this.client.executeOperation('consumer.search', {
        keyword,
        tab_id: 'movies',
        lat: resolved.coords.lat,
        lng: resolved.coords.lng,
      });
      if (res.isError) {
        throw new Error(res.rawText.slice(0, 220));
      }
      const { movies: directMovies, cinemas } = normalizeSearchResponse(
        res.parsed,
        retrievedAt,
        'LIVE',
      );
      let movies = directMovies;

      // District's live `consumer.search` index occasionally returns 0 movie hits for titles
      // that ARE actively showing in `consumer.discovery` for the same coordinates.
      // Cross-check the live District discovery catalog strictly for real matching titles.
      if (movies.length === 0) {
        const discovery = await this.discoverMoviesInCity({
          city: params.city,
          lat: resolved.coords.lat,
          lng: resolved.coords.lng,
          isPreciseLocation: params.isPreciseLocation,
        });
        if (discovery.freshness === 'LIVE' || discovery.freshness === 'CACHED') {
          const needle = keyword.toLowerCase();
          movies = discovery.movies.filter(
            (m) =>
              m.title.toLowerCase().includes(needle) ||
              m.languages.some((l) => l.toLowerCase().includes(needle)) ||
              m.genres.some((g) => g.toLowerCase().includes(needle)),
          );
        }
      }

      return { movies, cinemas, retrievedAt, freshness: 'LIVE' };
    } catch (err) {
      return {
        movies: [],
        cinemas: [],
        retrievedAt,
        freshness: 'UNAVAILABLE',
        error: err instanceof Error ? err.message : 'District movie search failed.',
      };
    }
  }

  /**
   * 3. Retrieve detailed movie information via `consumer.movie_details`.
   */
  public async retrieveMovieDetails(params: {
    movieId: string;
    city: string;
    lat?: number | null;
    lng?: number | null;
  }): Promise<{
    movie: DistrictMovie | null;
    retrievedAt: string;
    freshness: 'LIVE' | 'UNAVAILABLE';
    error?: string;
  }> {
    const retrievedAt = new Date().toISOString();
    const resolved = await this.resolveEffectiveCoordinates({
      city: params.city,
      lat: params.lat,
      lng: params.lng,
      isPreciseLocation: Boolean(params.lat && params.lng),
    });
    try {
      const args: Record<string, unknown> = { movie_id: params.movieId };
      if (resolved.coords) {
        args.lat = resolved.coords.lat;
        args.lng = resolved.coords.lng;
      }
      const res = await this.client.executeOperation('consumer.movie_details', args);
      if (res.isError) {
        throw new Error(res.rawText.slice(0, 220));
      }
      const movie = normalizeMovieDetailsResponse(res.parsed, retrievedAt, 'LIVE');
      return { movie, retrievedAt, freshness: movie ? 'LIVE' : 'UNAVAILABLE' };
    } catch (err) {
      return {
        movie: null,
        retrievedAt,
        freshness: 'UNAVAILABLE',
        error: err instanceof Error ? err.message : 'District movie details failed.',
      };
    }
  }

  /**
   * 4. Find available shows for a movie in a location/date via `consumer.movie_showtimes`.
   */
  public async findAvailableShows(params: {
    movieId: string;
    city: string;
    locality?: string | null;
    date?: string;
    languageId?: string;
    cinemaName?: string;
    lat?: number | null;
    lng?: number | null;
    isPreciseLocation?: boolean;
  }): Promise<DistrictShowtimesResult> {
    const retrievedAt = new Date().toISOString();
    const resolved = await this.resolveEffectiveCoordinates(params);
    const dateParam =
      params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : undefined;
    const cacheKey = `${params.movieId}|${dateParam ?? 'auto'}|${params.languageId ?? ''}|${resolved.coords?.lat.toFixed(2) ?? 'none'}|${resolved.coords?.lng.toFixed(2) ?? 'none'}`;

    if (!resolved.coords) {
      return {
        districtMovieId: params.movieId,
        movieTitle: null,
        movieCertification: null,
        movieDuration: null,
        dateServed: dateParam ?? getCurrentIstDate(),
        availableDates: [],
        availableLanguages: [],
        cinemas: [],
        totalCinemas: 0,
        locationLabel: resolved.label,
        nearbyVerified: false,
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness: 'UNAVAILABLE',
        status: this.client.getStatusSnapshot().status,
        error: 'Unable to resolve coordinates for showtime query.',
      };
    }

    try {
      const args: Record<string, unknown> = {
        movie_id: params.movieId,
        lat: resolved.coords.lat,
        lng: resolved.coords.lng,
      };
      if (dateParam) args.date = dateParam;
      if (params.languageId) args.language_id = params.languageId;
      if (params.cinemaName) args.cinema_name = params.cinemaName;

      const res = await this.client.executeOperation('consumer.movie_showtimes', args);
      if (res.isError) {
        throw new Error(res.rawText.slice(0, 220));
      }

      const normalized = normalizeMovieShowtimesResponse({
        raw: res.parsed,
        districtMovieId: params.movieId,
        locationLabel: resolved.label,
        nearbyVerified: resolved.nearbyVerified,
        retrievedAt,
        freshness: 'LIVE',
        status: this.client.getStatusSnapshot().status,
      });

      this.showtimesCache.set(cacheKey, { data: normalized, storedAtMs: Date.now() });
      return normalized;
    } catch (err) {
      const cached = this.showtimesCache.get(cacheKey);
      if (cached && Date.now() - cached.storedAtMs < CACHE_TTL_MS * 4) {
        return {
          ...cached.data,
          freshness: 'CACHED',
          cinemas: cached.data.cinemas.map((c) => ({
            ...c,
            freshness: 'CACHED',
            shows: c.shows.map((s) => ({ ...s, freshness: 'CACHED' })),
          })),
          status: this.client.getStatusSnapshot().status,
          error: `Live showtime fetch failed (${err instanceof Error ? err.message : 'unavailable'}). Showing cached data from ${cached.data.retrievedAt}.`,
        };
      }
      return {
        districtMovieId: params.movieId,
        movieTitle: null,
        movieCertification: null,
        movieDuration: null,
        dateServed: dateParam ?? getCurrentIstDate(),
        availableDates: [],
        availableLanguages: [],
        cinemas: [],
        totalCinemas: 0,
        locationLabel: resolved.label,
        nearbyVerified: resolved.nearbyVerified,
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness: 'UNAVAILABLE',
        status: this.client.getStatusSnapshot().status,
        error: err instanceof Error ? err.message : 'District showtimes unavailable.',
      };
    }
  }

  /**
   * 5. Retrieve real-time seat availability & area pricing via `consumer.movie_select_seat`.
   */
  public async retrieveSeatAvailabilityAndPricing(params: {
    cinemaId: string;
    sessionId: string;
  }): Promise<DistrictSeatMapResult> {
    const retrievedAt = new Date().toISOString();
    try {
      const res = await this.client.executeOperation('consumer.movie_select_seat', {
        cinema_id: params.cinemaId,
        session_id: params.sessionId,
      });
      if (res.isError) {
        throw new Error(res.rawText.slice(0, 220));
      }
      return normalizeSeatMapResponse({
        raw: res.parsed,
        districtCinemaId: params.cinemaId,
        districtShowId: params.sessionId,
        retrievedAt,
        freshness: 'LIVE',
      });
    } catch (err) {
      return {
        districtCinemaId: params.cinemaId,
        districtShowId: params.sessionId,
        tempTransId: null,
        movieTitle: null,
        cinemaName: null,
        screenName: null,
        language: null,
        format: null,
        showDateTimeIso: null,
        freeSeating: false,
        maxTickets: null,
        areas: [],
        availableSeatsCount: null,
        totalSeatsCount: null,
        availabilityState: 'UNAVAILABLE',
        seats: [],
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness: 'UNAVAILABLE',
        error: err instanceof Error ? err.message : 'District seat map unavailable.',
      };
    }
  }

  /**
   * 6–9. Sensitive State-Changing Operations (Seat Hold, Booking/Promo, Payment, Cancellation).
   * Strictly disabled until District grants commercial production authorisation AND the user
   * explicitly confirms after server-side seat & price revalidation.
   */
  public async createSeatHold(params: {
    cinemaId: string;
    sessionId: string;
    seatLabels: string[];
    explicitUserConfirmation: boolean;
  }): Promise<SensitiveOperationResult> {
    const snap = this.client.getStatusSnapshot();
    if (!this.client.isProductionAuthorised()) {
      return {
        allowed: false,
        requiresCommercialApproval: true,
        requiresExplicitConfirmation: true,
        requiresUserLogin: true,
        status: snap.status,
        message:
          'District seat holds (consumer.movie_set_seat) are disabled in CineScope until District authorises commercial web booking access. The public MCP endpoint is personal-use only.',
      };
    }
    if (!params.explicitUserConfirmation) {
      return {
        allowed: false,
        requiresCommercialApproval: false,
        requiresExplicitConfirmation: true,
        requiresUserLogin: !snap.userSignInAuthenticated,
        status: snap.status,
        message: 'Explicit user confirmation is required before holding seats on District.',
      };
    }
    if (!snap.userSignInAuthenticated) {
      return {
        allowed: false,
        requiresCommercialApproval: false,
        requiresExplicitConfirmation: false,
        requiresUserLogin: true,
        status: snap.status,
        message: 'An authenticated District user session is required to hold seats.',
      };
    }
    // Revalidate real-time seat availability & pricing on server before holding
    const liveSeats = await this.retrieveSeatAvailabilityAndPricing({
      cinemaId: params.cinemaId,
      sessionId: params.sessionId,
    });
    if (liveSeats.freshness !== 'LIVE') {
      return {
        allowed: false,
        requiresCommercialApproval: false,
        requiresExplicitConfirmation: false,
        requiresUserLogin: false,
        status: snap.status,
        message: 'Could not revalidate live seat availability before hold.',
      };
    }
    return {
      allowed: false,
      requiresCommercialApproval: true,
      requiresExplicitConfirmation: true,
      requiresUserLogin: false,
      status: snap.status,
      message:
        'Live inventory revalidated, but final seat hold execution requires interactive confirmation_id handoff with District.',
      data: {
        revalidatedAt: liveSeats.retrievedAt,
        availableSeatsCount: liveSeats.availableSeatsCount,
      },
    };
  }

  public async initiateBookingOrPayment(params: {
    action: 'BOOKING' | 'PAYMENT' | 'CANCEL_PAYMENT';
    explicitUserConfirmation: boolean;
  }): Promise<SensitiveOperationResult> {
    const snap = this.client.getStatusSnapshot();
    if (!this.client.isProductionAuthorised()) {
      return {
        allowed: false,
        requiresCommercialApproval: true,
        requiresExplicitConfirmation: true,
        requiresUserLogin: true,
        status: snap.status,
        message: `District ${params.action.toLowerCase()} is strictly disabled until District grants CineScope commercial production authorisation. Never automatically purchasing tickets.`,
      };
    }
    if (!params.explicitUserConfirmation) {
      return {
        allowed: false,
        requiresCommercialApproval: false,
        requiresExplicitConfirmation: true,
        requiresUserLogin: !snap.userSignInAuthenticated,
        status: snap.status,
        message: `Explicit user confirmation is required before ${params.action.toLowerCase()}.`,
      };
    }
    return {
      allowed: false,
      requiresCommercialApproval: true,
      requiresExplicitConfirmation: true,
      requiresUserLogin: !snap.userSignInAuthenticated,
      status: snap.status,
      message:
        'Commercial payment/cancellation confirmation requires an authorised District partner checkout flow.',
    };
  }
}
