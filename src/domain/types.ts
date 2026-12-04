export type ReconstructionConfidence =
  | 'VERIFIED'
  | 'HIGH_CONFIDENCE'
  | 'ESTIMATED'
  | 'TEMPLATE';

export type DataState = 'LIVE' | 'CACHED' | 'SAMPLE' | 'ESTIMATED' | 'UNAVAILABLE';

export type ProviderConnectionState =
  | 'LIVE'
  | 'CACHED'
  | 'AWAITING_CREDENTIALS'
  | 'AWAITING_AUTHORISATION'
  | 'DEGRADED'
  | 'SAMPLE_FALLBACK';

export type SeatCategory = 'CLASSIC' | 'PRIME' | 'RECLINER' | 'ACCESSIBLE';

export type SeatStatus =
  | 'AVAILABLE'
  | 'SELECTED'
  | 'OCCUPIED'
  | 'RESTRICTED'
  | 'HELD';

export type ScreenFormat =
  | 'IMAX 2D'
  | 'IMAX 3D'
  | 'Dolby Atmos'
  | 'Dolby Cinema'
  | '4DX'
  | 'ScreenX'
  | '3D'
  | '2D Standard';

export type AudioTechnology =
  | 'Dolby Atmos'
  | 'Dolby Digital 7.1'
  | 'IMAX 12-Channel'
  | 'DTS:X'
  | 'Dolby 5.1';

export type CityName =
  | 'Mumbai'
  | 'Delhi NCR'
  | 'Bengaluru'
  | 'Chennai'
  | 'Hyderabad'
  | 'Pune'
  | 'Kolkata'
  | 'Ahmedabad'
  | 'Kochi'
  | 'Coimbatore'
  | 'Jaipur'
  | 'Lucknow'
  | 'Chandigarh'
  | 'Indore'
  | 'Visakhapatnam';

export type NavigationTab = 'home' | 'explore' | 'bookings' | 'favourites' | 'profile';

export type BookingStatus = 'UPCOMING' | 'PAST' | 'CANCELLED';

export type PaymentStatus = 'SIMULATED_PAID' | 'PENDING' | 'REFUNDED' | 'FAILED';

export type SeatAdvisorPreference =
  | 'best_overall'
  | 'centre'
  | 'farther_from_screen'
  | 'best_angle'
  | 'group_seating'
  | 'premium';

export type TimeOfDaySlot = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';

export type PriceRangePreset =
  | 'UNDER_200'
  | '200_350'
  | '350_500'
  | '500_750'
  | 'ABOVE_750';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  isGuest: boolean;
  preferredCity: CityName;
  preferredLanguage: string;
  notificationsEnabled: boolean;
  bookingReminders: boolean;
  theme: 'dark' | 'light';
}

export interface CastMember {
  name: string;
  role: string;
}

export interface CrewMember {
  name: string;
  department: string;
}

export type ProviderId = 'bms' | 'district' | 'tmdb' | 'test_fixture';

export type GeometryClassification =
  | 'VERIFIED_PHYSICAL'
  | 'PROVIDER_SEAT_MAP'
  | 'ESTIMATED_RECONSTRUCTION'
  | 'ILLUSTRATIVE_TEMPLATE';

export interface ProviderRecordRef {
  provider: ProviderId;
  externalId: string;
  sourceUrl?: string;
  price?: number;
  availabilityLabel?: string;
  lastSyncedAt: string;
}

export interface ScreeningDiscrepancy {
  field: 'price' | 'startTime' | 'format' | 'availability';
  bmsValue?: string | number;
  districtValue?: string | number;
  note: string;
}

export interface Movie {
  id: string;
  title: string;
  tagline: string;
  description: string;
  poster: string;
  backdrop: string;
  genres: string[];
  durationMinutes: number;
  certification: 'U' | 'UA 13+' | 'UA 16+' | 'A';
  originalLanguage?: string;
  languages: string[];
  formats: ScreenFormat[];
  releaseDate: string;
  isNewRelease?: boolean;
  rating: number;
  ratingSource?: string;
  votesCount: string;
  director?: string;
  status: 'NOW_SHOWING' | 'COMING_SOON';
  trending?: boolean;
  recommended?: boolean;
  featured?: boolean;
  trailerDuration: string;
  trailerCaption: string;
  trailerUrl?: string | null;
  cast: CastMember[];
  crew: CrewMember[];
  sourceProvider?: 'tmdb' | 'bookmyshow_partner' | 'district_partner' | 'sample_catalog';
  sourceId?: string;
  providerRecords?: ProviderRecordRef[];
  retrievedAt?: string;
  dataState?: DataState;
}

export interface AudioSystemSpec {
  audioTechnology: AudioTechnology;
  channelConfiguration: string | null;
  verifiedSpeakerCount: number | null;
  speakerCountVerified: boolean;
  frontSpeakers: string | null;
  surroundSpeakers: string | null;
  overheadSpeakers: string | null;
  subwooferConfig: string | null;
  acousticNotes: string;
}

export interface Cinema {
  id: string;
  name: string;
  chain: string;
  city: CityName;
  locality: string;
  address: string;
  distanceKm: number;
  coordinates: { lat: number; lng: number };
  rating: number;
  photo: string;
  amenities: string[];
  formats: ScreenFormat[];
  auditoriumIds: string[];
  screenCount?: number;
  dataSourceLabel: string;
  sourceProvider?: 'bookmyshow_partner' | 'district_partner' | 'google_places' | 'sample_catalog';
  sourceId?: string;
  providerMappings?: {
    bmsCinemaId?: string;
    districtCinemaId?: string;
  };
  providerRecords?: ProviderRecordRef[];
  retrievedAt?: string;
  dataState?: DataState;
}

export interface AuditoriumSpec {
  id: string;
  cinemaId: string;
  screenNumber: number;
  name: string;
  format: ScreenFormat;
  projectionSystem: string;
  screenCurvature?: 'Flat' | 'Gently Curved' | 'Deep Curved IMAX';
  audioSpec: AudioSystemSpec;
  rows: number;
  seatsPerRow: number;
  screenWidth: number;
  screenHeight: number;
  screenElevation: number;
  screenZ: number;
  firstRowZ: number;
  rowSpacing: number;
  seatSpacing: number;
  floorSlopeDeg: number;
  aisleAfterColumns: number[];
  reclinerRowsFromBack: number;
  primeRowStart: number;
  accessibleSeatCoords: Array<{ rowIndex: number; seatNumber: number }>;
  reconstructionConfidence: ReconstructionConfidence;
  geometryClassification?: GeometryClassification;
  reconstructionSource: string;
  lastVerifiedDate: string;
  modelReference: string;
  providerMappings?: {
    bmsScreenId?: string;
    districtScreenId?: string;
  };
  dataState?: DataState;
}

export interface Seat3D {
  id: string;
  auditoriumId: string;
  row: string;
  rowIndex: number;
  number: number;
  x: number;
  y: number;
  z: number;
  category: SeatCategory;
  priceMultiplier: number;
  price: number;
  status: SeatStatus;
  heldUntil?: number;
  heldBySession?: string;
}

export interface SeatCategorySection {
  category: SeatCategory;
  label: string;
  rowStart: string;
  rowEnd: string;
  rowRangeText: string;
  seatIds: string[];
  seatCount: number;
  availableCount: number;
  minPrice: number;
  maxPrice: number;
  anchor3D: { x: number; y: number; z: number };
}

export interface AuditoriumDimensions {
  width: number;
  depth: number;
  ceilingHeight: number;
  stageDepth: number;
  stageHeight: number;
  screenCenterY: number;
}

export interface ReconstructedAuditoriumModel {
  spec: AuditoriumSpec;
  dimensions: AuditoriumDimensions;
  seats: Seat3D[];
  walkways: Array<{ x: number; width: number; zStart: number; zEnd: number }>;
  generatedAt: string;
  cacheKey: string;
}

export interface Show {
  id: string;
  movieId: string;
  cinemaId: string;
  auditoriumId: string;
  date: string;
  startTime: string;
  language: string;
  isDubbed?: boolean;
  format: ScreenFormat;
  basePrice: number;
  availabilityLabel: 'Available' | 'Filling Fast' | 'Almost Full' | 'Sold Out' | 'Cancelled';
  status?: 'ACTIVE' | 'CANCELLED' | 'RESCHEDULED';
  initialOccupiedSeats: string[];
  sourceProvider?: 'bookmyshow_partner' | 'district_partner' | 'sample_catalog';
  providerSources?: ProviderId[];
  sourceId?: string;
  providerRecords?: ProviderRecordRef[];
  discrepancies?: ScreeningDiscrepancy[];
  bookingLinks?: {
    bms?: string;
    district?: string;
  };
  retrievedAt?: string;
  lastCheckedAt?: string;
  dataState?: DataState;
}

export interface SeatViewMetrics {
  seatId: string;
  row: string;
  number: number;
  category: SeatCategory;
  eyePosition: { x: number; y: number; z: number };
  screenTarget: { x: number; y: number; z: number };
  distanceMeters: number;
  horizontalAngleDeg: number;
  verticalAngleDeg: number;
  fieldOfViewCoverageDeg: number;
  qualityScore: number;
  qualityLabel: string;
  perspectiveSummary: string;
  isEstimatedView: boolean;
}

export interface PriceBreakdown {
  ticketSubtotal: number;
  convenienceFee: number;
  gstAmount: number;
  totalAmount: number;
  seatCount: number;
}

export interface Booking {
  id: string;
  bookingReference: string;
  userId: string;
  showId: string;
  movieId: string;
  movieTitle: string;
  moviePoster: string;
  cinemaId: string;
  cinemaName: string;
  cinemaLocality: string;
  auditoriumName: string;
  date: string;
  startTime: string;
  language: string;
  format: ScreenFormat;
  seatIds: string[];
  seatCategories: Record<string, SeatCategory>;
  priceBreakdown: PriceBreakdown;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethodLabel: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface SeatRecommendationCandidate {
  seatIds: string[];
  averageScore: number;
  distanceMeters: number;
  horizontalAngleDeg: number;
  verticalAngleDeg: number;
  totalPrice: number;
  category: SeatCategory;
  deterministicReason: string;
}

export interface SeatAdvisorResponse {
  preference: SeatAdvisorPreference;
  groupSize: number;
  recommendedSeatIds: string[];
  alternateGroups: SeatRecommendationCandidate[];
  explanation: string;
  mode: 'gemini' | 'demonstration';
  groundingNote: string;
}

export interface AiDiscoveryResponse {
  query: string;
  matchedMovieIds: string[];
  matchedCinemaIds: string[];
  summary: string;
  mode: 'gemini' | 'demonstration';
}

export interface ProviderStatusRecord {
  id: 'tmdb' | 'bookmyshow_partner' | 'district_partner' | 'venue_specs';
  name: string;
  role: string;
  connectionState: ProviderConnectionState;
  dataState: DataState;
  commercialAccessType: string;
  updateMechanism:
    | 'WEBHOOK_AND_POLLING'
    | 'INCREMENTAL_POLLING'
    | 'SCHEDULED_POLLING'
    | 'MANUAL_AND_POLLING';
  supportedCities: CityName[];
  attributionNotice?: string;
  lastSyncAt: string | null;
  lastAttemptedSyncAt: string | null;
  freshnessSeconds: number | null;
  recordsFetched: {
    movies: number;
    cinemas: number;
    auditoriums: number;
    shows: number;
    seatMaps: number;
  };
  failedRequests: number;
  missingFields: string[];
  lastError: string | null;
  authFailure: string | null;
  rateLimitStatus: string;
  requiredEnvVars: string[];
  integrationChecklist: string[];
}

export interface CityCoverageEntry {
  city: CityName;
  bmsState: DataState;
  districtState: DataState;
  effectiveDataState: DataState;
  moviesCount: number;
  cinemasCount: number;
  showsCount: number;
  tamilShowsCount: number;
}

export interface IngestionSnapshot {
  overallDataState: DataState;
  fixtureModeActive: boolean;
  lastSyncAt: string;
  lastCheckedAt: string;
  nextScheduledSyncAt: string;
  refreshIntervalMs: number;
  syncRunCount: number;
  totals: {
    citiesSupported: number;
    citiesWithVenues: number;
    movies: number;
    liveMovies: number;
    cinemas: number;
    auditoriums: number;
    shows: number;
    cancelledShows: number;
    deduplicatedRecords: number;
    discrepancyCount: number;
  };
  cityCoverage: CityCoverageEntry[];
  providers: ProviderStatusRecord[];
  tmdbAttributionActive: boolean;
}

export interface SeatRevalidationResponse {
  showId: string;
  available: boolean;
  showStatus: 'ACTIVE' | 'CANCELLED' | 'RESCHEDULED';
  unavailableSeatIds: string[];
  updatedBasePrice: number;
  priceChanged: boolean;
  revalidationSource: 'bms_partner' | 'district_partner' | 'test_fixture';
  dataState: DataState;
  verifiedAt: string;
  message: string;
}

export interface DiscoveryFilterCriteria {
  query: string;
  city: CityName | 'ALL';
  date: string | 'ALL'; // ISO date or 'ALL'
  timeSlots: TimeOfDaySlot[];
  customStartHour?: number | null; // 0-23
  customEndHour?: number | null; // 0-23
  languages: string[];
  formats: ScreenFormat[];
  audioTechnologies: AudioTechnology[];
  pricePreset: PriceRangePreset | null;
  customMinPrice?: number | null;
  customMaxPrice?: number | null;
  cinemaId: string | 'ALL';
  minCinemaRating?: number | null;
  maxDistanceKm?: number | null;
  amenity: string | 'ALL';
  screenNumber?: number | null;
}
