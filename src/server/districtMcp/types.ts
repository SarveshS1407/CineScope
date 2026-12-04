export type DistrictMcpConnectionStatus =
  | 'NOT_CONFIGURED'
  | 'CONNECTING'
  | 'CONNECTED_PERSONAL_USE'
  | 'ACCESS_PENDING'
  | 'PRODUCTION_AUTHORISED'
  | 'FAILED'
  | 'TEMPORARILY_UNAVAILABLE';

export type DistrictDataFreshness = 'LIVE' | 'CACHED' | 'UNAVAILABLE';

export type DistrictAvailabilityState =
  | 'AVAILABLE'
  | 'LIMITED'
  | 'FAST_FILLING'
  | 'SOLD_OUT'
  | 'UNAVAILABLE';

export interface DiscoveredMcpTool {
  name: string;
  description: string;
  requiredArgs: string[];
  inputProperties: string[];
  inputSchema?: Record<string, unknown>;
}

export interface DiscoveredDistrictOperation {
  operation: string;
  kind: 'endpoint' | 'recipe';
  callWith: string;
  description: string;
  requiredArgs: string[];
  inputProperties: string[];
  inputSchema?: Record<string, unknown>;
  requiresUserLogin: boolean;
  requiresCommercialApproval: boolean;
}

export interface DistrictCapabilityEntry {
  capability:
    | 'movie_discovery'
    | 'movie_search'
    | 'movie_details'
    | 'cinema_discovery'
    | 'showtimes'
    | 'seat_availability'
    | 'seat_selection'
    | 'seat_holds'
    | 'pricing'
    | 'booking'
    | 'payment'
    | 'cancellation'
    | 'location_resolution';
  label: string;
  supportedByServer: boolean;
  availableInGuestMode: boolean;
  enabledInCineScope: boolean;
  mappedOperation: string | null;
  mappedTool: string | null;
  requiresUserSignIn: boolean;
  requiresExplicitConfirmation: boolean;
  requiresDistrictApproval: boolean;
  notes: string;
}

export interface DistrictOAuthMetadata {
  resource?: string;
  authorizationServers?: string[];
  issuer?: string;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  registrationEndpoint?: string;
  revocationEndpoint?: string;
  grantTypesSupported?: string[];
  scopesSupported?: string[];
  codeChallengeMethodsSupported?: string[];
  bearerMethodsSupported?: string[];
}

export interface DistrictMcpStatusSnapshot {
  endpoint: string;
  status: DistrictMcpConnectionStatus;
  reachable: boolean;
  protocolVersion: string | null;
  serverName: string | null;
  serverVersion: string | null;
  authMethod: string;
  guestAccessWorks: boolean;
  userSignInAuthenticated: boolean;
  productionBookingEnabled: boolean;
  oauthMetadata: DistrictOAuthMetadata | null;
  discoveredTools: DiscoveredMcpTool[];
  discoveredOperations: DiscoveredDistrictOperation[];
  capabilityMatrix: DistrictCapabilityEntry[];
  lastConnectedAt: string | null;
  lastError: string | null;
  tokenExpiresAt: string | null;
  accessRestrictionNotice: string;
}

export interface DistrictLocationCandidate {
  name: string;
  address: string;
  type: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
  googlePlaceId?: string;
}

export interface DistrictMovie {
  districtMovieId: string;
  title: string;
  description: string;
  posterUrl: string | null;
  listingUrl: string | null;
  genres: string[];
  languages: string[];
  originalLanguage?: string | null;
  certification: string | null;
  durationText: string | null;
  releaseDate: string | null;
  status: 'NOW_SHOWING' | 'COMING_SOON' | 'UNKNOWN';
  bookableCinemasCount: number | null;
  cast: Array<{ name: string; role?: string }>;
  sourceProvider: 'district_mcp';
  retrievedAt: string;
  freshness: DistrictDataFreshness;
  tmdbCrossReferenceKey: string;
}

export interface DistrictShowtime {
  districtShowId: string;
  districtMovieId: string;
  districtCinemaId: string;
  cinemaName: string;
  cinemaAddress: string | null;
  cinemaLocality: string | null;
  distanceKm: number | null;
  distanceVerified: boolean;
  date: string;
  startTimeIso: string;
  startTime24: string;
  startTime12: string;
  language: string;
  format: string;
  audioFormat: string | null;
  auditoriumName: string;
  physicalScreenNumber: string | null;
  premiumLabel: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  availableSeats: number | null;
  availabilityState: DistrictAvailabilityState;
  availabilityReason: string;
  sourceProvider: 'district_mcp';
  retrievedAt: string;
  freshness: DistrictDataFreshness;
}

export interface DistrictCinema {
  districtCinemaId: string;
  name: string;
  address: string | null;
  locality: string | null;
  distanceKm: number | null;
  distanceVerified: boolean;
  amenities: string[];
  languages: string[];
  formats: string[];
  shows: DistrictShowtime[];
  sourceProvider: 'district_mcp';
  retrievedAt: string;
  freshness: DistrictDataFreshness;
}

export interface DistrictSeatArea {
  areaCode: string;
  areaNum: string;
  name: string;
  price: number;
  ticketType: string;
  availableCount: number;
  totalCount: number;
}

export interface DistrictSeatGroupMember {
  areaNum: string;
  gridRowId: string;
  gridSeatNumber: string;
}

export interface DistrictSeatItem {
  label: string;
  row: string;
  number: string;
  areaCode: string;
  areaNum: string;
  gridRowId: string;
  gridSeatNumber: string;
  status: 'available' | 'occupied' | 'unavailable';
  rawStatus?: string;
  accessibleRole?: 'wheelchair' | 'wheelchair_companion' | null;
  isBestSeat?: boolean;
}

export interface DistrictSeatMapResult {
  districtCinemaId: string;
  districtShowId: string;
  tempTransId: string | null;
  movieTitle: string | null;
  cinemaName: string | null;
  screenName: string | null;
  language: string | null;
  format: string | null;
  showDateTimeIso: string | null;
  freeSeating: boolean;
  maxTickets: number | null;
  areas: DistrictSeatArea[];
  availableSeatsCount: number | null;
  totalSeatsCount: number | null;
  availabilityState: DistrictAvailabilityState;
  seats: DistrictSeatItem[];
  seatGroups?: DistrictSeatGroupMember[][];
  seatStatusLegend?: Record<string, string> | null;
  sourceProvider: 'district_mcp';
  retrievedAt: string;
  freshness: DistrictDataFreshness;
  error?: string;
}

export interface DistrictDiscoveryResult {
  locationLabel: string;
  city: string;
  locality: string | null;
  coordinatesUsed: { lat: number; lng: number } | null;
  locationMode: 'PRECISE_DEVICE' | 'MANUAL_LOCALITY' | 'SELECTED_CITY';
  nearbyVerified: boolean;
  queryDateIst: string;
  movies: DistrictMovie[];
  sourceProvider: 'district_mcp';
  retrievedAt: string;
  freshness: DistrictDataFreshness;
  status: DistrictMcpConnectionStatus;
  error?: string;
}

export interface DistrictShowtimesResult {
  districtMovieId: string;
  movieTitle: string | null;
  movieCertification: string | null;
  movieDuration: string | null;
  dateServed: string;
  availableDates: string[];
  availableLanguages: Array<{ id: string; name: string; selected?: boolean }>;
  cinemas: DistrictCinema[];
  totalCinemas: number;
  locationLabel: string;
  nearbyVerified: boolean;
  sourceProvider: 'district_mcp';
  retrievedAt: string;
  freshness: DistrictDataFreshness;
  status: DistrictMcpConnectionStatus;
  error?: string;
}
