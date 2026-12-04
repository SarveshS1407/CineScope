import type {
  AuditoriumSpec,
  ScreenFormat,
  Seat3D,
  SeatCategory,
  SeatCategorySection,
} from '../domain/types';
import type {
  DistrictSeatArea,
  DistrictSeatItem,
  DistrictSeatMapResult,
} from '../server/districtMcp/types';
import { buildPhysicalAuditoriumId, slugifyScreenSegment } from './seatInspection';
import {
  validateAuditoriumLayout,
  type AuditoriumValidationReport,
} from './auditoriumValidator';

export type SeatLayoutMode =
  | 'COORDINATE_GRID'
  | 'PROVISIONAL_ROW_MAP'
  | 'FREE_SEATING'
  | 'UNAVAILABLE';

export interface DistrictSeatNode {
  /** Unique deterministic key across the entire auditorium */
  id: string;
  /** Customer-facing seat label (e.g. "S9", "U12", "G14") */
  label: string;
  rowLabel: string;
  seatNumber: string;
  areaCode: string;
  areaNum: string;
  areaName: string;
  price: number;
  status: 'available' | 'occupied' | 'unavailable';
  rawStatus?: string;
  isPremiumTier: boolean;
  /** Wheelchair or wheelchair-companion accessible seat role from District */
  accessibleRole: 'wheelchair' | 'wheelchair_companion' | null;
  /** Couple / sofa pair group identifier when District requires seats to be booked together */
  coupleGroupId: string | null;
  /** IDs of other seats in the same couple / sofa group */
  coupleGroupPartnerIds: string[];
  /** Provider-flagged optimal viewing seat */
  isBestSeat: boolean;
  /** 0-indexed column within the unified grid (preserves real aisles/gaps) */
  gridCol: number;
  /** Original numeric grid row (or null if provisional) */
  rawGridRow: number | null;
  /** Original numeric grid seat number (or null if provisional) */
  rawGridSeat: number | null;
}

export interface AuditoriumColumnTrack {
  /** 'seat' maps 1:1 to a grid column; 'aisle' collapses 1..N consecutive empty columns */
  type: 'seat' | 'aisle';
  /** Raw 0-based grid column index (for type === 'seat') */
  colIdx: number;
  /** All raw 0-based grid columns represented by this track */
  rawCols: number[];
  /** Proportional width multiplier relative to one seat slot (aisles capped to prevent giant canyons) */
  widthFactor: number;
}

export interface DistrictSeatRowGroup {
  rowKey: string;
  rowLabel: string;
  rawGridRow: number | null;
  /** Vertical aisle gap before this row (true if a gridRowId gap was detected) */
  aisleBefore: boolean;
  /** Columns from minCol..maxCol where null represents an aisle/empty space */
  cells: Array<DistrictSeatNode | null>;
  /**
   * 0-based column indices where a non-bookable sold/occupied seat was omitted by
   * a truncated provider feed (e.g., 300-seat MCP cap). Strictly visual-only;
   * NEVER present in seatsById/allSeats and NEVER bookable.
   */
  omittedOccupiedCols: number[];
}

export interface DistrictSeatSectionGroup {
  sectionKey: string;
  areaCode: string;
  areaNum: string;
  name: string;
  price: number;
  isPremiumTier: boolean;
  availableCount: number;
  occupiedCount: number;
  unavailableCount: number;
  totalRenderedCount: number;
  providerReportedTotalCount: number;
  providerReportedAvailableCount: number;
  /** Column shift applied if this section used a narrow local 1..K grid */
  sectionColumnOffset: number;
  /** 0-based columns that are empty across every row in this section (section-local aisles) */
  sectionAisleCols: number[];
  rows: DistrictSeatRowGroup[];
}

export interface OmittedSoldOutSectionSummary {
  areaCode: string;
  areaNum: string;
  name: string;
  price: number;
  providerTotalCount: number;
  position: 'front' | 'middle' | 'rear';
}

export interface DistrictSeatInventorySummary {
  /** Exact counts strictly matching the rendered seat map nodes */
  renderedTotalSeats: number;
  renderedAvailableSeats: number;
  renderedOccupiedSeats: number;
  renderedUnavailableSeats: number;
  /** Counts reported in show/area metadata */
  providerTotalSeats: number;
  providerAvailableSeats: number;
  isPartialSeatPayload: boolean;
}

export interface BuiltDistrictSeatLayout {
  mode: SeatLayoutMode;
  orientationNote: string;
  /** Physical auditorium identity (shared by different movies on the exact same physical screen) */
  cinemaId: string;
  screenId: string;
  auditoriumId: string;
  /** Screening-specific inventory identity */
  showtimeId: string;
  seatMapId: string;
  minCol: number;
  maxCol: number;
  columnCount: number;
  /** Column indices (0-based relative to minCol) completely empty across all rows */
  aisleColumnIndices: number[];
  /** Collapsed proportional rendering tracks (collapses multi-col empty aisles cleanly) */
  columnTracks: AuditoriumColumnTrack[];
  /** Sections completely sold out and omitted by a truncated provider feed */
  omittedSoldOutSections: OmittedSoldOutSectionSummary[];
  /** True when the provider restarted grid_row_id per area (e.g. AGS Diamond vs Pearl) */
  areaLocalRowIdsDetected: boolean;
  /** Reusable structural & inventory validation report */
  validation: AuditoriumValidationReport;
  sections: DistrictSeatSectionGroup[];
  seatsById: Record<string, DistrictSeatNode>;
  allSeats: DistrictSeatNode[];
  maxSelectableTickets: number;
  inventory: DistrictSeatInventorySummary;
  /** 1:1 synchronized 3D model derived from the exact same seats */
  auditoriumSpec3D: AuditoriumSpec;
  seats3D: Seat3D[];
  categorySections3D: SeatCategorySection[];
}

const PREMIUM_AREA_PATTERN =
  /recliner|lounge|couple|sofa|gold\s*class|platinum|vip|insignia|royal|club|luxury|balcony/i;

function parseFiniteInt(val: string | number | null | undefined): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.trunc(val);
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) return null;
  const n = Number.parseInt(trimmed, 10);
  return Number.isFinite(n) ? n : null;
}

function rowLabelToOrdinal(label: string): number | null {
  const clean = label.replace(/[^a-zA-Z]/g, '').toUpperCase();
  if (!clean) return null;
  // For two-letter prefixed rows like CA..CT or EA..EI, compare the trailing letter if prefix matches
  let acc = 0;
  for (let i = 0; i < clean.length; i++) {
    acc = acc * 26 + (clean.charCodeAt(i) - 64);
  }
  return acc;
}

function extractScreenNumber(screenName: string | null | undefined): number {
  const match =
    String(screenName ?? '').match(/(?:screen|audi(?:torium)?|hall|s)\s*[-#:]?\s*(\d+)/i) ??
    String(screenName ?? '').match(/\b(\d{1,2})\b/);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 99) return parsed;
  }
  return 1;
}

function mapAreaToSeat3DCategory(
  areaName: string,
  price: number,
  maxPrice: number,
  minPrice: number,
): SeatCategory {
  if (/recliner|lounge|couple|sofa|luxury|vip|insignia|gold\s*class/i.test(areaName)) {
    return 'RECLINER';
  }
  if (/platinum|executive|royal|elite|club|prime|diamond/i.test(areaName)) {
    return 'PRIME';
  }
  if (/gold|classic|balcony|corporate|silver|pearl|copper|budget|standard/i.test(areaName)) {
    return 'CLASSIC';
  }
  if (maxPrice > minPrice) {
    const ratio = (price - minPrice) / (maxPrice - minPrice);
    if (ratio >= 0.8) return 'RECLINER';
    if (ratio >= 0.45) return 'PRIME';
  }
  return 'CLASSIC';
}

function normalizeScreenFormat(
  format: string | null | undefined,
  screenName: string | null | undefined,
): ScreenFormat {
  const combined = `${format ?? ''} ${screenName ?? ''}`.toLowerCase();
  if (combined.includes('imax') && combined.includes('3d')) return 'IMAX 3D';
  if (combined.includes('imax')) return 'IMAX 2D';
  if (combined.includes('dolby cinema')) return 'Dolby Cinema';
  if (combined.includes('4dx')) return '4DX';
  if (combined.includes('screenx')) return 'ScreenX';
  if (combined.includes('atmos')) return 'Dolby Atmos';
  if (combined.includes('3d')) return '3D';
  return '2D Standard';
}

function deriveProjectionSystem(format: ScreenFormat): string {
  if (format === 'IMAX 3D' || format === 'IMAX 2D') return 'IMAX Laser Projection';
  if (format === 'Dolby Cinema') return 'Dolby Vision Dual-Laser';
  if (format === '3D') return '4K Laser 3D Projection';
  return '4K Digital Laser Projection';
}

function deriveScreenCurvature(
  format: ScreenFormat,
): 'Flat' | 'Gently Curved' | 'Deep Curved IMAX' {
  if (format === 'IMAX 3D' || format === 'IMAX 2D') return 'Deep Curved IMAX';
  if (format === 'Dolby Cinema' || format === 'Dolby Atmos' || format === 'ScreenX') {
    return 'Gently Curved';
  }
  return 'Gently Curved';
}

function deriveAudioSpec(format: ScreenFormat, screenName: string): AuditoriumSpec['audioSpec'] {
  const combined = `${format} ${screenName}`.toLowerCase();
  if (combined.includes('atmos')) {
    return {
      audioTechnology: 'Dolby Atmos',
      channelConfiguration: null,
      verifiedSpeakerCount: null,
      speakerCountVerified: false,
      frontSpeakers: null,
      surroundSpeakers: null,
      overheadSpeakers: null,
      subwooferConfig: null,
      acousticNotes: 'Dolby Atmos labelled by screening feed; physical speaker count not published.',
    };
  }
  if (combined.includes('imax')) {
    return {
      audioTechnology: 'IMAX 12-Channel',
      channelConfiguration: null,
      verifiedSpeakerCount: null,
      speakerCountVerified: false,
      frontSpeakers: null,
      surroundSpeakers: null,
      overheadSpeakers: null,
      subwooferConfig: null,
      acousticNotes: 'IMAX audio format labelled by screening feed; physical speaker count not published.',
    };
  }
  return {
    audioTechnology: 'Dolby Digital 7.1',
    channelConfiguration: null,
    verifiedSpeakerCount: null,
    speakerCountVerified: false,
    frontSpeakers: null,
    surroundSpeakers: null,
    overheadSpeakers: null,
    subwooferConfig: null,
    acousticNotes: 'Physical audio hardware specifications not published by cinema operator.',
  };
}

/**
 * Determines whether higher gridRowId is closer to the screen (when gridRowId is global).
 */
function shouldOrderGridRowDescendingTowardBack(
  seats: Array<{
    rawGridRow: number;
    areaNumNum: number | null;
    areaName: string;
    price: number;
  }>,
): boolean {
  if (seats.length < 2) return true;

  // 1. Primary signal: verified ticket price (cheapest front -> most expensive rear)
  const prices = Array.from(new Set(seats.map((s) => s.price).filter((p) => p > 0)));
  if (prices.length >= 2) {
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const cheap = seats.filter((s) => s.price === minP);
    const expensive = seats.filter((s) => s.price === maxP);
    const avgCheap = cheap.reduce((s, x) => s + x.rawGridRow, 0) / cheap.length;
    const avgExp = expensive.reduce((s, x) => s + x.rawGridRow, 0) / expensive.length;
    if (Math.abs(avgCheap - avgExp) >= 0.5) {
      return avgCheap > avgExp;
    }
  }

  // 2. Secondary signal: explicit front vs rear tier naming (e.g., Sangam PADMAM when BUDGET is sold out)
  const frontTier = seats.filter((s) =>
    /budget|front|silver|classic|corporate|pearl|copper|cc\b/i.test(s.areaName),
  );
  const rearTier = seats.filter((s) =>
    /recliner|lounge|vip|platinum|executive|diamond|royal|balcony|prime|pe\b/i.test(s.areaName),
  );
  if (frontTier.length > 0 && rearTier.length > 0) {
    const avgFront = frontTier.reduce((s, x) => s + x.rawGridRow, 0) / frontTier.length;
    const avgRear = rearTier.reduce((s, x) => s + x.rawGridRow, 0) / rearTier.length;
    if (Math.abs(avgFront - avgRear) >= 0.5) {
      return avgFront > avgRear;
    }
  }

  // 3. Fallback: areaNum ordering when prices and tier names are uniform
  const withAreaNum = seats.filter((s) => s.areaNumNum !== null);
  if (withAreaNum.length >= 2) {
    const minAreaNum = Math.min(...withAreaNum.map((s) => s.areaNumNum!));
    const maxAreaNum = Math.max(...withAreaNum.map((s) => s.areaNumNum!));
    if (minAreaNum !== maxAreaNum) {
      const frontRows = withAreaNum.filter((s) => s.areaNumNum === minAreaNum);
      const backRows = withAreaNum.filter((s) => s.areaNumNum === maxAreaNum);
      const avgFront = frontRows.reduce((s, x) => s + x.rawGridRow, 0) / frontRows.length;
      const avgBack = backRows.reduce((s, x) => s + x.rawGridRow, 0) / backRows.length;
      if (Math.abs(avgFront - avgBack) >= 0.5) {
        return avgFront > avgBack;
      }
    }
  }

  return false;
}

/**
 * Detects whether distinct areas restart `grid_row_id` independently (e.g. AGS Cinemas
 * where DIAMOND uses 1..20 and PEARL restarts at 1..3).
 */
function detectAreaLocalRowIds(
  sectionIntervals: Array<{ key: string; minRow: number; maxRow: number }>,
): boolean {
  if (sectionIntervals.length < 2) return false;
  for (let i = 0; i < sectionIntervals.length; i++) {
    for (let j = i + 1; j < sectionIntervals.length; j++) {
      const a = sectionIntervals[i];
      const b = sectionIntervals[j];
      const overlaps = a.minRow <= b.maxRow && b.minRow <= a.maxRow;
      if (overlaps) return true;
    }
  }
  return false;
}

function tierRankScore(areaName: string): number {
  const n = areaName.toLowerCase();
  if (/budget|second\s*class|front|pearl|copper|silver|\bcc\b/.test(n)) return 10;
  if (/first\s*class|classic|corporate|standard|gold(?!\s*class)/.test(n)) return 30;
  if (/elite|prime|diamond|executive|\bpe\b|\bqr\b|\bcr\b/.test(n)) return 50;
  if (/balcony|royal|platinum|club|\bmr\b/.test(n)) return 70;
  if (/recliner|lounge|couple|sofa|box|vip|insignia|gold\s*class|luxury|\bbr\b/.test(n)) return 90;
  return 40;
}

function buildEmptyAuditoriumSpec(meta: {
  auditoriumId: string;
  cinemaId: string;
  screenName: string;
  format: string;
  retrievedAt?: string;
}): AuditoriumSpec {
  const normalizedFormat = normalizeScreenFormat(meta.format, meta.screenName);
  return {
    id: meta.auditoriumId,
    cinemaId: meta.cinemaId,
    screenNumber: extractScreenNumber(meta.screenName),
    name: meta.screenName || 'Auditorium',
    format: normalizedFormat,
    projectionSystem: deriveProjectionSystem(normalizedFormat),
    screenCurvature: deriveScreenCurvature(normalizedFormat),
    audioSpec: deriveAudioSpec(normalizedFormat, meta.screenName),
    rows: 1,
    seatsPerRow: 1,
    screenWidth: 12,
    screenHeight: 5.4,
    screenElevation: 1.6,
    screenZ: -4.2,
    firstRowZ: 2.2,
    rowSpacing: 1.05,
    seatSpacing: 0.66,
    floorSlopeDeg: 10,
    aisleAfterColumns: [],
    reclinerRowsFromBack: 0,
    primeRowStart: 0,
    accessibleSeatCoords: [],
    reconstructionConfidence: 'ESTIMATED',
    geometryClassification: 'ESTIMATED_RECONSTRUCTION',
    reconstructionSource: 'Live seating inventory unavailable (estimated screen placeholder)',
    lastVerifiedDate: (meta.retrievedAt ?? new Date().toISOString()).slice(0, 10),
    modelReference: `Estimated ${normalizedFormat} Hall`,
  };
}

/**
 * Collapses consecutive empty aisle columns into clean proportional tracks so multi-column
 * empty aisles in provider grids (e.g. 4 empty cols in M.R. Theatre) render as realistic
 * physical aisles instead of giant 100px+ canyons, while preserving every block boundary.
 */
function buildCollapsedColumnTracks(
  columnCount: number,
  colHasSeatOrPlaceholder: boolean[],
): { tracks: AuditoriumColumnTrack[]; aisleGroupCount: number } {
  const tracks: AuditoriumColumnTrack[] = [];
  let aisleGroupCount = 0;

  let c = 0;
  while (c < columnCount) {
    if (colHasSeatOrPlaceholder[c]) {
      tracks.push({
        type: 'seat',
        colIdx: c,
        rawCols: [c],
        widthFactor: 1,
      });
      c += 1;
    } else {
      const start = c;
      while (c < columnCount && !colHasSeatOrPlaceholder[c]) {
        c += 1;
      }
      const rawCols: number[] = [];
      for (let k = start; k < c; k++) rawCols.push(k);

      // Trim leading/trailing all-empty outer margins; preserve interior aisles cleanly
      const isLeadingMargin = start === 0;
      const isTrailingMargin = c === columnCount;
      if (!isLeadingMargin && !isTrailingMargin) {
        aisleGroupCount += 1;
        const span = rawCols.length;
        const widthFactor = span === 1 ? 0.72 : span === 2 ? 0.95 : 1.18;
        tracks.push({
          type: 'aisle',
          colIdx: start,
          rawCols,
          widthFactor,
        });
      }
    }
  }

  return { tracks, aisleGroupCount };
}

/**
 * Builds a deterministic, single-source-of-truth 2D + 3D seat layout directly from
 * a real screening seat-inventory payload.
 * Separates physical screen identity (`auditoriumId`) from screening-specific inventory (`showtimeId`).
 * Never invents bookable seats, prices, or fake auditorium layouts.
 */
export function buildDistrictSeatLayout(
  seatMap: DistrictSeatMapResult | null | undefined,
  meta?: {
    cinemaName?: string | null;
    screenName?: string | null;
    format?: string | null;
  },
): BuiltDistrictSeatLayout {
  const cinemaId = seatMap?.districtCinemaId || 'unknown';
  const showId = seatMap?.districtShowId || 'unknown';
  const screenName = meta?.screenName || seatMap?.screenName || 'Auditorium';
  const format = meta?.format || seatMap?.format || '2D';
  const screenId = slugifyScreenSegment(screenName);
  const auditoriumId = buildPhysicalAuditoriumId(cinemaId, screenName);
  const seatMapId = `seatmap:${slugifyScreenSegment(cinemaId)}:${slugifyScreenSegment(showId)}`;

  const emptySpec = buildEmptyAuditoriumSpec({
    auditoriumId,
    cinemaId,
    screenName,
    format,
    retrievedAt: seatMap?.retrievedAt,
  });

  if (!seatMap || seatMap.freshness === 'UNAVAILABLE') {
    const emptyInv = {
      renderedTotalSeats: 0,
      renderedAvailableSeats: 0,
      renderedOccupiedSeats: 0,
      renderedUnavailableSeats: 0,
      providerTotalSeats: 0,
      providerAvailableSeats: 0,
      isPartialSeatPayload: false,
    };
    return {
      mode: 'UNAVAILABLE',
      orientationNote: 'Seat availability is currently unavailable for this screening.',
      cinemaId,
      screenId,
      auditoriumId,
      showtimeId: showId,
      seatMapId,
      minCol: 0,
      maxCol: 0,
      columnCount: 0,
      aisleColumnIndices: [],
      columnTracks: [],
      omittedSoldOutSections: [],
      areaLocalRowIdsDetected: false,
      validation: validateAuditoriumLayout({
        mode: 'UNAVAILABLE',
        cinemaId,
        screenId,
        auditoriumId,
        showtimeId: showId,
        columnCount: 0,
        collapsedTrackCount: 0,
        aisleGroupCount: 0,
        areaLocalRowIdsDetected: false,
        duplicateRawCoordCount: 0,
        sections: [],
        allSeats: [],
        seatsById: {},
        inventory: emptyInv,
        seats3DCount: 0,
      }),
      sections: [],
      seatsById: {},
      allSeats: [],
      maxSelectableTickets: 10,
      inventory: emptyInv,
      auditoriumSpec3D: emptySpec,
      seats3D: [],
      categorySections3D: [],
    };
  }

  // Composite area maps so duplicate area_code with distinct area_num (e.g. PVR Sangam QR::3 & QR::4) never collide
  const areaByComposite = new Map<string, DistrictSeatArea>();
  const areaByCode = new Map<string, DistrictSeatArea>();
  const areaByNum = new Map<string, DistrictSeatArea>();
  for (const a of seatMap.areas) {
    if (a.areaCode && a.areaNum) {
      areaByComposite.set(`${a.areaCode}::${a.areaNum}`, a);
    }
    if (a.areaCode && !areaByCode.has(a.areaCode)) areaByCode.set(a.areaCode, a);
    if (a.areaNum && !areaByNum.has(a.areaNum)) areaByNum.set(a.areaNum, a);
  }

  const providerTotalSeats =
    seatMap.areas.length > 0
      ? seatMap.areas.reduce((sum, a) => sum + a.totalCount, 0)
      : (seatMap.totalSeatsCount ?? 0);
  const providerAvailableSeats =
    seatMap.areas.length > 0
      ? seatMap.areas.reduce((sum, a) => sum + a.availableCount, 0)
      : (seatMap.availableSeatsCount ?? 0);

  if (seatMap.freeSeating && seatMap.seats.length === 0) {
    const freeSections: DistrictSeatSectionGroup[] = seatMap.areas.map((a) => ({
      sectionKey: `${a.areaCode}::${a.areaNum}`,
      areaCode: a.areaCode,
      areaNum: a.areaNum,
      name: a.name,
      price: a.price,
      isPremiumTier: PREMIUM_AREA_PATTERN.test(a.name),
      availableCount: a.availableCount,
      occupiedCount: Math.max(0, a.totalCount - a.availableCount),
      unavailableCount: 0,
      totalRenderedCount: 0,
      providerReportedTotalCount: a.totalCount,
      providerReportedAvailableCount: a.availableCount,
      sectionColumnOffset: 0,
      sectionAisleCols: [],
      rows: [],
    }));
    const freeInv = {
      renderedTotalSeats: 0,
      renderedAvailableSeats: providerAvailableSeats,
      renderedOccupiedSeats: Math.max(0, providerTotalSeats - providerAvailableSeats),
      renderedUnavailableSeats: 0,
      providerTotalSeats,
      providerAvailableSeats,
      isPartialSeatPayload: false,
    };
    return {
      mode: 'FREE_SEATING',
      orientationNote: 'Open seating — seats are not individually numbered for this screening.',
      cinemaId,
      screenId,
      auditoriumId,
      showtimeId: showId,
      seatMapId,
      minCol: 0,
      maxCol: 0,
      columnCount: 0,
      aisleColumnIndices: [],
      columnTracks: [],
      omittedSoldOutSections: [],
      areaLocalRowIdsDetected: false,
      validation: validateAuditoriumLayout({
        mode: 'FREE_SEATING',
        cinemaId,
        screenId,
        auditoriumId,
        showtimeId: showId,
        columnCount: 0,
        collapsedTrackCount: 0,
        aisleGroupCount: 0,
        areaLocalRowIdsDetected: false,
        duplicateRawCoordCount: 0,
        sections: freeSections,
        allSeats: [],
        seatsById: {},
        inventory: freeInv,
        seats3DCount: 0,
      }),
      sections: freeSections,
      seatsById: {},
      allSeats: [],
      maxSelectableTickets: Math.max(1, Math.min(10, seatMap.maxTickets ?? 10)),
      inventory: freeInv,
      auditoriumSpec3D: emptySpec,
      seats3D: [],
      categorySections3D: [],
    };
  }

  if (seatMap.seats.length === 0) {
    const emptyInv = {
      renderedTotalSeats: 0,
      renderedAvailableSeats: 0,
      renderedOccupiedSeats: 0,
      renderedUnavailableSeats: 0,
      providerTotalSeats,
      providerAvailableSeats,
      isPartialSeatPayload: providerTotalSeats > 0,
    };
    return {
      mode: 'UNAVAILABLE',
      orientationNote: 'Seat layout details were not supplied for this screening.',
      cinemaId,
      screenId,
      auditoriumId,
      showtimeId: showId,
      seatMapId,
      minCol: 0,
      maxCol: 0,
      columnCount: 0,
      aisleColumnIndices: [],
      columnTracks: [],
      omittedSoldOutSections: [],
      areaLocalRowIdsDetected: false,
      validation: validateAuditoriumLayout({
        mode: 'UNAVAILABLE',
        cinemaId,
        screenId,
        auditoriumId,
        showtimeId: showId,
        columnCount: 0,
        collapsedTrackCount: 0,
        aisleGroupCount: 0,
        areaLocalRowIdsDetected: false,
        duplicateRawCoordCount: 0,
        sections: [],
        allSeats: [],
        seatsById: {},
        inventory: emptyInv,
        seats3DCount: 0,
      }),
      sections: [],
      seatsById: {},
      allSeats: [],
      maxSelectableTickets: Math.max(1, Math.min(10, seatMap.maxTickets ?? 10)),
      inventory: emptyInv,
      auditoriumSpec3D: emptySpec,
      seats3D: [],
      categorySections3D: [],
    };
  }

  // Index District couple/sofa seat_groups by (areaNum::gridRowId::gridSeatNumber)
  const seatGroupCoordMap = new Map<string, string>();
  const rawSeatGroups = seatMap.seatGroups ?? [];
  rawSeatGroups.forEach((group, gIdx) => {
    const groupId = `grp-${gIdx + 1}`;
    for (const member of group) {
      const k = `${member.areaNum}::${member.gridRowId}::${member.gridSeatNumber}`;
      seatGroupCoordMap.set(k, groupId);
    }
  });

  let coordCount = 0;
  let duplicateRawCoordCount = 0;
  const seenRawCoords = new Set<string>();

  const parsedRaw = seatMap.seats.map((s: DistrictSeatItem, idx: number) => {
    const rawGridRow = parseFiniteInt(s.gridRowId);
    const rawGridSeat = parseFiniteInt(s.gridSeatNumber);
    if (rawGridRow !== null && rawGridSeat !== null) {
      coordCount += 1;
      const ck = `${s.areaCode}::${s.areaNum}::${rawGridRow}::${rawGridSeat}`;
      if (seenRawCoords.has(ck)) duplicateRawCoordCount += 1;
      else seenRawCoords.add(ck);
    }
    const area =
      areaByComposite.get(`${s.areaCode}::${s.areaNum}`) ??
      areaByCode.get(s.areaCode) ??
      areaByNum.get(s.areaNum) ??
      seatMap.areas[0];
    const areaCode = s.areaCode || area?.areaCode || 'default';
    const areaNum = s.areaNum || area?.areaNum || '1';
    const areaName = area?.name ?? (s.areaCode ? `Section ${s.areaCode}` : 'Standard');
    const price = area?.price ?? 0;
    const areaNumNum = parseFiniteInt(areaNum);
    // Merge adjacent areas sharing identical code + name + price (e.g. PVR Sangam QR::3 + QR::4)
    const sectionKey = `${areaCode}::${areaName.toLowerCase()}::${price}`;
    const coupleGroupId =
      seatGroupCoordMap.get(`${areaNum}::${s.gridRowId}::${s.gridSeatNumber}`) ?? null;
    const isPremiumTier = PREMIUM_AREA_PATTERN.test(areaName) || coupleGroupId !== null;

    return {
      raw: s,
      idx,
      rawGridRow,
      rawGridSeat,
      sectionKey,
      areaCode,
      areaNum,
      areaNumNum,
      areaName,
      price,
      isPremiumTier,
      coupleGroupId,
    };
  });

  const hasCoordinateGrid = coordCount >= Math.ceil(seatMap.seats.length * 0.7);
  const mode: SeatLayoutMode = hasCoordinateGrid ? 'COORDINATE_GRID' : 'PROVISIONAL_ROW_MAP';

  const allPrices = seatMap.areas.map((a) => a.price).filter((p) => p > 0);
  const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 0;
  const maxPrice = allPrices.length > 0 ? Math.max(...allPrices) : 0;
  const basePriceForRatio = minPrice > 0 ? minPrice : 1;

  const seenSeatIds = new Map<string, number>();
  const makeUniqueSeatId = (
    label: string,
    areaCode: string,
    gridRow: string,
    gridCol: string,
  ): string => {
    const clean = label.trim() || `${gridRow}-${gridCol}`;
    const prev = seenSeatIds.get(clean) ?? 0;
    seenSeatIds.set(clean, prev + 1);
    if (prev === 0) return clean;
    return `${areaCode}:${clean}#${prev + 1}`;
  };

  let minCol = Infinity;
  let maxCol = -Infinity;

  interface MutableRow {
    rowKey: string;
    rowLabel: string;
    rawGridRow: number | null;
    sectionKey: string;
    areaCode: string;
    areaNum: string;
    areaNumNum: number | null;
    areaName: string;
    price: number;
    isPremiumTier: boolean;
    seats: DistrictSeatNode[];
  }

  const rowMap = new Map<string, MutableRow>();
  const allSeatNodes: DistrictSeatNode[] = [];
  const seatsById: Record<string, DistrictSeatNode> = {};

  if (hasCoordinateGrid) {
    for (const item of parsedRaw) {
      if (item.rawGridSeat !== null) {
        minCol = Math.min(minCol, item.rawGridSeat);
        maxCol = Math.max(maxCol, item.rawGridSeat);
      }
    }
    if (!Number.isFinite(minCol)) {
      minCol = 1;
      maxCol = 1;
    }

    for (const item of parsedRaw) {
      const col = item.rawGridSeat !== null ? item.rawGridSeat - minCol : 0;
      const rowKey = `${item.sectionKey}::${item.areaNum}::${item.rawGridRow ?? item.raw.row}`;
      const cleanRowLabel =
        item.raw.row.replace(/\s*-\s*$/, '').trim() || String(item.rawGridRow ?? '?');
      const id = makeUniqueSeatId(
        item.raw.label,
        item.areaCode,
        item.raw.gridRowId,
        item.raw.gridSeatNumber,
      );

      const node: DistrictSeatNode = {
        id,
        label: item.raw.label || `${cleanRowLabel}${item.raw.number}`,
        rowLabel: cleanRowLabel,
        seatNumber: item.raw.number || item.raw.gridSeatNumber || '',
        areaCode: item.areaCode,
        areaNum: item.areaNum,
        areaName: item.areaName,
        price: item.price,
        status: item.raw.status,
        rawStatus: item.raw.rawStatus,
        isPremiumTier: item.isPremiumTier,
        accessibleRole: item.raw.accessibleRole ?? null,
        coupleGroupId: item.coupleGroupId,
        coupleGroupPartnerIds: [],
        isBestSeat: Boolean(item.raw.isBestSeat),
        gridCol: col,
        rawGridRow: item.rawGridRow,
        rawGridSeat: item.rawGridSeat,
      };

      allSeatNodes.push(node);
      seatsById[node.id] = node;

      let rowBucket = rowMap.get(rowKey);
      if (!rowBucket) {
        rowBucket = {
          rowKey,
          rowLabel: cleanRowLabel,
          rawGridRow: item.rawGridRow,
          sectionKey: item.sectionKey,
          areaCode: item.areaCode,
          areaNum: item.areaNum,
          areaNumNum: item.areaNumNum,
          areaName: item.areaName,
          price: item.price,
          isPremiumTier: item.isPremiumTier,
          seats: [],
        };
        rowMap.set(rowKey, rowBucket);
      }
      rowBucket.seats.push(node);
    }
  } else {
    const tempRowBuckets = new Map<string, typeof parsedRaw>();
    for (const item of parsedRaw) {
      const cleanRow = item.raw.row.replace(/\s*-\s*$/, '').trim() || 'R1';
      const rk = `${item.sectionKey}::${cleanRow}`;
      const list = tempRowBuckets.get(rk) ?? [];
      list.push(item);
      tempRowBuckets.set(rk, list);
    }

    minCol = 1;
    maxCol = 1;
    for (const [rk, items] of tempRowBuckets.entries()) {
      items.sort((a, b) => {
        const na = parseFiniteInt(a.raw.number) ?? a.idx;
        const nb = parseFiniteInt(b.raw.number) ?? b.idx;
        return na - nb;
      });
      maxCol = Math.max(maxCol, items.length);
      const first = items[0];
      const cleanRowLabel = first.raw.row.replace(/\s*-\s*$/, '').trim() || 'R1';
      const seatsInRow: DistrictSeatNode[] = items.map((item, colIdx) => {
        const id = makeUniqueSeatId(
          item.raw.label,
          item.areaCode,
          cleanRowLabel,
          String(colIdx + 1),
        );
        const node: DistrictSeatNode = {
          id,
          label: item.raw.label || `${cleanRowLabel}${item.raw.number || colIdx + 1}`,
          rowLabel: cleanRowLabel,
          seatNumber: item.raw.number || String(colIdx + 1),
          areaCode: item.areaCode,
          areaNum: item.areaNum,
          areaName: item.areaName,
          price: item.price,
          status: item.raw.status,
          rawStatus: item.raw.rawStatus,
          isPremiumTier: item.isPremiumTier,
          accessibleRole: item.raw.accessibleRole ?? null,
          coupleGroupId: item.coupleGroupId,
          coupleGroupPartnerIds: [],
          isBestSeat: Boolean(item.raw.isBestSeat),
          gridCol: colIdx,
          rawGridRow: null,
          rawGridSeat: null,
        };
        allSeatNodes.push(node);
        seatsById[node.id] = node;
        return node;
      });

      rowMap.set(rk, {
        rowKey: rk,
        rowLabel: cleanRowLabel,
        rawGridRow: null,
        sectionKey: first.sectionKey,
        areaCode: first.areaCode,
        areaNum: first.areaNum,
        areaNumNum: first.areaNumNum,
        areaName: first.areaName,
        price: first.price,
        isPremiumTier: first.isPremiumTier,
        seats: seatsInRow,
      });
    }
  }

  // Populate coupleGroupPartnerIds for paired sofa/couple seats
  const nodesByGroup = new Map<string, DistrictSeatNode[]>();
  for (const node of allSeatNodes) {
    if (!node.coupleGroupId) continue;
    const list = nodesByGroup.get(node.coupleGroupId) ?? [];
    list.push(node);
    nodesByGroup.set(node.coupleGroupId, list);
  }
  for (const groupNodes of nodesByGroup.values()) {
    if (groupNodes.length < 2) continue;
    for (const node of groupNodes) {
      node.coupleGroupPartnerIds = groupNodes
        .filter((other) => other.id !== node.id)
        .map((other) => other.id);
    }
  }

  const columnCount = Math.max(1, maxCol - minCol + 1);

  // Build section buckets
  const sectionBuckets = new Map<
    string,
    {
      sectionKey: string;
      areaCode: string;
      areaNum: string;
      areaNums: Set<string>;
      areaNumNum: number | null;
      name: string;
      price: number;
      isPremiumTier: boolean;
      rows: MutableRow[];
    }
  >();

  for (const r of rowMap.values()) {
    let sec = sectionBuckets.get(r.sectionKey);
    if (!sec) {
      sec = {
        sectionKey: r.sectionKey,
        areaCode: r.areaCode,
        areaNum: r.areaNum,
        areaNums: new Set([r.areaNum]),
        areaNumNum: r.areaNumNum,
        name: r.areaName,
        price: r.price,
        isPremiumTier: r.isPremiumTier,
        rows: [],
      };
      sectionBuckets.set(r.sectionKey, sec);
    } else {
      sec.areaNums.add(r.areaNum);
    }
    sec.rows.push(r);
  }

  // Detect whether distinct sections restart grid_row_id locally (e.g. AGS Cinemas)
  const sectionRowIntervals: Array<{ key: string; minRow: number; maxRow: number }> = [];
  for (const sec of sectionBuckets.values()) {
    const gridRows = sec.rows
      .map((r) => r.rawGridRow)
      .filter((v): v is number => v !== null);
    if (gridRows.length > 0) {
      sectionRowIntervals.push({
        key: sec.sectionKey,
        minRow: Math.min(...gridRows),
        maxRow: Math.max(...gridRows),
      });
    }
  }
  const areaLocalRowIdsDetected = detectAreaLocalRowIds(sectionRowIntervals);

  const gridRowSamples = parsedRaw
    .filter((i) => i.rawGridRow !== null)
    .map((i) => ({
      rawGridRow: i.rawGridRow!,
      areaNumNum: i.areaNumNum,
      areaName: i.areaName,
      price: i.price,
    }));

  // Determine row direction (screen -> back) cleanly for BOTH global and area-local row IDs
  let gridRowDesc = shouldOrderGridRowDescendingTowardBack(gridRowSamples);

  const sortedSectionBuckets = Array.from(sectionBuckets.values()).sort((a, b) => {
    if (!areaLocalRowIdsDetected) {
      const aHasGrid = a.rows.some((r) => r.rawGridRow !== null);
      const bHasGrid = b.rows.some((r) => r.rawGridRow !== null);
      if (aHasGrid && bHasGrid) {
        const avgA =
          a.rows.reduce((s, r) => s + (r.rawGridRow ?? 0), 0) / Math.max(1, a.rows.length);
        const avgB =
          b.rows.reduce((s, r) => s + (r.rawGridRow ?? 0), 0) / Math.max(1, b.rows.length);
        if (Math.abs(avgA - avgB) >= 0.01) {
          return gridRowDesc ? avgB - avgA : avgA - avgB;
        }
      }
    }
    // Primary for area-local feeds (and fallback for global): cheapest front -> premium rear
    if (a.price !== b.price) {
      return a.price - b.price;
    }
    const rankDiff = tierRankScore(a.name) - tierRankScore(b.name);
    if (rankDiff !== 0) return rankDiff;
    if (a.areaNumNum !== null && b.areaNumNum !== null && a.areaNumNum !== b.areaNumNum) {
      return a.areaNumNum - b.areaNumNum;
    }
    return a.name.localeCompare(b.name);
  });

  // For area-local row IDs (AGS), verify row progression using front vs rear section row letters
  if (areaLocalRowIdsDetected && sortedSectionBuckets.length >= 2) {
    const frontLabels = sortedSectionBuckets[0].rows
      .map((r) => rowLabelToOrdinal(r.rowLabel))
      .filter((v): v is number => v !== null);
    const rearLabels = sortedSectionBuckets[sortedSectionBuckets.length - 1].rows
      .map((r) => rowLabelToOrdinal(r.rowLabel))
      .filter((v): v is number => v !== null);
    if (frontLabels.length > 0 && rearLabels.length > 0) {
      const avgFrontLbl = frontLabels.reduce((s, v) => s + v, 0) / frontLabels.length;
      const avgRearLbl = rearLabels.reduce((s, v) => s + v, 0) / rearLabels.length;
      if (Math.abs(avgFrontLbl - avgRearLbl) >= 0.5) {
        // e.g. AGS OMR: front Pearl has W (23), rear Diamond has A..U (avg 11) -> descending toward back!
        gridRowDesc = avgFrontLbl > avgRearLbl;
      }
    }
  }

  // Detect & center sections that clearly use their own narrow local 1..K horizontal grid
  // (e.g., Kamala Couple Lounge 1..9 inside a 1..37 hall, or Sangam D Lounge Executive 1..14 over 1..16)
  const sectionOffsets = new Map<string, number>();
  if (hasCoordinateGrid && columnCount >= 10 && sortedSectionBuckets.length >= 2) {
    for (const sec of sortedSectionBuckets) {
      const secCols = sec.rows.flatMap((r) => r.seats.map((s) => s.gridCol));
      if (secCols.length === 0) continue;
      const secMin = Math.min(...secCols);
      const secMax = Math.max(...secCols);
      const secSpan = secMax - secMin + 1;

      // Only shift if section starts flush at left edge (col 0), is genuinely narrower than the hall,
      // and is densely populated across its own 0..secMax span (proving a complete local grid, NOT a sparse truncated row!)
      const totalSlotsInSec = sec.rows.length * secSpan;
      const secFillDensity = totalSlotsInSec > 0 ? secCols.length / totalSlotsInSec : 0;

      const isCompactLocalLounge =
        secMin === 0 &&
        secSpan <= Math.floor(columnCount * 0.65) &&
        sec.rows.length >= 1 &&
        secFillDensity >= 0.72;

      const isNearlyFullCenteredTier =
        secMin === 0 &&
        secSpan >= 6 &&
        columnCount - secSpan >= 2 &&
        columnCount - secSpan <= 4 &&
        sec.rows.length >= 3 &&
        secFillDensity >= 0.78;

      if (isCompactLocalLounge || isNearlyFullCenteredTier) {
        const shift = Math.floor((columnCount - secSpan) / 2);
        if (shift > 0) {
          sectionOffsets.set(sec.sectionKey, shift);
          for (const r of sec.rows) {
            for (const seat of r.seats) {
              seat.gridCol = Math.min(columnCount - 1, seat.gridCol + shift);
            }
          }
        }
      }
    }
  }

  const renderedTotalSeats = allSeatNodes.length;
  const isPartialSeatPayload = providerTotalSeats > renderedTotalSeats;

  const colHasSeat = new Array<boolean>(columnCount).fill(false);
  const colHasSeatOrPlaceholder = new Array<boolean>(columnCount).fill(false);

  const sections: DistrictSeatSectionGroup[] = sortedSectionBuckets.map((sec) => {
    sec.rows.sort((a, b) => {
      if (a.rawGridRow !== null && b.rawGridRow !== null && a.rawGridRow !== b.rawGridRow) {
        return gridRowDesc ? b.rawGridRow - a.rawGridRow : a.rawGridRow - b.rawGridRow;
      }
      return a.rowLabel.localeCompare(b.rowLabel, undefined, { numeric: true });
    });

    // Sum provider totals across all matching areas (fixes PVR Sangam QR::3 + QR::4)
    const matchingAreas = seatMap.areas.filter(
      (a) =>
        a.areaCode === sec.areaCode &&
        a.name.toLowerCase() === sec.name.toLowerCase() &&
        a.price === sec.price,
    );
    const providerReportedTotalCount =
      matchingAreas.length > 0
        ? matchingAreas.reduce((sum, a) => sum + a.totalCount, 0)
        : sec.rows.reduce((sum, r) => sum + r.seats.length, 0);
    const providerReportedAvailableCount =
      matchingAreas.length > 0
        ? matchingAreas.reduce((sum, a) => sum + a.availableCount, 0)
        : sec.rows.reduce(
            (sum, r) => sum + r.seats.filter((s) => s.status === 'available').length,
            0,
          );

    let avail = 0;
    let occ = 0;
    let unavail = 0;

    const secColPresence = new Array<number>(columnCount).fill(0);
    const rowSeatCounts: number[] = [];

    const builtRows: DistrictSeatRowGroup[] = sec.rows.map((r, rIdx) => {
      const prevRow = rIdx > 0 ? sec.rows[rIdx - 1] : null;
      const aisleBefore =
        prevRow !== null &&
        r.rawGridRow !== null &&
        prevRow.rawGridRow !== null &&
        Math.abs(r.rawGridRow - prevRow.rawGridRow) > 1 &&
        Math.abs(r.rawGridRow - prevRow.rawGridRow) <= 4;

      const cells: Array<DistrictSeatNode | null> = new Array(columnCount).fill(null);
      for (const seat of r.seats) {
        if (seat.status === 'available') avail += 1;
        else if (seat.status === 'occupied') occ += 1;
        else unavail += 1;

        let targetCol = Math.max(0, Math.min(columnCount - 1, seat.gridCol));
        while (cells[targetCol] !== null && targetCol < columnCount - 1) {
          targetCol += 1;
        }
        cells[targetCol] = seat;
        colHasSeat[targetCol] = true;
        colHasSeatOrPlaceholder[targetCol] = true;
        secColPresence[targetCol] += 1;
      }

      rowSeatCounts.push(r.seats.length);

      return {
        rowKey: r.rowKey,
        rowLabel: r.rowLabel,
        rawGridRow: r.rawGridRow,
        aisleBefore,
        cells,
        omittedOccupiedCols: [],
      };
    });

    const totalRenderedCount = avail + occ + unavail;

    // -------------------------------------------------------------------------
    // Partial-Feed Row-Template Reconciliation (strictly non-bookable visual markers)
    // When District's 300-seat MCP cap omits sold seats from a section, identify
    // verified physical seat columns from the section's own full/reference rows
    // so sparse rows show dimmed occupied placeholders instead of giant blank voids.
    // Real aisles remain crisp empty aisles; zero bookable seats are ever invented.
    // -------------------------------------------------------------------------
    let missingBudget = Math.max(0, providerReportedTotalCount - totalRenderedCount);
    if (isPartialSeatPayload && missingBudget > 0 && builtRows.length >= 2) {
      const maxRowSeats = Math.max(...rowSeatCounts);
      // Reference rows: rows with at least 70% of the section's max returned seats
      const refThreshold = Math.max(4, Math.floor(maxRowSeats * 0.7));
      const refRows = builtRows.filter((_, idx) => rowSeatCounts[idx] >= refThreshold);
      const basisRows = refRows.length >= 2 ? refRows : builtRows;

      const basisColFreq = new Array<number>(columnCount).fill(0);
      for (const br of basisRows) {
        for (let c = 0; c < columnCount; c++) {
          if (br.cells[c] !== null) basisColFreq[c] += 1;
        }
      }

      // A column is a verified structural seat column if present in >= 50% of reference rows
      const structuralSeatCols = new Set<number>();
      const minPresence = Math.max(2, Math.ceil(basisRows.length * 0.5));
      for (let c = 0; c < columnCount; c++) {
        if (basisColFreq[c] >= minPresence) {
          structuralSeatCols.add(c);
        }
      }

      if (structuralSeatCols.size >= 4) {
        for (const row of builtRows) {
          if (missingBudget <= 0) break;
          const presentCount = row.cells.filter(Boolean).length;
          if (presentCount >= structuralSeatCols.size) continue;

          const omittedCols: number[] = [];
          for (let c = 0; c < columnCount; c++) {
            if (missingBudget <= 0) break;
            if (row.cells[c] === null && structuralSeatCols.has(c)) {
              omittedCols.push(c);
              colHasSeatOrPlaceholder[c] = true;
              missingBudget -= 1;
            }
          }
          row.omittedOccupiedCols = omittedCols;
        }
      }
    }

    const sectionAisleCols: number[] = [];
    let firstSecPop = -1;
    let lastSecPop = -1;
    for (let c = 0; c < columnCount; c++) {
      if (secColPresence[c] > 0) {
        if (firstSecPop === -1) firstSecPop = c;
        lastSecPop = c;
      }
    }
    if (firstSecPop !== -1 && lastSecPop > firstSecPop) {
      for (let c = firstSecPop + 1; c < lastSecPop; c++) {
        if (secColPresence[c] === 0) sectionAisleCols.push(c);
      }
    }

    return {
      sectionKey: sec.sectionKey,
      areaCode: sec.areaCode,
      areaNum: sec.areaNum,
      name: sec.name,
      price: sec.price,
      isPremiumTier: sec.isPremiumTier,
      availableCount: avail,
      occupiedCount: occ,
      unavailableCount: unavail,
      totalRenderedCount,
      providerReportedTotalCount,
      providerReportedAvailableCount,
      sectionColumnOffset: sectionOffsets.get(sec.sectionKey) ?? 0,
      sectionAisleCols,
      rows: builtRows,
    };
  });

  // Identify completely omitted sold-out sections (e.g. Sangam Main Hall BUDGET 95 seats with 0 returned)
  const renderedAreaKeys = new Set(sections.map((s) => `${s.areaCode}::${s.name.toLowerCase()}::${s.price}`));
  const omittedSoldOutSections: OmittedSoldOutSectionSummary[] = [];
  const seenOmittedKeys = new Set<string>();
  const renderedMinPrice = sections.length > 0 ? Math.min(...sections.map((s) => s.price)) : 0;
  const renderedMaxPrice = sections.length > 0 ? Math.max(...sections.map((s) => s.price)) : 0;

  for (const area of seatMap.areas) {
    const key = `${area.areaCode}::${area.name.toLowerCase()}::${area.price}`;
    if (renderedAreaKeys.has(key) || seenOmittedKeys.has(key)) continue;
    if (area.totalCount <= 0) continue;
    seenOmittedKeys.add(key);

    const pos: 'front' | 'middle' | 'rear' =
      area.price < renderedMinPrice || tierRankScore(area.name) <= 20
        ? 'front'
        : area.price > renderedMaxPrice || tierRankScore(area.name) >= 70
          ? 'rear'
          : 'middle';

    omittedSoldOutSections.push({
      areaCode: area.areaCode,
      areaNum: area.areaNum,
      name: area.name,
      price: area.price,
      providerTotalCount: area.totalCount,
      position: pos,
    });
  }

  const aisleColumnIndices: number[] = [];
  for (let c = 1; c < columnCount - 1; c++) {
    if (!colHasSeat[c]) aisleColumnIndices.push(c);
  }

  const { tracks: columnTracks, aisleGroupCount } = buildCollapsedColumnTracks(
    columnCount,
    colHasSeatOrPlaceholder,
  );

  // Map each raw grid column index -> its collapsed visual X unit coordinate (for proportional 3D sync!)
  const rawColToVisualX = new Map<number, number>();
  let visualCursor = 0;
  for (const track of columnTracks) {
    if (track.type === 'seat') {
      rawColToVisualX.set(track.colIdx, visualCursor + 0.5);
      visualCursor += 1;
    } else {
      visualCursor += track.widthFactor;
    }
  }
  const totalVisualWidthUnits = Math.max(1, visualCursor);

  const renderedAvailableSeats = allSeatNodes.filter((s) => s.status === 'available').length;
  const renderedOccupiedSeats = allSeatNodes.filter((s) => s.status === 'occupied').length;
  const renderedUnavailableSeats = allSeatNodes.filter((s) => s.status === 'unavailable').length;

  // ---------------------------------------------------------------------------
  // Build 1:1 synchronized 3D Auditorium geometry aligned with collapsed tracks
  // ---------------------------------------------------------------------------
  const flattenedRows: Array<{
    section: DistrictSeatSectionGroup;
    row: DistrictSeatRowGroup;
  }> = [];

  sections.forEach((sec) => {
    sec.rows.forEach((row) => {
      flattenedRows.push({ section: sec, row });
    });
  });

  const totalRows = Math.max(1, flattenedRows.length);
  const effectiveColsFor3D = Math.max(1, Math.round(totalVisualWidthUnits));
  const seatSpacing = effectiveColsFor3D > 22 ? 0.56 : effectiveColsFor3D > 15 ? 0.62 : 0.68;
  const rowSpacing = totalRows > 18 ? 0.98 : 1.08;
  const floorSlopeDeg = totalRows > 16 ? 10.5 : 12;
  const slopeRad = (floorSlopeDeg * Math.PI) / 180;

  const aisleAfterColumns: number[] = [];
  for (let i = 0; i < aisleColumnIndices.length; i++) {
    const col = aisleColumnIndices[i];
    if (i === 0 || col !== aisleColumnIndices[i - 1] + 1) {
      aisleAfterColumns.push(col);
    }
  }

  const totalSeatWidth = totalVisualWidthUnits * seatSpacing;
  const screenWidth = Number(Math.max(10.5, Math.min(22, totalSeatWidth * 0.95)).toFixed(2));
  const screenHeight = Number((screenWidth / 2.15).toFixed(2));
  const firstRowZ = Number(Math.max(2.6, screenWidth * 0.24).toFixed(2));
  const screenZ = Number((-Math.max(3.8, screenWidth * 0.3)).toFixed(2));
  const screenElevation = 1.65;

  const seats3D: Seat3D[] = [];
  const accessibleSeatCoords: Array<{ rowIndex: number; seatNumber: number }> = [];
  const categoryBuckets = new Map<
    SeatCategory,
    {
      label: string;
      rowsOrdered: string[];
      rowSet: Set<string>;
      seatIds: string[];
      minPrice: number;
      maxPrice: number;
      zSum: number;
      ySum: number;
      count: number;
      availableCount: number;
    }
  >();

  let primeRowStart = totalRows;
  let reclinerRowCount = 0;

  flattenedRows.forEach((entry, rowIdx) => {
    const z = Number((firstRowZ + rowIdx * rowSpacing).toFixed(3));
    const y = Number((rowIdx * rowSpacing * Math.tan(slopeRad)).toFixed(3));

    const sectionCat3D = mapAreaToSeat3DCategory(
      entry.section.name,
      entry.section.price,
      maxPrice,
      minPrice,
    );

    if (sectionCat3D === 'PRIME' && rowIdx < primeRowStart) {
      primeRowStart = rowIdx;
    }
    if (sectionCat3D === 'RECLINER') {
      reclinerRowCount += 1;
    }

    entry.row.cells.forEach((node, colIdx) => {
      if (!node) return;
      const visualPos = rawColToVisualX.get(colIdx) ?? colIdx + 0.5;
      const x = Number(((visualPos - totalVisualWidthUnits / 2) * seatSpacing).toFixed(3));
      const cat3D: SeatCategory = node.accessibleRole ? 'ACCESSIBLE' : sectionCat3D;
      const seatNum = parseFiniteInt(node.seatNumber) ?? colIdx + 1;

      if (node.accessibleRole) {
        accessibleSeatCoords.push({ rowIndex: rowIdx, seatNumber: seatNum });
      }

      const status3D: Seat3D['status'] =
        node.status === 'available'
          ? 'AVAILABLE'
          : node.status === 'occupied'
            ? 'OCCUPIED'
            : 'RESTRICTED';

      seats3D.push({
        id: node.id,
        auditoriumId,
        row: node.rowLabel,
        rowIndex: rowIdx,
        number: seatNum,
        x,
        y,
        z,
        category: cat3D,
        priceMultiplier: Number((node.price / basePriceForRatio).toFixed(2)),
        price: node.price,
        status: status3D,
      });

      let bucket = categoryBuckets.get(cat3D);
      if (!bucket) {
        bucket = {
          label: node.accessibleRole ? 'Accessible Seating' : entry.section.name,
          rowsOrdered: [],
          rowSet: new Set(),
          seatIds: [],
          minPrice: node.price,
          maxPrice: node.price,
          zSum: 0,
          ySum: 0,
          count: 0,
          availableCount: 0,
        };
        categoryBuckets.set(cat3D, bucket);
      }
      if (!bucket.rowSet.has(node.rowLabel)) {
        bucket.rowSet.add(node.rowLabel);
        bucket.rowsOrdered.push(node.rowLabel);
      }
      bucket.seatIds.push(node.id);
      bucket.minPrice = Math.min(bucket.minPrice, node.price);
      bucket.maxPrice = Math.max(bucket.maxPrice, node.price);
      bucket.zSum += z;
      bucket.ySum += y;
      bucket.count += 1;
      if (node.status === 'available') bucket.availableCount += 1;
    });
  });

  const categorySections3D: SeatCategorySection[] = Array.from(categoryBuckets.entries()).map(
    ([category, b]) => {
      const rowStart = b.rowsOrdered[0] ?? '';
      const rowEnd = b.rowsOrdered[b.rowsOrdered.length - 1] ?? rowStart;
      return {
        category,
        label: b.label,
        rowStart,
        rowEnd,
        rowRangeText:
          b.rowsOrdered.length > 1 ? `Rows ${rowStart}–${rowEnd}` : `Row ${rowStart}`,
        seatIds: b.seatIds,
        seatCount: b.count,
        availableCount: b.availableCount,
        minPrice: b.minPrice,
        maxPrice: b.maxPrice,
        anchor3D: {
          x: 0,
          y: Number((b.ySum / Math.max(1, b.count) + 1.35).toFixed(3)),
          z: Number((b.zSum / Math.max(1, b.count)).toFixed(3)),
        },
      };
    },
  );

  const normalizedFormat = normalizeScreenFormat(format, screenName);

  const auditoriumSpec3D: AuditoriumSpec = {
    id: auditoriumId,
    cinemaId,
    screenNumber: extractScreenNumber(screenName),
    name: screenName,
    format: normalizedFormat,
    projectionSystem: deriveProjectionSystem(normalizedFormat),
    screenCurvature: deriveScreenCurvature(normalizedFormat),
    audioSpec: deriveAudioSpec(normalizedFormat, screenName),
    rows: totalRows,
    seatsPerRow: effectiveColsFor3D,
    screenWidth,
    screenHeight,
    screenElevation,
    screenZ,
    firstRowZ,
    rowSpacing,
    seatSpacing,
    floorSlopeDeg,
    aisleAfterColumns,
    reclinerRowsFromBack: Math.min(totalRows, reclinerRowCount),
    primeRowStart: primeRowStart < totalRows ? primeRowStart : Math.floor(totalRows * 0.4),
    accessibleSeatCoords,
    reconstructionConfidence: mode === 'COORDINATE_GRID' ? 'HIGH_CONFIDENCE' : 'ESTIMATED',
    geometryClassification:
      mode === 'COORDINATE_GRID' ? 'PROVIDER_SEAT_MAP' : 'ESTIMATED_RECONSTRUCTION',
    reconstructionSource:
      mode === 'COORDINATE_GRID'
        ? 'Seat layout reconstructed from live row & column coordinates (physical room scale & floor slope estimated)'
        : 'Provisional row layout built from verified seat IDs (physical room dimensions estimated)',
    lastVerifiedDate: (seatMap.retrievedAt ?? new Date().toISOString()).slice(0, 10),
    modelReference: `${screenName} · ${normalizedFormat}`,
  };

  const inventory: DistrictSeatInventorySummary = {
    renderedTotalSeats,
    renderedAvailableSeats,
    renderedOccupiedSeats,
    renderedUnavailableSeats,
    providerTotalSeats,
    providerAvailableSeats,
    isPartialSeatPayload,
  };

  const validation = validateAuditoriumLayout({
    mode,
    cinemaId,
    screenId,
    auditoriumId,
    showtimeId: showId,
    columnCount,
    collapsedTrackCount: columnTracks.length,
    aisleGroupCount,
    areaLocalRowIdsDetected,
    duplicateRawCoordCount,
    sections,
    allSeats: allSeatNodes,
    seatsById,
    inventory,
    seats3DCount: seats3D.length,
  });

  return {
    mode,
    orientationNote:
      mode === 'COORDINATE_GRID'
        ? isPartialSeatPayload
          ? `Showing ${renderedTotalSeats} of ${providerTotalSeats} seats supplied in this live feed; verified seating blocks and aisles preserved.`
          : 'Positioned from live auditorium row and column coordinates.'
        : 'Provisional row arrangement built from verified seat IDs (exact aisle coordinates unavailable).',
    cinemaId,
    screenId,
    auditoriumId,
    showtimeId: showId,
    seatMapId,
    minCol,
    maxCol,
    columnCount,
    aisleColumnIndices,
    columnTracks,
    omittedSoldOutSections,
    areaLocalRowIdsDetected,
    validation,
    sections,
    seatsById,
    allSeats: allSeatNodes,
    maxSelectableTickets: Math.max(1, Math.min(10, seatMap.maxTickets ?? 10)),
    inventory,
    auditoriumSpec3D,
    seats3D,
    categorySections3D,
  };
}
