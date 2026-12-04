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

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ProviderSyncPayload {
  cities: CityName[];
  movies: Movie[];
  cinemas: Cinema[];
  auditoriums: AuditoriumSpec[];
  shows: Show[];
  seatMapsImported: number;
  status: ProviderStatusRecord;
}

export interface ProviderSeatRevalidationResult {
  checked: boolean;
  available: boolean;
  unavailableSeatIds: string[];
  updatedBasePrice?: number;
  showStatus: 'ACTIVE' | 'CANCELLED' | 'RESCHEDULED';
  error?: string;
}

export interface ProviderWebhookEvent {
  eventId: string;
  eventType:
    | 'SHOWTIME_ADDED'
    | 'SHOWTIME_CANCELLED'
    | 'SHOWTIME_RESCHEDULED'
    | 'PRICE_UPDATED'
    | 'SEAT_STATUS_CHANGED';
  externalShowId: string;
  showId?: string;
  newStartTime?: string;
  newBasePrice?: number;
  occupiedSeatIds?: string[];
  releasedSeatIds?: string[];
  occurredAt: string;
}

export interface BmsPartnerConfig {
  baseUrl?: string;
  apiKey?: string;
  clientId?: string;
  webhookSecret?: string;
}

interface RawBmsSyncResponse {
  cities?: CityName[];
  movies?: Array<{
    eventCode: string;
    title: string;
    synopsis?: string;
    posterUrl?: string;
    backdropUrl?: string;
    genres?: string[];
    durationMinutes?: number;
    certification?: 'U' | 'UA 13+' | 'UA 16+' | 'A';
    originalLanguage?: string;
    languages?: string[];
    formats?: ScreenFormat[];
    releaseDate?: string;
    rating?: number;
    votesCount?: string;
    director?: string;
    status?: 'NOW_SHOWING' | 'COMING_SOON';
    sourceUrl?: string;
  }>;
  cinemas?: Array<{
    venueCode: string;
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
    sourceUrl?: string;
    screens?: Array<{
      screenCode: string;
      screenNumber: number;
      name: string;
      format: ScreenFormat;
      audioTechnology?: AuditoriumSpec['audioSpec']['audioTechnology'];
      rows?: number;
      seatsPerRow?: number;
    }>;
  }>;
  screenings?: Array<{
    sessionId: string;
    eventCode: string;
    venueCode: string;
    screenCode: string;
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
 * Independent BookMyShow (BMS) Commercial Partner Adapter.
 * Strictly supports authorised enterprise partner API endpoints & signed webhooks.
 * Never scrapes consumer pages or uses undocumented private endpoints.
 */
export class BMSProvider {
  public readonly providerId = 'bookmyshow_partner' as const;
  private readonly config: BmsPartnerConfig;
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

  constructor(config: BmsPartnerConfig, fetchImpl?: FetchLike) {
    this.config = config;
    this.fetchImpl = fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  public isConfigured(): boolean {
    return Boolean(
      this.config.baseUrl &&
        this.config.apiKey &&
        this.config.clientId &&
        !this.config.apiKey.startsWith('MY_'),
    );
  }

  public buildBaseStatus(): ProviderStatusRecord {
    return {
      id: 'bookmyshow_partner',
      name: 'BookMyShow (BMS) Partner API',
      role: 'Authorised Indian cities, movies, cinemas, physical screens, live showtimes, pricing, seat availability & booking handoff',
      connectionState: this.isConfigured() ? 'CACHED' : 'AWAITING_AUTHORISATION',
      dataState: 'UNAVAILABLE',
      commercialAccessType:
        'Private B2B Enterprise Partner API (Bigtree Entertainment — no public self-service developer API; commercial agreement required)',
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
        : ['live_movies', 'live_cinemas', 'live_showtimes', 'live_pricing', 'live_seat_maps'],
      lastError: null,
      authFailure: this.isConfigured()
        ? null
        : 'Commercial BookMyShow Partner API credentials not configured (BOOKMYSHOW_PARTNER_BASE_URL, BOOKMYSHOW_PARTNER_API_KEY, BOOKMYSHOW_PARTNER_CLIENT_ID).',
      rateLimitStatus: this.rateLimitStatus,
      requiredEnvVars: [
        'BOOKMYSHOW_PARTNER_BASE_URL',
        'BOOKMYSHOW_PARTNER_API_KEY',
        'BOOKMYSHOW_PARTNER_CLIENT_ID',
        'BOOKMYSHOW_WEBHOOK_SECRET (optional)',
      ],
      integrationChecklist: [
        'Execute a commercial B2B partner / ticketing affiliate agreement with BookMyShow (Bigtree Entertainment).',
        'Provision server-side env vars: BOOKMYSHOW_PARTNER_BASE_URL, BOOKMYSHOW_PARTNER_API_KEY, BOOKMYSHOW_PARTNER_CLIENT_ID.',
        'Register /api/webhooks/bms with BOOKMYSHOW_WEBHOOK_SECRET for real-time showtime & cancellation events.',
        'Confirm permitted seat-map caching TTL and official booking handoff URL rules.',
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
      const url = `${normalizedBase}/v1/inventory?cities=${encodeURIComponent(targetCities.join(','))}`;
      const res = await this.fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          'X-Partner-API-Key': this.config.apiKey!,
          'X-Partner-Client-Id': this.config.clientId!,
        },
        signal: controller.signal,
      });

      const remaining = res.headers?.get?.('x-ratelimit-remaining');
      const limit = res.headers?.get?.('x-ratelimit-limit');
      if (remaining && limit) {
        this.rateLimitStatus = `${remaining}/${limit} requests remaining`;
      } else if (res.ok) {
        this.rateLimitStatus = 'Healthy (headers not exposed)';
      }

      if (res.status === 401 || res.status === 403) {
        this.failedRequests += 1;
        const authErr = `BookMyShow Partner authentication failed (HTTP ${res.status}). Verify partner API key & client ID.`;
        return this.buildFailureFallback(base, nowIso, authErr, authErr);
      }

      if (!res.ok) {
        this.failedRequests += 1;
        return this.buildFailureFallback(
          base,
          nowIso,
          `BookMyShow Partner API returned HTTP ${res.status}`,
          null,
        );
      }

      const raw = (await res.json()) as RawBmsSyncResponse;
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
      const msg = err instanceof Error ? err.message : 'BookMyShow Partner endpoint unreachable';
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
        error: 'BookMyShow Partner credentials not configured.',
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const normalizedBase = this.config.baseUrl!.replace(/\/+$/, '');
      const res = await this.fetchImpl(
        `${normalizedBase}/v1/screenings/${encodeURIComponent(externalShowId)}/seats/validate`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Partner-API-Key': this.config.apiKey!,
            'X-Partner-Client-Id': this.config.clientId!,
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
          error: `BMS seat revalidation failed (HTTP ${res.status})`,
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
        error: err instanceof Error ? err.message : 'BMS seat revalidation unreachable',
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
      const cachedDataState: DataState = 'CACHED';
      return {
        cities: this.lastCachedPayload.cities,
        movies: this.lastCachedPayload.movies.map((m) => ({ ...m, dataState: cachedDataState })),
        cinemas: this.lastCachedPayload.cinemas.map((c) => ({ ...c, dataState: cachedDataState })),
        auditoriums: this.lastCachedPayload.auditoriums.map((a) => ({
          ...a,
          dataState: cachedDataState,
        })),
        shows: this.lastCachedPayload.shows.map((s) => ({ ...s, dataState: cachedDataState })),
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
          lastError: `${errorMessage} (Serving last known cached BMS records — NOT live)`,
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
    raw: RawBmsSyncResponse,
    nowIso: string,
  ): Omit<ProviderSyncPayload, 'status'> & { missingFields: string[] } {
    const missingFields: string[] = [];
    const movies: Movie[] = (raw.movies ?? []).map((m) => {
      if (!m.director) missingFields.push(`bms:${m.eventCode}:director`);
      return {
        id: `bms-mov-${m.eventCode}`,
        title: m.title,
        tagline: 'Live theatrical listing via BookMyShow Partner API',
        description: m.synopsis || 'Synopsis pending metadata enrichment.',
        poster: m.posterUrl || '',
        backdrop: m.backdropUrl || m.posterUrl || '',
        genres: m.genres && m.genres.length > 0 ? m.genres : ['Drama'],
        durationMinutes: m.durationMinutes ?? 140,
        certification: m.certification ?? 'UA 13+',
        originalLanguage: m.originalLanguage ?? m.languages?.[0],
        languages: m.languages && m.languages.length > 0 ? m.languages : ['Tamil'],
        formats: m.formats && m.formats.length > 0 ? m.formats : ['2D Standard'],
        releaseDate: m.releaseDate || nowIso.slice(0, 10),
        rating: m.rating ?? 0,
        ratingSource: 'BookMyShow Partner',
        votesCount: m.votesCount ?? '0',
        director: m.director,
        status: m.status ?? 'NOW_SHOWING',
        trailerDuration: 'Official',
        trailerCaption: 'BookMyShow Partner Listing',
        trailerUrl: null,
        cast: [],
        crew: [],
        sourceProvider: 'bookmyshow_partner',
        sourceId: `bms:${m.eventCode}`,
        providerRecords: [
          {
            provider: 'bms',
            externalId: m.eventCode,
            sourceUrl: m.sourceUrl,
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
      const cinemaId = `bms-cin-${c.venueCode}`;
      const audiIds: string[] = [];
      for (const sc of c.screens ?? []) {
        const audiId = `bms-aud-${c.venueCode}-${sc.screenCode}`;
        audiIds.push(audiId);
        auditoriums.push({
          id: audiId,
          cinemaId,
          screenNumber: sc.screenNumber,
          name: sc.name,
          format: sc.format,
          projectionSystem: `${sc.format} Digital Projection (Partner Metadata)`,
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
            acousticNotes: 'Audio technology provided by BookMyShow Partner feed; exact speaker count not verified.',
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
          reconstructionSource: 'BookMyShow Partner screen seat-map metadata (physical dimensions estimated)',
          lastVerifiedDate: nowIso.slice(0, 10),
          modelReference: `bms-screen-${sc.screenCode}`,
          providerMappings: { bmsScreenId: sc.screenCode },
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
        dataSourceLabel: 'BookMyShow Partner API (Live)',
        sourceProvider: 'bookmyshow_partner',
        sourceId: `bms:${c.venueCode}`,
        providerMappings: { bmsCinemaId: c.venueCode },
        providerRecords: [
          {
            provider: 'bms',
            externalId: c.venueCode,
            sourceUrl: c.sourceUrl,
            lastSyncedAt: nowIso,
          },
        ],
        retrievedAt: nowIso,
        dataState: 'LIVE',
      });
    }

    const shows: Show[] = (raw.screenings ?? []).map((s) => ({
      id: `bms-show-${s.sessionId}`,
      movieId: `bms-mov-${s.eventCode}`,
      cinemaId: `bms-cin-${s.venueCode}`,
      auditoriumId: `bms-aud-${s.venueCode}-${s.screenCode}`,
      date: s.date,
      startTime: s.startTime,
      language: s.language,
      isDubbed: s.isDubbed,
      format: s.format,
      basePrice: s.basePrice,
      availabilityLabel: s.status === 'CANCELLED' ? 'Cancelled' : (s.availabilityLabel ?? 'Available'),
      status: s.status ?? 'ACTIVE',
      initialOccupiedSeats: s.occupiedSeats ?? [],
      sourceProvider: 'bookmyshow_partner',
      providerSources: ['bms'],
      sourceId: `bms:${s.sessionId}`,
      providerRecords: [
        {
          provider: 'bms',
          externalId: s.sessionId,
          sourceUrl: s.bookingUrl,
          price: s.basePrice,
          availabilityLabel: s.availabilityLabel ?? 'Available',
          lastSyncedAt: nowIso,
        },
      ],
      bookingLinks: s.bookingUrl ? { bms: s.bookingUrl } : undefined,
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
