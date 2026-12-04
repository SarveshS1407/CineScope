import type {
  AuditoriumSpec,
  Cinema,
  DiscoveryFilterCriteria,
  Movie,
  PriceRangePreset,
  Seat3D,
  SeatCategory,
  SeatCategorySection,
  Show,
  TimeOfDaySlot,
} from './types';

export interface AspectRatioInfo {
  ratioNumeric: number;
  ratioLabel: string; // e.g., "2.22:1"
  standardName: string; // e.g., "Scope (2.39:1)" or "IMAX Digital (1.90:1)"
}

export interface ScreenComparisonEntry {
  spec: AuditoriumSpec;
  cinemaName: string;
  city: string;
  screenWidthMeters: number;
  screenHeightMeters: number;
  screenDiagonalMeters: number;
  screenAreaSqM: number;
  aspectRatio: AspectRatioInfo;
  proportionalWidthPct: number; // 0..100 relative to shared maxWidth
  proportionalHeightPct: number; // 0..100 relative to shared maxHeight
  relativeAreaPctOfLargest: number; // 0..100
  totalCapacity: number;
  seatCategorySummary: Array<{ category: SeatCategory; rowRange: string; rowsCount: number }>;
}

export interface ProportionalScreenComparison {
  entries: ScreenComparisonEntry[];
  sharedScaleMaxWidthMeters: number;
  sharedScaleMaxHeightMeters: number;
  largestAreaSqM: number;
  scaleTicksMeters: number[];
}

export function calculateDiagonalMeters(widthMeters: number, heightMeters: number): number {
  return Number(Math.hypot(widthMeters, heightMeters).toFixed(2));
}

export function calculateScreenAreaSqM(widthMeters: number, heightMeters: number): number {
  return Number((widthMeters * heightMeters).toFixed(1));
}

export function calculateAspectRatio(widthMeters: number, heightMeters: number): AspectRatioInfo {
  if (heightMeters <= 0 || widthMeters <= 0) {
    return { ratioNumeric: 0, ratioLabel: 'N/A', standardName: 'Unknown' };
  }
  const ratio = widthMeters / heightMeters;
  const rounded = Number(ratio.toFixed(2));

  let standardName = 'Custom Widescreen';
  if (ratio >= 2.32) {
    standardName = 'CinemaScope / Anamorphic';
  } else if (ratio >= 2.15) {
    standardName = 'Wide Format (2.20:1–2.31:1)';
  } else if (ratio >= 1.82 && ratio <= 1.96) {
    standardName = 'Flat / Digital IMAX (1.85–1.90:1)';
  } else if (ratio >= 1.72 && ratio < 1.82) {
    standardName = '16:9 Widescreen';
  } else if (ratio < 1.55) {
    standardName = 'Tall IMAX / 1.43:1';
  }

  return {
    ratioNumeric: rounded,
    ratioLabel: `${rounded.toFixed(2)}:1`,
    standardName,
  };
}

export function summarizeAuditoriumSeatCategories(
  spec: AuditoriumSpec,
): Array<{ category: SeatCategory; rowRange: string; rowsCount: number }> {
  const rowLetters = Array.from({ length: spec.rows }, (_, idx) => String.fromCharCode(65 + idx));
  const reclinerStart = Math.max(0, spec.rows - spec.reclinerRowsFromBack);
  const primeStart = Math.min(spec.primeRowStart, reclinerStart);

  const groups: Array<{ category: SeatCategory; rows: string[] }> = [];

  const classicRows = rowLetters.slice(0, primeStart);
  if (classicRows.length > 0) {
    groups.push({ category: 'CLASSIC', rows: classicRows });
  }

  const primeRows = rowLetters.slice(primeStart, reclinerStart);
  if (primeRows.length > 0) {
    groups.push({ category: 'PRIME', rows: primeRows });
  }

  const reclinerRows = rowLetters.slice(reclinerStart);
  if (reclinerRows.length > 0) {
    groups.push({ category: 'RECLINER', rows: reclinerRows });
  }

  return groups.map((g) => ({
    category: g.category,
    rowRange:
      g.rows.length === 1 ? `Row ${g.rows[0]}` : `Rows ${g.rows[0]}–${g.rows[g.rows.length - 1]}`,
    rowsCount: g.rows.length,
  }));
}

export function computeProportionalScreenComparison(
  specs: AuditoriumSpec[],
  cinemaLookup: Record<string, Cinema>,
): ProportionalScreenComparison {
  if (specs.length === 0) {
    return {
      entries: [],
      sharedScaleMaxWidthMeters: 16,
      sharedScaleMaxHeightMeters: 8,
      largestAreaSqM: 0,
      scaleTicksMeters: [0, 4, 8, 12, 16],
    };
  }

  const maxWidth = Math.max(...specs.map((s) => s.screenWidth));
  const maxHeight = Math.max(...specs.map((s) => s.screenHeight));
  // Round shared scale width cleanly up to nearest 2m for readable scale ticks
  const sharedScaleMaxWidthMeters = Math.max(12, Math.ceil(maxWidth / 2) * 2);
  const sharedScaleMaxHeightMeters = Math.max(5, Math.ceil(maxHeight));

  const areas = specs.map((s) => calculateScreenAreaSqM(s.screenWidth, s.screenHeight));
  const largestAreaSqM = Math.max(...areas, 1);

  const entries: ScreenComparisonEntry[] = specs.map((spec, idx) => {
    const cinema = cinemaLookup[spec.cinemaId];
    const area = areas[idx];
    return {
      spec,
      cinemaName: cinema?.name ?? 'Cinema Venue',
      city: cinema?.city ?? 'India',
      screenWidthMeters: spec.screenWidth,
      screenHeightMeters: spec.screenHeight,
      screenDiagonalMeters: calculateDiagonalMeters(spec.screenWidth, spec.screenHeight),
      screenAreaSqM: area,
      aspectRatio: calculateAspectRatio(spec.screenWidth, spec.screenHeight),
      proportionalWidthPct: Number(((spec.screenWidth / sharedScaleMaxWidthMeters) * 100).toFixed(2)),
      proportionalHeightPct: Number(((spec.screenHeight / sharedScaleMaxHeightMeters) * 100).toFixed(2)),
      relativeAreaPctOfLargest: Math.round((area / largestAreaSqM) * 100),
      totalCapacity: spec.rows * spec.seatsPerRow,
      seatCategorySummary: summarizeAuditoriumSeatCategories(spec),
    };
  });

  const step = sharedScaleMaxWidthMeters <= 12 ? 3 : 4;
  const scaleTicksMeters: number[] = [];
  for (let m = 0; m <= sharedScaleMaxWidthMeters; m += step) {
    scaleTicksMeters.push(m);
  }
  if (scaleTicksMeters[scaleTicksMeters.length - 1] !== sharedScaleMaxWidthMeters) {
    scaleTicksMeters.push(sharedScaleMaxWidthMeters);
  }

  return {
    entries,
    sharedScaleMaxWidthMeters,
    sharedScaleMaxHeightMeters,
    largestAreaSqM,
    scaleTicksMeters,
  };
}

const CATEGORY_DISPLAY_NAMES: Record<SeatCategory, string> = {
  RECLINER: 'RECLINER',
  PRIME: 'PRIME',
  CLASSIC: 'CLASSIC',
  ACCESSIBLE: 'ACCESSIBLE',
};

/**
 * Dynamically derives floating 3D seat-category section anchors from the actual seats
 * in an auditorium (never hardcoded row labels).
 */
export function deriveSeatCategorySections(
  seats: Seat3D[],
  _spec?: AuditoriumSpec,
): SeatCategorySection[] {
  const orderedCategories: SeatCategory[] = ['CLASSIC', 'PRIME', 'RECLINER'];
  const sections: SeatCategorySection[] = [];

  for (const category of orderedCategories) {
    // Group seats in this primary tier; include accessible seats visually within Classic row A only if needed,
    // while keeping category membership accurate to actual seat data.
    const catSeats = seats.filter((s) => s.category === category);
    if (catSeats.length === 0) continue;

    const sortedByRow = [...catSeats].sort((a, b) => a.rowIndex - b.rowIndex || a.number - b.number);
    const firstRow = sortedByRow[0].row;
    const lastRow = sortedByRow[sortedByRow.length - 1].row;
    const rowRangeText = firstRow === lastRow ? `Row ${firstRow}` : `Rows ${firstRow}–${lastRow}`;

    const prices = catSeats.map((s) => s.price);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const availableCount = catSeats.filter(
      (s) => s.status === 'AVAILABLE' || s.status === 'SELECTED',
    ).length;

    // Anchor cleanly centered across X, hovering just above the middle-back backrest of this section
    // so the floating pill sits clearly over its section without obstructing the screen.
    const avgX = catSeats.reduce((sum, s) => sum + s.x, 0) / catSeats.length;
    const maxY = Math.max(...catSeats.map((s) => s.y));
    const minZ = Math.min(...catSeats.map((s) => s.z));
    const maxZ = Math.max(...catSeats.map((s) => s.z));
    const midZ = (minZ + maxZ) / 2;

    sections.push({
      category,
      label: CATEGORY_DISPLAY_NAMES[category],
      rowStart: firstRow,
      rowEnd: lastRow,
      rowRangeText,
      seatIds: catSeats.map((s) => s.id),
      seatCount: catSeats.length,
      availableCount,
      minPrice,
      maxPrice,
      anchor3D: {
        x: Number(avgX.toFixed(3)),
        y: Number((maxY + 1.25).toFixed(3)),
        z: Number(midZ.toFixed(3)),
      },
    });
  }

  return sections;
}

export function parseStartHour(startTime: string): number {
  const [hh, mm] = startTime.split(':').map((n) => Number.parseInt(n, 10));
  if (Number.isNaN(hh)) return 0;
  return hh + (Number.isNaN(mm) ? 0 : mm / 60);
}

export function getTimeOfDaySlot(startTime: string): TimeOfDaySlot {
  const hour = parseStartHour(startTime);
  if (hour < 12) return 'MORNING';
  if (hour < 17) return 'AFTERNOON';
  if (hour < 21) return 'EVENING';
  return 'NIGHT';
}

export function matchesPricePreset(price: number, preset: PriceRangePreset): boolean {
  switch (preset) {
    case 'UNDER_200':
      return price < 200;
    case '200_350':
      return price >= 200 && price <= 350;
    case '350_500':
      return price >= 350 && price <= 500;
    case '500_750':
      return price >= 500 && price <= 750;
    case 'ABOVE_750':
      return price > 750;
  }
}

export function createDefaultDiscoveryFilters(
  city: DiscoveryFilterCriteria['city'] = 'ALL',
): DiscoveryFilterCriteria {
  return {
    query: '',
    city,
    date: 'ALL',
    timeSlots: [],
    customStartHour: null,
    customEndHour: null,
    languages: [],
    formats: [],
    audioTechnologies: [],
    pricePreset: null,
    customMinPrice: null,
    customMaxPrice: null,
    cinemaId: 'ALL',
    minCinemaRating: null,
    maxDistanceKm: null,
    amenity: 'ALL',
    screenNumber: null,
  };
}

export interface DiscoveryFilterResult {
  matchedShows: Show[];
  matchedMovies: Movie[];
  matchedCinemas: Cinema[];
  matchedAuditoriums: AuditoriumSpec[];
  activeFilterCount: number;
}

export function countActiveFilters(criteria: DiscoveryFilterCriteria): number {
  let count = 0;
  if (criteria.query.trim()) count += 1;
  if (criteria.city !== 'ALL') count += 1;
  if (criteria.date !== 'ALL') count += 1;
  count += criteria.timeSlots.length;
  if (criteria.customStartHour != null || criteria.customEndHour != null) count += 1;
  count += criteria.languages.length;
  count += criteria.formats.length;
  count += criteria.audioTechnologies.length;
  if (criteria.pricePreset) count += 1;
  if (criteria.customMinPrice != null || criteria.customMaxPrice != null) count += 1;
  if (criteria.cinemaId !== 'ALL') count += 1;
  if (criteria.minCinemaRating != null) count += 1;
  if (criteria.maxDistanceKm != null) count += 1;
  if (criteria.amenity !== 'ALL') count += 1;
  if (criteria.screenNumber != null) count += 1;
  return count;
}

/**
 * Pure composable multi-facet filter engine supporting:
 * City + Date + Time/Range + Language + Format + Audio + Price/Range + Cinema/Distance/Rating/Amenity + Screen Number.
 */
export function filterDiscoveryCatalog(
  criteria: DiscoveryFilterCriteria,
  catalog: {
    movies: Movie[];
    cinemas: Cinema[];
    auditoriums: AuditoriumSpec[];
    shows: Show[];
  },
): DiscoveryFilterResult {
  const movieById = new Map(catalog.movies.map((m) => [m.id, m]));
  const cinemaById = new Map(catalog.cinemas.map((c) => [c.id, c]));
  const audiById = new Map(catalog.auditoriums.map((a) => [a.id, a]));
  const q = criteria.query.trim().toLowerCase();

  const matchedShows = catalog.shows.filter((show) => {
    if (show.status === 'CANCELLED') return false;
    const movie = movieById.get(show.movieId);
    const cinema = cinemaById.get(show.cinemaId);
    const audi = audiById.get(show.auditoriumId);
    if (!movie || !cinema || !audi) return false;

    if (criteria.city !== 'ALL' && cinema.city !== criteria.city) return false;
    if (criteria.date !== 'ALL' && show.date !== criteria.date) return false;

    if (criteria.timeSlots.length > 0) {
      const slot = getTimeOfDaySlot(show.startTime);
      if (!criteria.timeSlots.includes(slot)) return false;
    }

    const hour = parseStartHour(show.startTime);
    if (criteria.customStartHour != null && hour < criteria.customStartHour) return false;
    if (criteria.customEndHour != null && hour > criteria.customEndHour) return false;

    if (criteria.languages.length > 0 && !criteria.languages.includes(show.language)) {
      return false;
    }

    if (criteria.formats.length > 0) {
      // Allow matching IMAX across IMAX 2D / IMAX 3D if selected specifically, or exact match
      const formatMatch = criteria.formats.some((f) => show.format === f || audi.format === f);
      if (!formatMatch) return false;
    }

    if (criteria.audioTechnologies.length > 0) {
      if (!criteria.audioTechnologies.includes(audi.audioSpec.audioTechnology)) {
        return false;
      }
    }

    if (criteria.pricePreset && !matchesPricePreset(show.basePrice, criteria.pricePreset)) {
      return false;
    }
    if (criteria.customMinPrice != null && show.basePrice < criteria.customMinPrice) {
      return false;
    }
    if (criteria.customMaxPrice != null && show.basePrice > criteria.customMaxPrice) {
      return false;
    }

    if (criteria.cinemaId !== 'ALL' && cinema.id !== criteria.cinemaId) return false;
    if (criteria.minCinemaRating != null && cinema.rating < criteria.minCinemaRating) return false;
    if (criteria.maxDistanceKm != null && cinema.distanceKm > criteria.maxDistanceKm) return false;
    if (
      criteria.amenity !== 'ALL' &&
      !cinema.amenities.some((a) => a.toLowerCase().includes(criteria.amenity.toLowerCase()))
    ) {
      return false;
    }

    if (criteria.screenNumber != null && audi.screenNumber !== criteria.screenNumber) {
      return false;
    }

    if (q) {
      const searchable = [
        movie.title,
        movie.genres.join(' '),
        movie.languages.join(' '),
        movie.director ?? '',
        movie.cast.map((c) => c.name).join(' '),
        cinema.name,
        cinema.locality,
        cinema.city,
        audi.name,
        `screen ${audi.screenNumber}`,
        show.format,
        show.language,
      ]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(q)) return false;
    }

    return true;
  });

  const showMovieIds = new Set(matchedShows.map((s) => s.movieId));
  const showCinemaIds = new Set(matchedShows.map((s) => s.cinemaId));
  const showAudiIds = new Set(matchedShows.map((s) => s.auditoriumId));

  // If show-level filters are active (date, time, price, audio, screenNumber, cinema),
  // derive movies strictly from matching shows so counts remain consistent.
  const hasShowSpecificFilter =
    criteria.date !== 'ALL' ||
    criteria.timeSlots.length > 0 ||
    criteria.customStartHour != null ||
    criteria.customEndHour != null ||
    criteria.pricePreset != null ||
    criteria.customMinPrice != null ||
    criteria.customMaxPrice != null ||
    criteria.audioTechnologies.length > 0 ||
    criteria.screenNumber != null ||
    criteria.cinemaId !== 'ALL' ||
    criteria.minCinemaRating != null ||
    criteria.maxDistanceKm != null ||
    criteria.amenity !== 'ALL';

  const matchedMovies = catalog.movies.filter((movie) => {
    if (hasShowSpecificFilter || criteria.city !== 'ALL') {
      return showMovieIds.has(movie.id);
    }
    if (criteria.languages.length > 0 && !movie.languages.some((l) => criteria.languages.includes(l))) {
      return false;
    }
    if (criteria.formats.length > 0 && !movie.formats.some((f) => criteria.formats.includes(f))) {
      return false;
    }
    if (q) {
      const hay = `${movie.title} ${movie.genres.join(' ')} ${movie.languages.join(' ')} ${movie.director ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const matchedCinemas = catalog.cinemas.filter((cinema) => {
    if (hasShowSpecificFilter) {
      return showCinemaIds.has(cinema.id);
    }
    if (criteria.city !== 'ALL' && cinema.city !== criteria.city) return false;
    if (criteria.formats.length > 0 && !cinema.formats.some((f) => criteria.formats.includes(f))) {
      return false;
    }
    if (q) {
      const hay = `${cinema.name} ${cinema.locality} ${cinema.city} ${cinema.amenities.join(' ')}`.toLowerCase();
      if (!hay.includes(q) && !showCinemaIds.has(cinema.id)) return false;
    }
    return true;
  });

  const matchedAuditoriums = catalog.auditoriums.filter((a) => showAudiIds.has(a.id));

  return {
    matchedShows,
    matchedMovies,
    matchedCinemas,
    matchedAuditoriums,
    activeFilterCount: countActiveFilters(criteria),
  };
}
