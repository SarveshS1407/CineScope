import type { DistrictSeatMapResult } from '../server/districtMcp/types';
import { ApiResponseError } from '../services/apiClient';

export type SeatInspectionStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'sold_out'
  | 'unavailable'
  | 'error';

export interface ScreeningSelectionInput {
  movieId?: string | null;
  cinemaId?: string | null;
  showtimeId?: string | null;
  screenName?: string | null;
}

export interface SeatInspectionEvaluation {
  status: Exclude<SeatInspectionStatus, 'idle' | 'loading'>;
  message: string;
  canOpenSeatMap: boolean;
  availableSeatsCount: number;
  totalSeatsCount: number;
  seatMap: DistrictSeatMapResult | null;
}

export function slugifyScreenSegment(value: string | null | undefined): string {
  const cleaned = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'screen-1';
}

/**
 * Deterministic physical auditorium identifier derived strictly from
 * cinemaId + physical screen name (independent of movie or showtime).
 */
export function buildPhysicalAuditoriumId(
  cinemaId: string | null | undefined,
  screenName: string | null | undefined,
): string {
  const cleanCinema = slugifyScreenSegment(cinemaId || 'unknown');
  const cleanScreen = slugifyScreenSegment(screenName || 'auditorium');
  return `aud:${cleanCinema}:${cleanScreen}`;
}

export function validateScreeningSelection(
  input: ScreeningSelectionInput,
): { valid: true; movieId: string; cinemaId: string; showtimeId: string; auditoriumId: string } | { valid: false; message: string } {
  const movieId = String(input.movieId ?? '').trim();
  const cinemaId = String(input.cinemaId ?? '').trim();
  const showtimeId = String(input.showtimeId ?? '').trim();

  if (!movieId) {
    return { valid: false, message: 'Select a movie before inspecting seat availability.' };
  }
  if (!cinemaId) {
    return { valid: false, message: 'Selected cinema identifier is missing for this showtime.' };
  }
  if (!showtimeId) {
    return { valid: false, message: 'Select a valid showtime to inspect seat availability.' };
  }

  return {
    valid: true,
    movieId,
    cinemaId,
    showtimeId,
    auditoriumId: buildPhysicalAuditoriumId(cinemaId, input.screenName),
  };
}

function isAuthErrorText(text: string): boolean {
  return /unauthori[sz]ed|authentication|forbidden|invalid token|401|403|login required/i.test(text);
}

/**
 * Validates that a returned seat-inventory payload belongs strictly to the requested
 * screening and classifies the outcome without fabricating seats or hiding failures.
 */
export function evaluateSeatInspectionResult(
  response: DistrictSeatMapResult | null | undefined,
  expected: { cinemaId: string; showtimeId: string },
): SeatInspectionEvaluation {
  if (!response || typeof response !== 'object') {
    return {
      status: 'error',
      message: "We couldn't retrieve seat availability. Please try again.",
      canOpenSeatMap: false,
      availableSeatsCount: 0,
      totalSeatsCount: 0,
      seatMap: null,
    };
  }

  // Strictly reject mismatched screening or cinema responses to prevent stale cross-movie inventory
  const respShowId = String(response.districtShowId ?? '').trim();
  const respCinemaId = String(response.districtCinemaId ?? '').trim();
  if (
    !respShowId ||
    respShowId !== expected.showtimeId.trim() ||
    (respCinemaId && respCinemaId !== expected.cinemaId.trim())
  ) {
    return {
      status: 'error',
      message: "We couldn't retrieve seat availability. Please try again.",
      canOpenSeatMap: false,
      availableSeatsCount: 0,
      totalSeatsCount: 0,
      seatMap: null,
    };
  }

  if (response.error && isAuthErrorText(response.error)) {
    return {
      status: 'error',
      message: "We couldn't retrieve seat availability. Please try again.",
      canOpenSeatMap: false,
      availableSeatsCount: 0,
      totalSeatsCount: 0,
      seatMap: null,
    };
  }

  if (response.freshness === 'UNAVAILABLE') {
    return {
      status: 'unavailable',
      message: 'Seat availability is currently unavailable for this screening.',
      canOpenSeatMap: false,
      availableSeatsCount: 0,
      totalSeatsCount: 0,
      seatMap: null,
    };
  }

  const seats = Array.isArray(response.seats) ? response.seats : [];
  const areas = Array.isArray(response.areas) ? response.areas : [];

  if (response.freeSeating) {
    const areaAvail = areas.reduce((sum, a) => sum + (Number.isFinite(a.availableCount) ? a.availableCount : 0), 0);
    const areaTotal = areas.reduce((sum, a) => sum + (Number.isFinite(a.totalCount) ? a.totalCount : 0), 0);
    const avail = response.availableSeatsCount ?? areaAvail;
    const total = response.totalSeatsCount ?? areaTotal;
    if (avail <= 0) {
      return {
        status: 'sold_out',
        message: 'No seats are currently available for this show.',
        canOpenSeatMap: areas.length > 0,
        availableSeatsCount: 0,
        totalSeatsCount: total,
        seatMap: response,
      };
    }
    return {
      status: 'success',
      message: `${avail} open seats verified.`,
      canOpenSeatMap: true,
      availableSeatsCount: avail,
      totalSeatsCount: total,
      seatMap: response,
    };
  }

  if (seats.length === 0) {
    if (response.availabilityState === 'SOLD_OUT' || response.availableSeatsCount === 0) {
      return {
        status: 'sold_out',
        message: 'No seats are currently available for this show.',
        canOpenSeatMap: false,
        availableSeatsCount: 0,
        totalSeatsCount: response.totalSeatsCount ?? 0,
        seatMap: response,
      };
    }
    return {
      status: 'unavailable',
      message: 'Seat availability is currently unavailable for this screening.',
      canOpenSeatMap: false,
      availableSeatsCount: 0,
      totalSeatsCount: response.totalSeatsCount ?? 0,
      seatMap: null,
    };
  }

  const availableSeatsCount = seats.filter((s) => s.status === 'available').length;
  const totalSeatsCount = seats.length;

  if (availableSeatsCount === 0) {
    return {
      status: 'sold_out',
      message: 'No seats are currently available for this show.',
      canOpenSeatMap: true,
      availableSeatsCount: 0,
      totalSeatsCount,
      seatMap: response,
    };
  }

  return {
    status: 'success',
    message: `${availableSeatsCount} seats available.`,
    canOpenSeatMap: true,
    availableSeatsCount,
    totalSeatsCount,
    seatMap: response,
  };
}

export function mapSeatInspectionError(err: unknown): SeatInspectionEvaluation {
  if (err instanceof ApiResponseError) {
    if (err.status === 400 || err.status === 404) {
      return {
        status: 'unavailable',
        message: 'Seat availability is currently unavailable for this screening.',
        canOpenSeatMap: false,
        availableSeatsCount: 0,
        totalSeatsCount: 0,
        seatMap: null,
      };
    }
    return {
      status: 'error',
      message: "We couldn't retrieve seat availability. Please try again.",
      canOpenSeatMap: false,
      availableSeatsCount: 0,
      totalSeatsCount: 0,
      seatMap: null,
    };
  }

  return {
    status: 'error',
    message: "We couldn't retrieve seat availability. Please try again.",
    canOpenSeatMap: false,
    availableSeatsCount: 0,
    totalSeatsCount: 0,
    seatMap: null,
  };
}
