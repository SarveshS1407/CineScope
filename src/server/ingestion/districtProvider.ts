import type {
  AuditoriumSpec,
  Cinema,
  CityName,
  DataState,
  Movie,
  ProviderStatusRecord,
  ScreenFormat,
  Show,
} from '../../domain/types';
import type {
  FetchLike,
  ProviderSeatRevalidationResult,
  ProviderSyncPayload,
} from './bmsProvider';

export interface DistrictPartnerConfig {
  baseUrl?: string;
  apiKey?: string;
  orgId?: string;
  webhookSecret?: string;
}

interface RawDistrictSyncResponse {
  cities?: CityName[];
  movies?: Array<{
    movieId: string;
    title: string;
    overview?: string;
    posterUrl?: string;
    backdropUrl?: string;
    genres?: string[];
    runtimeMins?: number;
    censorRating?: 'U' | 'UA 13+' | 'UA 16+' | 'A';
    originalLanguage?: string;
    languages?: string[];
    formats?: ScreenFormat[];
    releaseDate?: string;
    rating?: number;
    votesCount?: string;
    director?: string;
    status?: 'NOW_SHOWING' | 'COMING_SOON';
    listingUrl?: string;
  }>;
  cinemas?: Array<{
    cinemaId: string;
    name: string;
    chain?: string;
    city: CityName;
    locality?: string;
    address?: string;
    lat?: number;
    lng?: number;
    rating?: number;
    amenities?: string[];
    formats?: ScreenFormat[];
    listingUrl?: string;
    auditoriums?: Array<{
      auditoriumId: string;
      screenNumber: number;
      name: string;
      format: ScreenFormat;
      audioTechnology?: AuditoriumSpec['audioSpec']['audioTechnology'];
      rows?: number;
      seatsPerRow?: number;
    }>;
  }>;
  shows?: Array<{
    showId: string;
    movieId: string;
    cinemaId: string;
    auditoriumId: string;
    date: string;
    startTime: string;
    language: string;
    isDubbed?: boolean;
    format: ScreenFormat;
    basePrice: number;
    availabilityLabel?: Show['availabilityLabel'];
    status?: Show['status'];
    occupiedSeats?: string[];
    bookingUrl?: string;
  }>;
  seatMapsCount?: number;
}

/**
 * Independent District by Eternal (Zomato / TicketNew) Commercial Partner Adapter.
 * Strictly requires authorised commercial B2B partner API access.
 * Personal consumer tokens or personal-use MCPs are never accepted as commercial feeds.
 */
export class DistrictProvider {
  public readonly providerId = 'district_partner' as const;
  private readonly config: DistrictPartnerConfig;
  private readonly fetchImpl: FetchLike;
  private lastCachedPayload: {
    cities: CityName[];
    movies: Movie[];
    cinemas: Cinema[];
    auditoriums: AuditoriumSpec[];
    shows: Show[];
    seatMapsImported: number;
    syncedAt: string;
  } | null = null;
  private lastAttemptedSyncAt: string | null = null;
  private failedRequests = 0;
  private rateLimitStatus = 'Awaiting partner quota assignment';

  constructor(config: DistrictPartnerConfig, fetchImpl?: FetchLike) {
    this.config = config;
    this.fetchImpl = fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  public isConfigured(): boolean {
    return Boolean(
      this.config.baseUrl &&
        this.config.apiKey &&
        !this.config.apiKey.startsWith('MY_'),
    );
  }

  public buildBaseStatus(): ProviderStatusRecord {
    return {
      id: 'district_partner',
      name: 'District by Eternal (Commercial API)',
      role: 'Independent Indian cinema listings, physical screens, live showtimes, pricing, seat availability & booking handoff',
      connectionState: this.isConfigured() ? 'CACHED' : 'AWAITING_AUTHORISATION',
      dataState: 'UNAVAILABLE',
      commercialAccessType:
        'Closed-Loop Commercial Enterprise Partner API (Eternal Ltd / TicketNew TMS ecosystem — personal-use MCP does NOT grant commercial access)',
      updateMechanism: this.config.webhookSecret ? 'WEBHOOK_AND_POLLING' : 'SCHEDULED_POLLING',
      supportedCities: this.lastCachedPayload?.cities ?? [],
      lastSyncAt: this.lastCachedPayload?.syncedAt ?? null,
      lastAttemptedSyncAt: this.lastAttemptedSyncAt,
      freshnessSeconds: this.lastCachedPayload
        ? Math.max(0, Math.round((Date.now() - Date.parse(this.lastCachedPayload.syncedAt)) / 1000))
        : null,
      recordsFetched: {
        movies: this.lastCachedPayload?.movies.length ?? 0,
        cinemas: this.lastCachedPayload?.cinemas.length ?? 0,
        auditoriums: this.lastCachedPayload?.auditoriums.length ?? 0,
        shows: this.lastCachedPayload?.shows.length ?? 0,
        seatMaps: this.lastCachedPayload?.seatMapsImported ?? 0,
      },
      failedRequests: this.failedRequests,
      missingFields: this.isConfigured()
        ? []
        : ['commercial_movies', 'commercial_cinemas', 'commercial_showtimes', 'commercial_seat_maps'],
      lastError: null,
      authFailure: this.isConfigured()
        ? null
        : 'Commercial District Partner API credentials not configured (DISTRICT_PARTNER_BASE_URL, DISTRICT_PARTNER_API_KEY).',
      rateLimitStatus: this.rateLimitStatus,
      requiredEnvVars: [
        'DISTRICT_PARTNER_BASE_URL',
        'DISTRICT_PARTNER_API_KEY',
        'DISTRICT_PARTNER_ORG_ID (optional)',
        'DISTRICT_WEBHOOK_SECRET (optional)',
      ],
      integrationChecklist: [
        'Obtain authorised commercial partner API credentials from District (Eternal Ltd / TicketNew partner onboarding).',
        'Do not substitute personal consumer sessions or personal-use MCP servers for commercial feeds.',
        'Configure DISTRICT_PARTNER_BASE_URL and DISTRICT_PARTNER_API_KEY in server environment secrets.',
        'Register /api/webhooks/district with DISTRICT_WEBHOOK_SECRET for real-time screening updates.',
      ],
    };
  }

  public async syncCatalog(targetCities: CityName[], nowIso: string): Promise<ProviderSyncPayload> {
    this.lastAttemptedSyncAt = nowIso;
    const base = this.buildBaseStatus();

    if (!this.isConfigured()) {
      return {
        cities: [],
        movies: [],
        cinemas: [],
        auditoriums: [],
        shows: [],
        seatMapsImported: 0,
        status: {
          ...base,
          connectionState: 'AWAITING_AUTHORISATION',
          dataState: 'UNAVAILABLE',
          lastAttemptedSyncAt: nowIso,
        },
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const normalizedBase = this.config.baseUrl!.replace(/\/+$/, '');
      const url = `${normalizedBase}/v1/movies/inventory?cities=${encodeURIComponent(targetCities.join(','))}`;
      const headers: Record<string, string> = {
        Accept: 'application/json',
        Authorization: `Bearer ${this.config.apiKey!}`,
      };
      if (this.config.orgId) {
        headers['X-District-Org-Id'] = this.config.orgId;
      }

      const res = await this.fetchImpl(url, { headers, signal: controller.signal });

      const remaining = res.headers?.get?.('x-ratelimit-remaining');
      const limit = res.headers?.get?.('x-ratelimit-limit');
      if (remaining && limit) {
        this.rateLimitStatus = `${remaining}/${limit} requests remaining`;
      } else if (res.ok) {
        this.rateLimitStatus = 'Healthy (headers not exposed)';
      }

      if (res.status === 401 || res.status === 403) {
        this.failedRequests += 1;
        const authErr = `District Partner authentication failed (HTTP ${res.status}). Verify commercial bearer token.`;
        return this.buildFailureFallback(base, nowIso, authErr, authErr);
      }

      if (!res.ok) {
        this.failedRequests += 1;
        return this.buildFailureFallback(
          base,
          nowIso,
          `District Partner API returned HTTP ${res.status}`,
          null,
        );
      }

      const raw = (await res.json()) as RawDistrictSyncResponse;
      const normalized = this.normalizePayload(raw, nowIso);
      this.lastCachedPayload = { ...normalized, syncedAt: nowIso };

      return {
        ...normalized,
        status: {
          ...base,
          connectionState: 'LIVE',
          dataState: 'LIVE',
          supportedCities: normalized.cities,
          lastSyncAt: nowIso,
          lastAttemptedSyncAt: nowIso,
          freshnessSeconds: 0,
          recordsFetched: {
            movies: normalized.movies.length,
            cinemas: normalized.cinemas.length,
            auditoriums: normalized.auditoriums.length,
            shows: normalized.shows.length,
            seatMaps: normalized.seatMapsImported,
          },
          failedRequests: this.failedRequests,
          missingFields: normalized.missingFields,
          lastError: null,
          authFailure: null,
          rateLimitStatus: this.rateLimitStatus,
        },
      };
    } catch (err) {
      this.failedRequests += 1;
      const msg = err instanceof Error ? err.message : 'District Partner endpoint unreachable';
      return this.buildFailureFallback(base, nowIso, msg, null);
    } finally {
      clearTimeout(timeout);
    }
  }

  public async revalidateSeatsBeforeBooking(
    externalShowId: string,
    seatIds: string[],
  ): Promise<ProviderSeatRevalidationResult> {
    if (!this.isConfigured()) {
      return {
        checked: false,
        available: false,
        unavailableSeatIds: [],
        showStatus: 'ACTIVE',
        error: 'District Partner credentials not configured.',
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const normalizedBase = this.config.baseUrl!.replace(/\/+$/, '');
      const res = await this.fetchImpl(
        `${normalizedBase}/v1/shows/${encodeURIComponent(externalShowId)}/seat-availability`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey!}`,
          },
          body: JSON.stringify({ seatIds }),
          signal: controller.signal,
        },
      );
      if (!res.ok) {
        return {
          checked: false,
          available: false,
          unavailableSeatIds: [],
          showStatus: 'ACTIVE',
          error: `District seat revalidation failed (HTTP ${res.status})`,
        };
      }
      const data = (await res.json()) as {
        available?: boolean;
        unavailableSeatIds?: string[];
        basePrice?: number;
        status?: 'ACTIVE' | 'CANCELLED' | 'RESCHEDULED';
      };
      return {
        checked: true,
        available: Boolean(data.available) && data.status !== 'CANCELLED',
        unavailableSeatIds: data.unavailableSeatIds ?? [],
        updatedBasePrice: data.basePrice,
        showStatus: data.status ?? 'ACTIVE',
      };
    } catch (err) {
      return {
        checked: false,
        available: false,
        unavailableSeatIds: [],
        showStatus: 'ACTIVE',
        error: err instanceof Error ? err.message : 'District seat revalidation unreachable',
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  private buildFailureFallback(
    base: ProviderStatusRecord,
    nowIso: string,
    errorMessage: string,
    authFailure: string | null,
  ): ProviderSyncPayload {
    if (this.lastCachedPayload) {
      const cachedState: DataState = 'CACHED';
      return {
        cities: this.lastCachedPayload.cities,
        movies: this.lastCachedPayload.movies.map((m) => ({ ...m, dataState: cachedState })),
        cinemas: this.lastCachedPayload.cinemas.map((c) => ({ ...c, dataState: cachedState })),
        auditoriums: this.lastCachedPayload.auditoriums.map((a) => ({
          ...a,
          dataState: cachedState,
        })),
        shows: this.lastCachedPayload.shows.map((s) => ({ ...s, dataState: cachedState })),
        seatMapsImported: this.lastCachedPayload.seatMapsImported,
        status: {
          ...base,
          connectionState: 'CACHED',
          dataState: 'CACHED',
          lastSyncAt: this.lastCachedPayload.syncedAt,
          lastAttemptedSyncAt: nowIso,
          freshnessSeconds: Math.max(
            0,
            Math.round((Date.now() - Date.parse(this.lastCachedPayload.syncedAt)) / 1000),
          ),
          failedRequests: this.failedRequests,
          lastError: `${errorMessage} (Serving last known cached District records — NOT live)`,
          authFailure,
        },
      };
    }

    return {
      cities: [],
      movies: [],
      cinemas: [],
      auditoriums: [],
      shows: [],
      seatMapsImported: 0,
      status: {
        ...base,
        connectionState: 'DEGRADED',
        dataState: 'UNAVAILABLE',
        lastAttemptedSyncAt: nowIso,
        failedRequests: this.failedRequests,
        lastError: errorMessage,
        authFailure,
      },
    };
  }

  private normalizePayload(
    raw: RawDistrictSyncResponse,
    nowIso: string,
  ): Omit<ProviderSyncPayload, 'status'> & { missingFields: string[] } {
    const missingFields: string[] = [];
    const movies: Movie[] = (raw.movies ?? []).map((m) => {
      if (!m.director) missingFields.push(`district:${m.movieId}:director`);
      return {
        id: `dist-mov-${m.movieId}`,
        title: m.title,
        tagline: 'Live theatrical listing via District Partner API',
        description: m.overview || 'Synopsis pending metadata enrichment.',
        poster: m.posterUrl || '',
        backdrop: m.backdropUrl || m.posterUrl || '',
        genres: m.genres && m.genres.length > 0 ? m.genres : ['Drama'],
        durationMinutes: m.runtimeMins ?? 140,
        certification: m.censorRating ?? 'UA 13+',
        originalLanguage: m.originalLanguage ?? m.languages?.[0],
        languages: m.languages && m.languages.length > 0 ? m.languages : ['Tamil'],
        formats: m.formats && m.formats.length > 0 ? m.formats : ['2D Standard'],
        releaseDate: m.releaseDate || nowIso.slice(0, 10),
        rating: m.rating ?? 0,
        ratingSource: 'District Partner',
        votesCount: m.votesCount ?? '0',
        director: m.director,
        status: m.status ?? 'NOW_SHOWING',
        trailerDuration: 'Official',
        trailerCaption: 'District Partner Listing',
        trailerUrl: null,
        cast: [],
        crew: [],
        sourceProvider: 'district_partner',
        sourceId: `district:${m.movieId}`,
        providerRecords: [
          {
            provider: 'district',
            externalId: m.movieId,
            sourceUrl: m.listingUrl,
            lastSyncedAt: nowIso,
          },
        ],
        retrievedAt: nowIso,
        dataState: 'LIVE',
      };
    });

    const cinemas: Cinema[] = [];
    const auditoriums: AuditoriumSpec[] = [];

    for (const c of raw.cinemas ?? []) {
      const cinemaId = `dist-cin-${c.cinemaId}`;
      const audiIds: string[] = [];
      for (const sc of c.auditoriums ?? []) {
        const audiId = `dist-aud-${c.cinemaId}-${sc.auditoriumId}`;
        audiIds.push(audiId);
        auditoriums.push({
          id: audiId,
          cinemaId,
          screenNumber: sc.screenNumber,
          name: sc.name,
          format: sc.format,
          projectionSystem: `${sc.format} Projection (District Partner)`,
          screenCurvature: sc.format.startsWith('IMAX') ? 'Deep Curved IMAX' : 'Flat',
          audioSpec: {
            audioTechnology: sc.audioTechnology ?? 'Dolby Digital 7.1',
            channelConfiguration: null,
            verifiedSpeakerCount: null,
            speakerCountVerified: false,
            frontSpeakers: null,
            surroundSpeakers: null,
            overheadSpeakers: null,
            subwooferConfig: null,
            acousticNotes: 'Audio format supplied by District Partner feed; physical speaker count not verified.',
          },
          rows: sc.rows ?? 9,
          seatsPerRow: sc.seatsPerRow ?? 12,
          screenWidth: sc.format.startsWith('IMAX') ? 16.5 : 12.2,
          screenHeight: sc.format.startsWith('IMAX') ? 9.2 : 5.4,
          screenElevation: 1.5,
          screenZ: -7.5,
          firstRowZ: -2.0,
          rowSpacing: 1.15,
          seatSpacing: 0.78,
          floorSlopeDeg: 11.5,
          aisleAfterColumns: [Math.floor((sc.seatsPerRow ?? 12) / 2)],
          reclinerRowsFromBack: 1,
          primeRowStart: 3,
          accessibleSeatCoords: [{ rowIndex: 0, seatNumber: 1 }],
          reconstructionConfidence: 'ESTIMATED',
          geometryClassification: 'PROVIDER_SEAT_MAP',
          reconstructionSource: 'District Partner screen layout metadata (physical dimensions estimated)',
          lastVerifiedDate: nowIso.slice(0, 10),
          modelReference: `district-screen-${sc.auditoriumId}`,
          providerMappings: { districtScreenId: sc.auditoriumId },
          dataState: 'LIVE',
        });
      }

      cinemas.push({
        id: cinemaId,
        name: c.name,
        chain: c.chain ?? 'Independent',
        city: c.city,
        locality: c.locality ?? c.city,
        address: c.address ?? `${c.locality ?? ''}, ${c.city}`,
        distanceKm: 4.0,
        coordinates: { lat: c.lat ?? 13.0827, lng: c.lng ?? 80.2707 },
        rating: c.rating ?? 4.3,
        photo: '',
        amenities: c.amenities ?? ['Digital Projection'],
        formats: c.formats && c.formats.length > 0 ? c.formats : ['2D Standard'],
        auditoriumIds: audiIds,
        screenCount: audiIds.length || 1,
        dataSourceLabel: 'District Partner API (Live)',
        sourceProvider: 'district_partner',
        sourceId: `district:${c.cinemaId}`,
        providerMappings: { districtCinemaId: c.cinemaId },
        providerRecords: [
          {
            provider: 'district',
            externalId: c.cinemaId,
            sourceUrl: c.listingUrl,
            lastSyncedAt: nowIso,
          },
        ],
        retrievedAt: nowIso,
        dataState: 'LIVE',
      });
    }

    const shows: Show[] = (raw.shows ?? []).map((s) => ({
      id: `dist-show-${s.showId}`,
      movieId: `dist-mov-${s.movieId}`,
      cinemaId: `dist-cin-${s.cinemaId}`,
      auditoriumId: `dist-aud-${s.cinemaId}-${s.auditoriumId}`,
      date: s.date,
      startTime: s.startTime,
      language: s.language,
      isDubbed: s.isDubbed,
      format: s.format,
      basePrice: s.basePrice,
      availabilityLabel: s.status === 'CANCELLED' ? 'Cancelled' : (s.availabilityLabel ?? 'Available'),
      status: s.status ?? 'ACTIVE',
      initialOccupiedSeats: s.occupiedSeats ?? [],
      sourceProvider: 'district_partner',
      providerSources: ['district'],
      sourceId: `district:${s.showId}`,
      providerRecords: [
        {
          provider: 'district',
          externalId: s.showId,
          sourceUrl: s.bookingUrl,
          price: s.basePrice,
          availabilityLabel: s.availabilityLabel ?? 'Available',
          lastSyncedAt: nowIso,
        },
      ],
      bookingLinks: s.bookingUrl ? { district: s.bookingUrl } : undefined,
      retrievedAt: nowIso,
      lastCheckedAt: nowIso,
      dataState: 'LIVE',
    }));

    const cities =
      raw.cities && raw.cities.length > 0
        ? raw.cities
        : Array.from(new Set(cinemas.map((c) => c.city)));

    return {
      cities,
      movies,
      cinemas,
      auditoriums,
      shows,
      seatMapsImported: raw.seatMapsCount ?? shows.length,
      missingFields: missingFields.slice(0, 12),
    };
  }
}
