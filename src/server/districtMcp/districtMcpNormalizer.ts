import type {
  DistrictAvailabilityState,
  DistrictCinema,
  DistrictDataFreshness,
  DistrictLocationCandidate,
  DistrictMovie,
  DistrictSeatArea,
  DistrictSeatItem,
  DistrictSeatMapResult,
  DistrictShowtime,
  DistrictShowtimesResult,
  DistrictMcpConnectionStatus,
} from './types';

/**
 * Formats an India Standard Time (Asia/Kolkata) YYYY-MM-DD date string from a Date.
 */
export function getCurrentIstDate(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Computes a deterministic cross-reference key for matching movies across District and TMDB
 * without blindly overwriting either provider's authoritative fields.
 */
export function buildMovieCrossReferenceKey(title: string, releaseDate?: string | null): string {
  const normalizedTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const year = releaseDate && /^\d{4}/.test(releaseDate) ? releaseDate.slice(0, 4) : '';
  return year ? `${normalizedTitle}::${year}` : normalizedTitle;
}

/**
 * Derives an honest availability state strictly from verified seat counts.
 * Never returns AVAILABLE when seat inventory is null/undefined/unverified.
 */
export function deriveDistrictAvailabilityFromInventory(
  availableSeats: number | null | undefined,
  totalSeats?: number | null,
): { state: DistrictAvailabilityState; reason: string } {
  if (typeof availableSeats !== 'number' || !Number.isFinite(availableSeats)) {
    return {
      state: 'UNAVAILABLE',
      reason: 'Seat inventory count not returned by District',
    };
  }
  if (availableSeats <= 0) {
    return {
      state: 'SOLD_OUT',
      reason: '0 seats remaining in verified District inventory',
    };
  }
  const ratio =
    typeof totalSeats === 'number' && totalSeats > 0 ? availableSeats / totalSeats : null;

  if (availableSeats <= 15 || (ratio !== null && ratio <= 0.12)) {
    return {
      state: 'LIMITED',
      reason: `Only ${availableSeats} seats remaining (verified District inventory)`,
    };
  }
  if (availableSeats <= 40 || (ratio !== null && ratio <= 0.3)) {
    return {
      state: 'FAST_FILLING',
      reason: `${availableSeats} seats remaining — filling fast (verified District inventory)`,
    };
  }
  return {
    state: 'AVAILABLE',
    reason: `${availableSeats} seats available (verified District inventory)`,
  };
}

/**
 * Extracts physical screen number and audio technology cleanly from a District screen/cinema label
 * WITHOUT conflating screen number with projection format or audio format.
 */
export function parseScreenAndAudioAttributes(
  screenLabel: string | null | undefined,
  cinemaName: string | null | undefined,
): {
  physicalScreenNumber: string | null;
  auditoriumName: string;
  audioFormat: string | null;
  amenities: string[];
} {
  const rawScreen = (screenLabel ?? '').trim();
  const combined = `${rawScreen} ${cinemaName ?? ''}`.trim();

  // Physical screen / audi number detection (only when explicitly stated)
  const screenMatch = rawScreen.match(/\b(?:AUDI(?:TORIUM)?|SCREEN|SCR)\s*#?\s*([A-Z0-9]{1,3})\b/i);
  const physicalScreenNumber = screenMatch ? `Screen ${screenMatch[1].toUpperCase()}` : null;

  // Audio format detection (only when explicitly mentioned by District)
  let audioFormat: string | null = null;
  if (/dolby\s*atmos/i.test(combined)) audioFormat = 'Dolby Atmos';
  else if (/dts\s*:?\s*x/i.test(combined)) audioFormat = 'DTS:X';
  else if (/dolby\s*7\.1/i.test(combined)) audioFormat = 'Dolby 7.1';
  else if (/dolby\s*audio|dolby\s*digital/i.test(combined)) audioFormat = 'Dolby Audio';
  else if (/imax\s*12|imax/i.test(rawScreen)) audioFormat = 'IMAX Sound';

  // Verified amenities mentioned explicitly in cinema/screen naming
  const amenities: string[] = [];
  if (/rgb\s*laser|laser/i.test(combined)) amenities.push('RGB Laser');
  if (/4k/i.test(combined)) amenities.push('4K Projection');
  if (/recliner|luxe|insignia|gold\s*class/i.test(combined)) amenities.push('Recliners');
  if (/couple\s*sofa/i.test(combined)) amenities.push('Couple Sofa');
  if (/dolby\s*atmos/i.test(combined)) amenities.push('Dolby Atmos');

  return {
    physicalScreenNumber,
    auditoriumName: rawScreen || 'Auditorium (name not provided)',
    audioFormat,
    amenities,
  };
}

/**
 * Formats an ISO-8601 timestamp (e.g. "2026-11-21T22:35:00+05:30") into IST 24h ("22:35") and 12h ("10:35 PM").
 */
export function formatIstShowtime(isoString: string): {
  date: string;
  time24: string;
  time12: string;
} {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { date: getCurrentIstDate(), time24: '00:00', time12: '12:00 AM' };
  }
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);

  const time24 = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);

  const time12 = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);

  return { date, time24, time12 };
}

function extractLocalityFromAddress(address: string | null | undefined, cinemaName: string): string | null {
  if (address) {
    const parts = address
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    // Indian addresses typically end with "... Locality, City, State Pin, India"
    if (parts.length >= 4) {
      return parts[parts.length - 4] || parts[0];
    }
    if (parts.length >= 2) {
      return parts[0];
    }
  }
  const nameParts = cinemaName.split(',').map((p) => p.trim());
  if (nameParts.length >= 2) return nameParts[1];
  return null;
}

function normalizeEpochOrIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  if (/^\d{9,13}$/.test(str)) {
    const num = Number(str);
    const ms = str.length <= 10 ? num * 1000 : num;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return getCurrentIstDate(d);
  }
  return null;
}

export function normalizeLocationSearchResponse(raw: unknown): DistrictLocationCandidate[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;
  const places = Array.isArray(obj.places)
    ? obj.places
    : Array.isArray(obj.results)
      ? obj.results
      : Array.isArray(obj.cities)
        ? obj.cities
        : [];

  const out: DistrictLocationCandidate[] = [];
  for (const p of places) {
    if (!p || typeof p !== 'object') continue;
    const item = p as Record<string, unknown>;
    const lat = typeof item.lat === 'number' ? item.lat : Number(item.lat);
    const lng = typeof item.lng === 'number' ? item.lng : Number(item.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;
    out.push({
      name: String(item.name ?? item.title ?? 'Unknown Place'),
      address: String(item.address ?? item.subtitle ?? item.name ?? ''),
      type: String(item.type ?? 'place'),
      lat,
      lng,
      distanceKm:
        typeof item.distance_km === 'number' && Number.isFinite(item.distance_km)
          ? item.distance_km
          : null,
      googlePlaceId: typeof item.google_place_id === 'string' ? item.google_place_id : undefined,
    });
  }
  return out;
}

export function normalizeDiscoveryMovies(
  raw: unknown,
  retrievedAt: string,
  freshness: DistrictDataFreshness,
): DistrictMovie[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;
  const rails = Array.isArray(obj.rails)
    ? obj.rails
    : Array.isArray(obj.sections)
      ? obj.sections
      : Array.isArray(obj.results)
        ? [{ items: obj.results }]
        : [];

  const seenIds = new Set<string>();
  const movies: DistrictMovie[] = [];

  for (const rail of rails) {
    if (!rail || typeof rail !== 'object') continue;
    const railObj = rail as Record<string, unknown>;
    const railTitle = String(railObj.title ?? '').toLowerCase();
    const isComingSoonRail = /coming\s*soon|upcoming/i.test(railTitle);
    const items = Array.isArray(railObj.items) ? railObj.items : [];

    for (const entry of items) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      const type = String(item.type ?? '').toLowerCase();
      if (type && type !== 'movie') continue;
      const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : '';
      const title = String(item.name ?? item.title ?? '').trim();
      if (!id || !title || seenIds.has(id)) continue;
      seenIds.add(id);

      const releaseDate = normalizeEpochOrIsoDate(item.release_date ?? item.date);
      const rawStatus = String(item.status ?? '').toLowerCase();
      const status: DistrictMovie['status'] =
        rawStatus === 'now_showing'
          ? 'NOW_SHOWING'
          : rawStatus === 'coming_soon' || isComingSoonRail
            ? 'COMING_SOON'
            : 'NOW_SHOWING';

      const languages = Array.isArray(item.languages)
        ? item.languages.map((l) => String(l)).filter(Boolean)
        : [];
      const genres = Array.isArray(item.tags)
        ? item.tags.map((g) => String(g)).filter(Boolean)
        : Array.isArray(item.genres)
          ? item.genres.map((g) => String(g)).filter(Boolean)
          : [];

      const posterUrl =
        typeof item.image === 'string' && item.image.startsWith('http')
          ? item.image
          : typeof item.poster === 'string' && item.poster.startsWith('http')
            ? item.poster
            : null;
      const listingUrl =
        typeof item.url === 'string' && item.url.startsWith('http') ? item.url : null;

      const explicitOriginalLang =
        typeof item.original_language === 'string' && item.original_language.trim()
          ? item.original_language.trim()
          : typeof item.originalLanguage === 'string' && item.originalLanguage.trim()
            ? item.originalLanguage.trim()
            : null;

      movies.push({
        districtMovieId: id,
        title,
        description: String(item.description ?? item.synopsis ?? ''),
        posterUrl,
        listingUrl,
        genres,
        languages,
        originalLanguage: explicitOriginalLang,
        certification: typeof item.certification === 'string' ? item.certification : null,
        durationText: typeof item.duration === 'string' ? item.duration : null,
        releaseDate,
        status,
        bookableCinemasCount:
          typeof item.bookable_cinemas === 'number' ? item.bookable_cinemas : null,
        cast: Array.isArray(item.cast)
          ? item.cast
              .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
              .map((c) => ({
                name: String(c.name ?? ''),
                role: typeof c.role === 'string' ? c.role : undefined,
              }))
              .filter((c) => c.name)
          : [],
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness,
        tmdbCrossReferenceKey: buildMovieCrossReferenceKey(title, releaseDate),
      });
    }
  }

  return movies;
}

export interface DistrictSearchCinemaHit {
  districtCinemaId: string;
  name: string;
  imageUrl: string | null;
}

/**
 * Normalizes District's `consumer.search` payload, extracting both movie and cinema hits
 * from `results` (and movie hits from `other_tab_results` if District routed them there).
 */
export function normalizeSearchResponse(
  raw: unknown,
  retrievedAt: string,
  freshness: DistrictDataFreshness,
): { movies: DistrictMovie[]; cinemas: DistrictSearchCinemaHit[] } {
  if (!raw || typeof raw !== 'object') return { movies: [], cinemas: [] };
  const obj = raw as Record<string, unknown>;
  const combined: unknown[] = [
    ...(Array.isArray(obj.results) ? obj.results : []),
    ...(Array.isArray(obj.other_tab_results) ? obj.other_tab_results : []),
  ];

  const movieItems = combined.filter(
    (entry) =>
      Boolean(entry && typeof entry === 'object') &&
      String((entry as Record<string, unknown>).type ?? '').toLowerCase() === 'movie',
  );
  const movies = normalizeDiscoveryMovies({ results: movieItems }, retrievedAt, freshness);

  const seenCinemas = new Set<string>();
  const cinemas: DistrictSearchCinemaHit[] = [];
  for (const entry of combined) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (String(item.type ?? '').toLowerCase() !== 'cinema') continue;
    const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : '';
    const name = String(item.name ?? item.title ?? '').trim();
    if (!id || !name || seenCinemas.has(id)) continue;
    seenCinemas.add(id);
    cinemas.push({
      districtCinemaId: id,
      name,
      imageUrl:
        typeof item.image === 'string' && item.image.startsWith('http') ? item.image : null,
    });
  }

  return { movies, cinemas };
}

export function normalizeMovieDetailsResponse(
  raw: unknown,
  retrievedAt: string,
  freshness: DistrictDataFreshness,
): DistrictMovie | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : '';
  const title = String(item.name ?? item.title ?? '').trim();
  if (!id || !title) return null;

  const releaseDate = normalizeEpochOrIsoDate(item.release_date ?? item.date);
  const rawStatus = String(item.status ?? '').toLowerCase();

  return {
    districtMovieId: id,
    title,
    description: String(item.synopsis ?? item.description ?? ''),
    posterUrl:
      typeof item.image === 'string' && item.image.startsWith('http')
        ? item.image
        : typeof item.poster === 'string' && item.poster.startsWith('http')
          ? item.poster
          : null,
    listingUrl: typeof item.url === 'string' && item.url.startsWith('http') ? item.url : null,
    genres: Array.isArray(item.genres) ? item.genres.map(String) : [],
    languages: Array.isArray(item.languages) ? item.languages.map(String) : [],
    certification: typeof item.certification === 'string' ? item.certification : null,
    durationText: typeof item.duration === 'string' ? item.duration : null,
    releaseDate,
    status:
      rawStatus === 'now_showing'
        ? 'NOW_SHOWING'
        : rawStatus === 'coming_soon'
          ? 'COMING_SOON'
          : 'UNKNOWN',
    bookableCinemasCount:
      typeof item.bookable_cinemas === 'number' ? item.bookable_cinemas : null,
    cast: Array.isArray(item.cast)
      ? item.cast
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c) => ({
            name: String(c.name ?? ''),
            role: typeof c.role === 'string' ? c.role : undefined,
          }))
          .filter((c) => c.name)
      : [],
    sourceProvider: 'district_mcp',
    retrievedAt,
    freshness,
    tmdbCrossReferenceKey: buildMovieCrossReferenceKey(title, releaseDate),
  };
}

export function normalizeMovieShowtimesResponse(params: {
  raw: unknown;
  districtMovieId: string;
  locationLabel: string;
  nearbyVerified: boolean;
  retrievedAt: string;
  freshness: DistrictDataFreshness;
  status: DistrictMcpConnectionStatus;
}): DistrictShowtimesResult {
  const { raw, districtMovieId, locationLabel, nearbyVerified, retrievedAt, freshness, status } =
    params;
  if (!raw || typeof raw !== 'object') {
    return {
      districtMovieId,
      movieTitle: null,
      movieCertification: null,
      movieDuration: null,
      dateServed: getCurrentIstDate(),
      availableDates: [],
      availableLanguages: [],
      cinemas: [],
      totalCinemas: 0,
      locationLabel,
      nearbyVerified,
      sourceProvider: 'district_mcp',
      retrievedAt,
      freshness: 'UNAVAILABLE',
      status,
      error: 'Empty or invalid showtimes payload from District MCP.',
    };
  }

  const obj = raw as Record<string, unknown>;
  const movieMeta = (obj.movie && typeof obj.movie === 'object'
    ? obj.movie
    : {}) as Record<string, unknown>;

  const dateServed =
    typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
      ? obj.date
      : getCurrentIstDate();

  const availableDates = Array.isArray(obj.available_dates)
    ? obj.available_dates.map(String).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    : [dateServed];

  const availableLanguages = Array.isArray(obj.languages)
    ? obj.languages
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
        .map((l) => ({
          id: String(l.id ?? ''),
          name: String(l.name ?? ''),
          selected: Boolean(l.selected),
        }))
        .filter((l) => l.id && l.name)
    : [];

  const rawCinemas = Array.isArray(obj.cinemas) ? obj.cinemas : [];
  const cinemas: DistrictCinema[] = [];

  for (const rc of rawCinemas) {
    if (!rc || typeof rc !== 'object') continue;
    const c = rc as Record<string, unknown>;
    const cinemaId = String(c.id ?? '').trim();
    const cinemaName = String(c.name ?? '').trim();
    if (!cinemaId || !cinemaName) continue;

    const cinemaAddress = typeof c.address === 'string' ? c.address : null;
    const cinemaLocality = extractLocalityFromAddress(cinemaAddress, cinemaName);
    const rawDist = typeof c.distance_km === 'number' && Number.isFinite(c.distance_km)
      ? c.distance_km
      : null;

    const rawSessions = Array.isArray(c.sessions) ? c.sessions : [];
    const shows: DistrictShowtime[] = [];
    const langSet = new Set<string>();
    const fmtSet = new Set<string>();
    const amenitySet = new Set<string>();

    for (const rs of rawSessions) {
      if (!rs || typeof rs !== 'object') continue;
      const s = rs as Record<string, unknown>;
      const sessionId = String(s.id ?? '').trim();
      const startIso = String(s.start_time ?? '').trim();
      if (!sessionId || !startIso) continue;

      const { date, time24, time12 } = formatIstShowtime(startIso);
      const language = String(s.language ?? 'Unknown');
      const format = String(s.format ?? '2D');
      const parsedAttrs = parseScreenAndAudioAttributes(
        typeof s.screen === 'string' ? s.screen : null,
        cinemaName,
      );
      parsedAttrs.amenities.forEach((a) => amenitySet.add(a));

      const availableSeats =
        typeof s.available_seats === 'number' && Number.isFinite(s.available_seats)
          ? s.available_seats
          : null;
      const avail = deriveDistrictAvailabilityFromInventory(availableSeats);

      const minPrice =
        typeof s.min_price === 'number' && Number.isFinite(s.min_price) ? s.min_price : null;
      const maxPrice =
        typeof s.max_price === 'number' && Number.isFinite(s.max_price) ? s.max_price : minPrice;

      langSet.add(language);
      fmtSet.add(format);

      shows.push({
        districtShowId: sessionId,
        districtMovieId,
        districtCinemaId: cinemaId,
        cinemaName,
        cinemaAddress,
        cinemaLocality,
        distanceKm: nearbyVerified ? rawDist : null,
        distanceVerified: nearbyVerified && rawDist !== null,
        date,
        startTimeIso: startIso,
        startTime24: time24,
        startTime12: time12,
        language,
        format,
        audioFormat: parsedAttrs.audioFormat,
        auditoriumName: parsedAttrs.auditoriumName,
        physicalScreenNumber: parsedAttrs.physicalScreenNumber,
        premiumLabel: typeof s.premium_label === 'string' ? s.premium_label : null,
        minPrice,
        maxPrice,
        availableSeats,
        availabilityState: avail.state,
        availabilityReason: avail.reason,
        sourceProvider: 'district_mcp',
        retrievedAt,
        freshness,
      });
    }

    shows.sort((a, b) => a.startTime24.localeCompare(b.startTime24));

    cinemas.push({
      districtCinemaId: cinemaId,
      name: cinemaName,
      address: cinemaAddress,
      locality: cinemaLocality,
      distanceKm: nearbyVerified ? rawDist : null,
      distanceVerified: nearbyVerified && rawDist !== null,
      amenities: Array.from(amenitySet),
      languages: Array.from(langSet),
      formats: Array.from(fmtSet),
      shows,
      sourceProvider: 'district_mcp',
      retrievedAt,
      freshness,
    });
  }

  return {
    districtMovieId,
    movieTitle: typeof movieMeta.name === 'string' ? movieMeta.name : null,
    movieCertification:
      typeof movieMeta.certification === 'string' ? movieMeta.certification : null,
    movieDuration: typeof movieMeta.duration === 'string' ? movieMeta.duration : null,
    dateServed,
    availableDates,
    availableLanguages,
    cinemas,
    totalCinemas:
      typeof obj.total_cinemas === 'number' ? obj.total_cinemas : cinemas.length,
    locationLabel,
    nearbyVerified,
    sourceProvider: 'district_mcp',
    retrievedAt,
    freshness,
    status,
  };
}

export function normalizeSeatMapResponse(params: {
  raw: unknown;
  districtCinemaId: string;
  districtShowId: string;
  retrievedAt: string;
  freshness: DistrictDataFreshness;
}): DistrictSeatMapResult {
  const { raw, districtCinemaId, districtShowId, retrievedAt, freshness } = params;
  if (!raw || typeof raw !== 'object') {
    return {
      districtCinemaId,
      districtShowId,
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
      error: 'Unable to parse seat availability from District MCP.',
    };
  }

  const obj = raw as Record<string, unknown>;
  const showMeta = (obj.show && typeof obj.show === 'object'
    ? obj.show
    : {}) as Record<string, unknown>;

  const rawAreas = Array.isArray(obj.areas) ? obj.areas : [];
  const areas: DistrictSeatArea[] = rawAreas
    .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
    .map((a) => ({
      areaCode: String(a.area_code ?? ''),
      areaNum: String(a.area_num ?? ''),
      name: String(a.name ?? 'Section'),
      price: typeof a.price === 'number' ? a.price : Number(a.price) || 0,
      ticketType: String(a.ticket_type ?? ''),
      availableCount: typeof a.available_count === 'number' ? a.available_count : 0,
      totalCount: typeof a.total_count === 'number' ? a.total_count : 0,
    }));

  const rawSeats = Array.isArray(obj.seats) ? obj.seats : [];
  const seats: DistrictSeatItem[] = rawSeats
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s) => {
      const st = String(s.status ?? '').trim().toLowerCase();
      let status: DistrictSeatItem['status'] = 'unavailable';
      let accessibleRole: DistrictSeatItem['accessibleRole'] = null;
      if (st === 'available' || st === 'open' || st === 'free') {
        status = 'available';
      } else if (st === 'wheelchair') {
        // District seat_status_legend: "Bookable, but reserved for wheelchair users"
        status = 'available';
        accessibleRole = 'wheelchair';
      } else if (st === 'wheelchair_companion') {
        // District seat_status_legend: "Bookable, but reserved for companions of wheelchair users"
        status = 'available';
        accessibleRole = 'wheelchair_companion';
      } else if (
        st === 'sold' ||
        st === 'occupied' ||
        st === 'booked' ||
        st === 'reserved' ||
        st === 'taken' ||
        st === 'locked'
      ) {
        status = 'occupied';
      } else {
        status = 'unavailable';
      }
      return {
        label: String(s.label ?? `${s.row ?? ''}${s.number ?? ''}`).trim(),
        row: String(s.row ?? '').trim(),
        number: String(s.number ?? '').trim(),
        areaCode: String(s.area_code ?? '').trim(),
        areaNum: String(s.area_num ?? '').trim(),
        gridRowId: String(s.grid_row_id ?? '').trim(),
        gridSeatNumber: String(s.grid_seat_number ?? '').trim(),
        status,
        rawStatus: st || undefined,
        accessibleRole,
        isBestSeat: Boolean(s.best_seat),
      };
    });

  const rawSeatGroups = Array.isArray(obj.seat_groups) ? obj.seat_groups : [];
  const seatGroups = rawSeatGroups
    .filter((g): g is unknown[] => Array.isArray(g))
    .map((group) =>
      group
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((m) => ({
          areaNum: String(m.area_num ?? '').trim(),
          gridRowId: String(m.grid_row_id ?? '').trim(),
          gridSeatNumber: String(m.grid_seat_number ?? '').trim(),
        }))
        .filter((m) => m.gridRowId && m.gridSeatNumber),
    )
    .filter((group) => group.length >= 2);

  let seatStatusLegend: Record<string, string> | null = null;
  if (obj.seat_status_legend && typeof obj.seat_status_legend === 'object' && !Array.isArray(obj.seat_status_legend)) {
    const legendEntries: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.seat_status_legend as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        legendEntries[k] = v.trim();
      }
    }
    if (Object.keys(legendEntries).length > 0) {
      seatStatusLegend = legendEntries;
    }
  }

  const totalFromAreas = areas.reduce((sum, a) => sum + a.totalCount, 0);
  const availFromAreas = areas.reduce((sum, a) => sum + a.availableCount, 0);
  const availFromSeats = seats.filter((s) => s.status === 'available').length;
  const availableSeatsCount =
    areas.length > 0 && (seats.length === 0 || totalFromAreas > seats.length)
      ? availFromAreas
      : seats.length > 0
        ? availFromSeats
        : typeof obj.available_seats === 'number'
          ? obj.available_seats
          : null;
  const totalSeatsCount =
    totalFromAreas > 0
      ? totalFromAreas
      : typeof obj.total_seats === 'number' && obj.total_seats > 0
        ? obj.total_seats
        : seats.length > 0
          ? seats.length
          : null;
  const avail = deriveDistrictAvailabilityFromInventory(availableSeatsCount, totalSeatsCount);

  return {
    districtCinemaId,
    districtShowId,
    tempTransId: typeof obj.tempTransId === 'string' ? obj.tempTransId : null,
    movieTitle: typeof showMeta.movie === 'string' ? showMeta.movie : null,
    cinemaName: typeof showMeta.cinema === 'string' ? showMeta.cinema : null,
    screenName: typeof showMeta.screen === 'string' ? showMeta.screen : null,
    language: typeof showMeta.language === 'string' ? showMeta.language : null,
    format: typeof showMeta.format === 'string' ? showMeta.format : null,
    showDateTimeIso:
      typeof showMeta.show_date_time === 'string' ? showMeta.show_date_time : null,
    freeSeating: Boolean(obj.free_seating),
    maxTickets: typeof obj.max_tickets === 'number' ? obj.max_tickets : null,
    areas,
    availableSeatsCount,
    totalSeatsCount,
    availabilityState: avail.state,
    seats,
    seatGroups,
    seatStatusLegend,
    sourceProvider: 'district_mcp',
    retrievedAt,
    freshness,
  };
}
