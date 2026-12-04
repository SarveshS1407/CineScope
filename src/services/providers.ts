import type {
  AiDiscoveryResponse,
  AuditoriumSpec,
  Booking,
  Cinema,
  IngestionSnapshot,
  Movie,
  Seat3D,
  SeatAdvisorPreference,
  SeatAdvisorResponse,
  Show,
} from '../domain/types';
import { fetchJsonApi } from './apiClient';

export interface BootstrapPayload {
  movies: Movie[];
  cinemas: Cinema[];
  auditoriums: AuditoriumSpec[];
  shows: Show[];
  bookings: Booking[];
  ingestion?: IngestionSnapshot;
  dataMode: 'demonstration' | 'hybrid-live';
}

export interface PaymentIntentResult {
  provider: 'Razorpay (Simulated Sandbox)';
  simulatedPaymentToken: string;
  methodLabel: string;
  isSimulated: true;
  chargedRealMoney: false;
}

export interface PaymentProvider {
  readonly name: string;
  readonly isLiveEnabled: boolean;
  simulateCheckout(params: {
    amountInr: number;
    method: 'UPI' | 'CARD' | 'NETBANKING';
    identifier: string;
  }): Promise<PaymentIntentResult>;
}

export const simulatedRazorpayProvider: PaymentProvider = {
  name: 'Razorpay (Simulation Mode)',
  isLiveEnabled: false,
  async simulateCheckout({ method, identifier }) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    const suffix = identifier.trim().slice(-4) || 'DEMO';
    const methodLabel =
      method === 'UPI'
        ? `UPI Simulation (${identifier.trim() || 'demo@upi'})`
        : method === 'NETBANKING'
          ? `NetBanking Simulation (${identifier.trim() || 'Demo Bank'})`
          : `Card Simulation (•••• ${suffix})`;

    return {
      provider: 'Razorpay (Simulated Sandbox)',
      simulatedPaymentToken: `sim_rzp_${Date.now().toString(36)}`,
      methodLabel,
      isSimulated: true,
      chargedRealMoney: false,
    };
  },
};

export interface ShowSeatsPayload {
  show: Show;
  auditorium: AuditoriumSpec;
  seats: Seat3D[];
  serverTime: number;
}

export interface AuditoriumPhotoAnalysisResult {
  estimatedRows: number;
  estimatedSeatsPerRow: number;
  estimatedScreenWidthMeters: number;
  estimatedFloorSlopeDeg: number;
  aislePattern: string;
  confidence: 'ESTIMATED' | 'TEMPLATE';
  notes: string;
  mode: 'gemini' | 'demonstration';
}

export async function fetchBootstrap(userId: string): Promise<BootstrapPayload> {
  return fetchJsonApi<BootstrapPayload>(
    `/api/bootstrap?userId=${encodeURIComponent(userId)}`,
    { fallbackErrorMessage: 'Could not load CineScope catalog. Please retry.' },
  );
}

export async function fetchShowSeats(
  showId: string,
  sessionId: string,
): Promise<ShowSeatsPayload> {
  return fetchJsonApi<ShowSeatsPayload>(
    `/api/shows/${encodeURIComponent(showId)}/seats?sessionId=${encodeURIComponent(sessionId)}`,
    { fallbackErrorMessage: 'Unable to load auditorium seat inventory.' },
  );
}

export async function holdSeatsOnServer(
  showId: string,
  seatIds: string[],
  sessionId: string,
): Promise<{ heldUntil: number; seats: Seat3D[] }> {
  return fetchJsonApi<{ heldUntil: number; seats: Seat3D[] }>(
    `/api/shows/${encodeURIComponent(showId)}/hold`,
    {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seatIds, sessionId }),
      },
      fallbackErrorMessage: 'Selected seat is no longer available.',
    },
  );
}

export async function releaseSeatsOnServer(showId: string, sessionId: string): Promise<void> {
  await fetchJsonApi<{ released: boolean }>(
    `/api/shows/${encodeURIComponent(showId)}/hold`,
    {
      init: {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      },
      fallbackErrorMessage: 'Could not release held seats.',
    },
  );
}

export async function confirmBookingOnServer(payload: {
  showId: string;
  seatIds: string[];
  sessionId: string;
  userId: string;
  simulatedPaymentToken: string;
  paymentMethodLabel: string;
}): Promise<{ booking: Booking }> {
  return fetchJsonApi<{ booking: Booking }>('/api/bookings', {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    fallbackErrorMessage: 'Booking confirmation failed.',
  });
}

export async function cancelBookingOnServer(bookingId: string): Promise<{ booking: Booking }> {
  return fetchJsonApi<{ booking: Booking }>(
    `/api/bookings/${encodeURIComponent(bookingId)}/cancel`,
    {
      init: { method: 'POST' },
      fallbackErrorMessage: 'Could not cancel booking.',
    },
  );
}

export async function requestSeatAdvisor(payload: {
  showId: string;
  sessionId: string;
  preference: SeatAdvisorPreference;
  groupSize: number;
  customNote?: string;
}): Promise<SeatAdvisorResponse> {
  return fetchJsonApi<SeatAdvisorResponse>('/api/ai/seat-advisor', {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    fallbackErrorMessage: 'Seat Advisor could not evaluate seats.',
  });
}

export async function requestAiDiscovery(query: string): Promise<AiDiscoveryResponse> {
  return fetchJsonApi<AiDiscoveryResponse>('/api/ai/discover', {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    },
    fallbackErrorMessage: 'Discovery assistant encountered an error.',
  });
}

export async function analyzeAuditoriumSpecWithAi(payload: {
  description: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<AuditoriumPhotoAnalysisResult> {
  return fetchJsonApi<AuditoriumPhotoAnalysisResult>('/api/ai/analyze-auditorium', {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    fallbackErrorMessage: 'Could not analyze auditorium input.',
  });
}

export async function fetchIngestionStatus(): Promise<IngestionSnapshot> {
  return fetchJsonApi<IngestionSnapshot>('/api/admin/ingestion/status', {
    fallbackErrorMessage: 'Unable to load data ingestion status.',
  });
}

export async function triggerIngestionSync(): Promise<{
  snapshot: IngestionSnapshot;
  movies: Movie[];
  cinemas: Cinema[];
  auditoriums: AuditoriumSpec[];
  shows: Show[];
}> {
  return fetchJsonApi('/api/admin/ingestion/sync', {
    init: { method: 'POST' },
    fallbackErrorMessage: 'Manual sync failed.',
  });
}

export async function revalidateSeatsBeforeBooking(payload: {
  showId: string;
  seatIds: string[];
  sessionId: string;
}): Promise<import('../domain/types').SeatRevalidationResponse> {
  return fetchJsonApi(
    `/api/shows/${encodeURIComponent(payload.showId)}/revalidate`,
    {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seatIds: payload.seatIds, sessionId: payload.sessionId }),
      },
      fallbackErrorMessage: 'Unable to revalidate seat availability.',
    },
  );
}

export async function inspectProviderRecord(
  entityType: 'movie' | 'cinema' | 'show',
  entityId: string,
): Promise<Record<string, unknown>> {
  return fetchJsonApi(
    `/api/admin/records/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
    { fallbackErrorMessage: 'Could not inspect provider record.' },
  );
}

// ============================================================================
// District MCP Frontend Client Helpers (tokens remain exclusively on backend)
// ============================================================================

export async function fetchDistrictMcpStatus(): Promise<
  import('../server/districtMcp/types').DistrictMcpStatusSnapshot
> {
  return fetchJsonApi('/api/district-mcp/status', {
    fallbackErrorMessage: 'Unable to fetch cinema service status.',
  });
}

export async function connectDistrictMcp(): Promise<
  import('../server/districtMcp/types').DistrictMcpStatusSnapshot
> {
  const data = await fetchJsonApi<
    import('../server/districtMcp/types').DistrictMcpStatusSnapshot & {
      snapshot?: import('../server/districtMcp/types').DistrictMcpStatusSnapshot;
    }
  >('/api/district-mcp/connect', {
    init: { method: 'POST' },
    fallbackErrorMessage: 'Cinema service connection failed.',
    allowErrorPayload: true,
  });
  return data.snapshot ?? data;
}

export async function searchDistrictLocations(query: string): Promise<{
  places: import('../server/districtMcp/types').DistrictLocationCandidate[];
  retrievedAt: string;
  freshness: 'LIVE' | 'UNAVAILABLE';
  error?: string;
}> {
  return fetchJsonApi(`/api/district-mcp/locations?q=${encodeURIComponent(query)}`, {
    fallbackErrorMessage: 'Location lookup failed.',
  });
}

export async function discoverDistrictMovies(params: {
  city: string;
  locality?: string | null;
  lat?: number | null;
  lng?: number | null;
  precise?: boolean;
}): Promise<import('../server/districtMcp/types').DistrictDiscoveryResult> {
  const qs = new URLSearchParams({ city: params.city });
  if (params.locality) qs.set('locality', params.locality);
  if (typeof params.lat === 'number' && Number.isFinite(params.lat)) qs.set('lat', String(params.lat));
  if (typeof params.lng === 'number' && Number.isFinite(params.lng)) qs.set('lng', String(params.lng));
  if (params.precise) qs.set('precise', 'true');
  return fetchJsonApi(`/api/district-mcp/discover?${qs.toString()}`, {
    fallbackErrorMessage: 'Cinema listings are temporarily unavailable.',
  });
}

export async function fetchDistrictMovieDetails(params: {
  movieId: string;
  city: string;
  lat?: number | null;
  lng?: number | null;
}): Promise<{
  movie: import('../server/districtMcp/types').DistrictMovie | null;
  retrievedAt: string;
  freshness: 'LIVE' | 'UNAVAILABLE';
  error?: string;
}> {
  const qs = new URLSearchParams({ city: params.city });
  if (typeof params.lat === 'number' && Number.isFinite(params.lat)) qs.set('lat', String(params.lat));
  if (typeof params.lng === 'number' && Number.isFinite(params.lng)) qs.set('lng', String(params.lng));
  return fetchJsonApi(
    `/api/district-mcp/movies/${encodeURIComponent(params.movieId)}/details?${qs.toString()}`,
    { fallbackErrorMessage: 'Movie details are temporarily unavailable.' },
  );
}

export async function fetchDistrictMovieShowtimes(params: {
  movieId: string;
  city: string;
  locality?: string | null;
  date?: string;
  languageId?: string;
  cinemaName?: string;
  lat?: number | null;
  lng?: number | null;
  precise?: boolean;
}): Promise<import('../server/districtMcp/types').DistrictShowtimesResult> {
  const qs = new URLSearchParams({ city: params.city });
  if (params.locality) qs.set('locality', params.locality);
  if (params.date) qs.set('date', params.date);
  if (params.languageId) qs.set('languageId', params.languageId);
  if (params.cinemaName) qs.set('cinemaName', params.cinemaName);
  if (typeof params.lat === 'number' && Number.isFinite(params.lat)) qs.set('lat', String(params.lat));
  if (typeof params.lng === 'number' && Number.isFinite(params.lng)) qs.set('lng', String(params.lng));
  if (params.precise) qs.set('precise', 'true');
  return fetchJsonApi(
    `/api/district-mcp/movies/${encodeURIComponent(params.movieId)}/showtimes?${qs.toString()}`,
    { fallbackErrorMessage: 'Showtimes are temporarily unavailable.' },
  );
}

export async function fetchDistrictSeatAvailability(params: {
  cinemaId: string;
  sessionId: string;
}): Promise<import('../server/districtMcp/types').DistrictSeatMapResult> {
  const cleanCinemaId = params.cinemaId.trim();
  const cleanSessionId = params.sessionId.trim();
  if (!cleanCinemaId || !cleanSessionId) {
    throw new Error('Screening identifier is missing for this auditorium.');
  }
  return fetchJsonApi(
    `/api/district-mcp/shows/${encodeURIComponent(cleanCinemaId)}/${encodeURIComponent(cleanSessionId)}/seats`,
    { fallbackErrorMessage: 'Live seat availability is temporarily unavailable for this showtime.' },
  );
}

export async function searchDistrictMovies(params: {
  keyword: string;
  city: string;
  lat?: number | null;
  lng?: number | null;
  precise?: boolean;
}): Promise<{
  movies: import('../server/districtMcp/types').DistrictMovie[];
  cinemas: Array<{ districtCinemaId: string; name: string; imageUrl: string | null }>;
  retrievedAt: string;
  freshness: 'LIVE' | 'UNAVAILABLE';
  error?: string;
}> {
  const qs = new URLSearchParams({
    q: params.keyword,
    city: params.city,
  });
  if (typeof params.lat === 'number' && Number.isFinite(params.lat)) qs.set('lat', String(params.lat));
  if (typeof params.lng === 'number' && Number.isFinite(params.lng)) qs.set('lng', String(params.lng));
  if (params.precise) qs.set('precise', 'true');
  return fetchJsonApi(`/api/district-mcp/search?${qs.toString()}`, {
    fallbackErrorMessage: 'Movie search is temporarily unavailable.',
  });
}

export interface ClientImaxShowItem {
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
  movieId?: string;
  movieTitle?: string;
  moviePosterUrl?: string | null;
}

export interface ClientImaxSpotlightResult {
  city: string;
  retrievedAt: string;
  localImaxCount: number;
  movies: Array<{
    movie: import('../server/districtMcp/types').DistrictMovie;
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
    shows: ClientImaxShowItem[];
  }>;
  imaxCinemas: Array<{
    cinemaId: string;
    cinemaName: string;
    locality: string | null;
    formats: string[];
    minPrice: number | null;
    movies: string[];
    shows: Array<
      ClientImaxShowItem & {
        movieId: string;
        movieTitle: string;
        moviePosterUrl: string | null;
      }
    >;
  }>;
  emptyMessage: string;
}

export async function fetchImaxSpotlight(city: string): Promise<ClientImaxSpotlightResult> {
  return fetchJsonApi<ClientImaxSpotlightResult>(
    `/api/district-mcp/imax-spotlight?city=${encodeURIComponent(city)}`,
    { fallbackErrorMessage: 'IMAX listings are temporarily unavailable.' },
  );
}

export async function fetchTmdbEnrichment(params: {
  movieId?: string | null;
  title: string;
  year?: string | null;
  languages?: string[];
}): Promise<import('../server/tmdbEnrichment').TmdbEnrichmentResult> {
  const qs = new URLSearchParams({ title: params.title });
  if (params.movieId) qs.set('movieId', params.movieId);
  if (params.year) qs.set('year', params.year);
  if (params.languages && params.languages.length > 0) {
    qs.set('languages', params.languages.join(','));
  }
  return fetchJsonApi(`/api/tmdb/enrich?${qs.toString()}`, {
    fallbackErrorMessage: 'Supplementary film metadata unavailable.',
  });
}

// ============================================================================
// CineScope 2.0: Live City Cinemas, Nearby Places & Squad Collaborative Helpers
// ============================================================================

export interface CityCinemaShowSummary {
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
}

export interface CityCinemaVenue {
  cinemaId: string;
  cinemaName: string;
  locality: string | null;
  address: string | null;
  amenities: string[];
  formats: string[];
  screens: string[];
  movies: Array<{ movieId: string; title: string; posterUrl: string | null }>;
  minPrice: number | null;
  shows: CityCinemaShowSummary[];
}

export interface CityCinemasResponse {
  city: string;
  retrievedAt: string;
  freshness: 'LIVE' | 'EMPTY' | 'UNAVAILABLE';
  cinemas: CityCinemaVenue[];
}

export async function fetchCityCinemas(city: string): Promise<CityCinemasResponse> {
  return fetchJsonApi<CityCinemasResponse>(
    `/api/district-mcp/cinemas?city=${encodeURIComponent(city)}`,
    { fallbackErrorMessage: 'Could not load cinema venues right now.' },
  );
}

export async function fetchNearbyPlaces(params: {
  cinemaName: string;
  locality?: string | null;
  city: string;
}): Promise<import('../server/nearbyPlaces').NearbyPlacesResponse> {
  const qs = new URLSearchParams({
    cinemaName: params.cinemaName,
    city: params.city,
  });
  if (params.locality) qs.set('locality', params.locality);
  return fetchJsonApi(`/api/places/nearby?${qs.toString()}`, {
    fallbackErrorMessage: 'Nearby dining recommendations are unavailable right now.',
  });
}

export type ClientSquadSession = import('../server/squadStore').SquadSession;
export type ClientSquadParticipant = import('../server/squadStore').SquadParticipant;
export type ClientSquadShowtimeSuggestion = import('../server/squadStore').SquadShowtimeSuggestion;

export async function createSquadSessionApi(payload: {
  hostName: string;
  city: string;
  title?: string;
}): Promise<{ session: ClientSquadSession; participant: ClientSquadParticipant }> {
  return fetchJsonApi('/api/squad/sessions', {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    fallbackErrorMessage: 'Unable to create Squad session.',
  });
}

export async function fetchSquadSessionApi(
  code: string,
): Promise<{ session: ClientSquadSession }> {
  return fetchJsonApi(`/api/squad/sessions/${encodeURIComponent(code.trim().toUpperCase())}`, {
    fallbackErrorMessage: 'Squad session not found or expired.',
  });
}

export async function joinSquadSessionApi(
  code: string,
  participantName: string,
): Promise<{ session: ClientSquadSession; participant: ClientSquadParticipant }> {
  return fetchJsonApi(`/api/squad/sessions/${encodeURIComponent(code.trim().toUpperCase())}/join`, {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participantName }),
    },
    fallbackErrorMessage: 'Unable to join Squad session.',
  });
}

export async function suggestSquadMovieApi(
  code: string,
  payload: {
    participantId: string;
    movieId: string;
    title: string;
    posterUrl?: string | null;
    languages?: string[];
    genres?: string[];
  },
): Promise<{ session: ClientSquadSession }> {
  return fetchJsonApi(
    `/api/squad/sessions/${encodeURIComponent(code.trim().toUpperCase())}/movies`,
    {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      fallbackErrorMessage: 'Unable to add movie to Squad.',
    },
  );
}

export async function voteSquadMovieApi(
  code: string,
  participantId: string,
  movieId: string,
): Promise<{ session: ClientSquadSession }> {
  return fetchJsonApi(
    `/api/squad/sessions/${encodeURIComponent(code.trim().toUpperCase())}/movies/vote`,
    {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId, movieId }),
      },
      fallbackErrorMessage: 'Unable to record vote.',
    },
  );
}

export async function suggestSquadShowtimeApi(
  code: string,
  participantId: string,
  showtime: Omit<ClientSquadShowtimeSuggestion, 'suggestedBy' | 'votes'>,
): Promise<{ session: ClientSquadSession }> {
  return fetchJsonApi(
    `/api/squad/sessions/${encodeURIComponent(code.trim().toUpperCase())}/showtimes`,
    {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId, showtime }),
      },
      fallbackErrorMessage: 'Unable to add showtime to Squad.',
    },
  );
}

export async function voteSquadShowtimeApi(
  code: string,
  participantId: string,
  showtimeId: string,
): Promise<{ session: ClientSquadSession }> {
  return fetchJsonApi(
    `/api/squad/sessions/${encodeURIComponent(code.trim().toUpperCase())}/showtimes/vote`,
    {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId, showtimeId }),
      },
      fallbackErrorMessage: 'Unable to record showtime vote.',
    },
  );
}
