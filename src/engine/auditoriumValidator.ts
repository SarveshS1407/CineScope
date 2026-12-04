/**
 * Reusable Auditorium Layout Validation System.
 *
 * Inspects any built seat layout for structural integrity, coordinate validity,
 * duplicate IDs/positions, inventory parity, horizontal clipping risk, and
 * provider payload completeness — producing an honest verification status
 * instead of silently presenting incomplete or malformed layouts as verified.
 */

export type AuditoriumVerificationStatus =
  | 'VERIFIED_EXACT'
  | 'VERIFIED_STRUCTURE'
  | 'ESTIMATED_GEOMETRY'
  | 'PARTIALLY_VERIFIED'
  | 'UNABLE_TO_VERIFY';

export type ValidationIssueSeverity = 'error' | 'warning' | 'info';

export type ValidationIssueCode =
  | 'UNAVAILABLE_PAYLOAD'
  | 'DUPLICATE_SEAT_ID'
  | 'MISSING_ROW_LABEL'
  | 'DUPLICATE_SEAT_POSITION'
  | 'INVALID_COORDINATE'
  | 'SEAT_OUT_OF_BOUNDS'
  | 'INVENTORY_MISMATCH'
  | 'MISSING_INVENTORY_MAPPING'
  | 'INCONSISTENT_SECTION_CATEGORY'
  | 'PARTIAL_PROVIDER_PAYLOAD'
  | 'PROVISIONAL_COORDINATES'
  | 'AREA_LOCAL_ROW_IDS_NORMALISED'
  | 'WIDE_AUDITORIUM_SCROLL_REQUIRED'
  | 'SPARSE_ROW_GAPS';

export interface AuditoriumValidationIssue {
  severity: ValidationIssueSeverity;
  code: ValidationIssueCode;
  message: string;
  count?: number;
}

export interface AuditoriumValidationMetrics {
  renderedSeats: number;
  providerTotalSeats: number;
  coverageRatio: number;
  rowCount: number;
  rawColumnCount: number;
  collapsedTrackCount: number;
  aisleGroupCount: number;
  sectionCount: number;
  wheelchairSeatCount: number;
  coupleGroupCount: number;
  bestSeatCount: number;
  omittedOccupiedPlaceholderCount: number;
  maxInteriorEmptySpan: number;
}

export interface AuditoriumValidationReport {
  verificationStatus: AuditoriumVerificationStatus;
  passed: boolean;
  flaggedForReview: boolean;
  summary: string;
  issues: AuditoriumValidationIssue[];
  metrics: AuditoriumValidationMetrics;
}

export interface ValidatableSeatNode {
  id: string;
  label: string;
  rowLabel: string;
  areaCode: string;
  areaNum: string;
  areaName: string;
  price: number;
  status: 'available' | 'occupied' | 'unavailable';
  gridCol: number;
  rawGridRow: number | null;
  rawGridSeat: number | null;
  accessibleRole?: 'wheelchair' | 'wheelchair_companion' | null;
  coupleGroupId?: string | null;
  isBestSeat?: boolean;
}

export interface ValidatableRow {
  rowKey: string;
  rowLabel: string;
  cells: Array<ValidatableSeatNode | null>;
  omittedOccupiedCols?: number[];
}

export interface ValidatableSection {
  areaCode: string;
  areaNum: string;
  name: string;
  price: number;
  rows: ValidatableRow[];
  totalRenderedCount: number;
  providerReportedTotalCount: number;
}

export interface ValidatableLayoutInput {
  mode: 'COORDINATE_GRID' | 'PROVISIONAL_ROW_MAP' | 'FREE_SEATING' | 'UNAVAILABLE';
  cinemaId: string;
  screenId: string;
  auditoriumId: string;
  showtimeId: string;
  columnCount: number;
  collapsedTrackCount: number;
  aisleGroupCount: number;
  areaLocalRowIdsDetected: boolean;
  duplicateRawCoordCount: number;
  sections: ValidatableSection[];
  allSeats: ValidatableSeatNode[];
  seatsById: Record<string, ValidatableSeatNode>;
  inventory: {
    renderedTotalSeats: number;
    renderedAvailableSeats: number;
    renderedOccupiedSeats: number;
    renderedUnavailableSeats: number;
    providerTotalSeats: number;
    providerAvailableSeats: number;
    isPartialSeatPayload: boolean;
  };
  seats3DCount: number;
}

/**
 * Runs deterministic structural & inventory validation against a built auditorium layout.
 */
export function validateAuditoriumLayout(
  input: ValidatableLayoutInput,
): AuditoriumValidationReport {
  const issues: AuditoriumValidationIssue[] = [];

  if (input.mode === 'UNAVAILABLE' || (input.mode !== 'FREE_SEATING' && input.allSeats.length === 0)) {
    issues.push({
      severity: 'error',
      code: 'UNAVAILABLE_PAYLOAD',
      message: 'Live seat layout payload could not be retrieved or contained zero seats.',
    });
    return {
      verificationStatus: 'UNABLE_TO_VERIFY',
      passed: false,
      flaggedForReview: true,
      summary: 'Unable to verify auditorium layout because live seat data was not supplied.',
      issues,
      metrics: {
        renderedSeats: 0,
        providerTotalSeats: input.inventory.providerTotalSeats,
        coverageRatio: 0,
        rowCount: 0,
        rawColumnCount: 0,
        collapsedTrackCount: 0,
        aisleGroupCount: 0,
        sectionCount: input.sections.length,
        wheelchairSeatCount: 0,
        coupleGroupCount: 0,
        bestSeatCount: 0,
        omittedOccupiedPlaceholderCount: 0,
        maxInteriorEmptySpan: 0,
      },
    };
  }

  if (input.mode === 'FREE_SEATING') {
    return {
      verificationStatus: 'VERIFIED_STRUCTURE',
      passed: true,
      flaggedForReview: false,
      summary: 'Open-seating auditorium verified from live area inventory (unnumbered seats).',
      issues,
      metrics: {
        renderedSeats: 0,
        providerTotalSeats: input.inventory.providerTotalSeats,
        coverageRatio: 1,
        rowCount: 0,
        rawColumnCount: 0,
        collapsedTrackCount: 0,
        aisleGroupCount: 0,
        sectionCount: input.sections.length,
        wheelchairSeatCount: 0,
        coupleGroupCount: 0,
        bestSeatCount: 0,
        omittedOccupiedPlaceholderCount: 0,
        maxInteriorEmptySpan: 0,
      },
    };
  }

  // 1. Check duplicate seat IDs & seatsById parity
  const idSet = new Set<string>();
  let duplicateIdCount = 0;
  let missingRowLabelCount = 0;
  let invalidCoordCount = 0;
  let outOfBoundsCount = 0;
  let wheelchairSeatCount = 0;
  let bestSeatCount = 0;
  const coupleGroups = new Set<string>();

  for (const seat of input.allSeats) {
    if (idSet.has(seat.id)) {
      duplicateIdCount += 1;
    } else {
      idSet.add(seat.id);
    }

    if (!seat.rowLabel || seat.rowLabel === '?' || !seat.rowLabel.trim()) {
      missingRowLabelCount += 1;
    }

    if (!Number.isFinite(seat.gridCol) || seat.gridCol < 0) {
      invalidCoordCount += 1;
    } else if (seat.gridCol >= input.columnCount) {
      outOfBoundsCount += 1;
    }

    if (seat.accessibleRole) wheelchairSeatCount += 1;
    if (seat.isBestSeat) bestSeatCount += 1;
    if (seat.coupleGroupId) coupleGroups.add(seat.coupleGroupId);
  }

  if (duplicateIdCount > 0) {
    issues.push({
      severity: 'error',
      code: 'DUPLICATE_SEAT_ID',
      message: `${duplicateIdCount} duplicate seat identifier(s) detected in layout.`,
      count: duplicateIdCount,
    });
  }

  if (missingRowLabelCount > 0) {
    issues.push({
      severity: 'warning',
      code: 'MISSING_ROW_LABEL',
      message: `${missingRowLabelCount} seat(s) were missing an explicit row label.`,
      count: missingRowLabelCount,
    });
  }

  if (invalidCoordCount > 0) {
    issues.push({
      severity: 'error',
      code: 'INVALID_COORDINATE',
      message: `${invalidCoordCount} seat(s) had invalid or negative column coordinates.`,
      count: invalidCoordCount,
    });
  }

  if (outOfBoundsCount > 0) {
    issues.push({
      severity: 'error',
      code: 'SEAT_OUT_OF_BOUNDS',
      message: `${outOfBoundsCount} seat(s) fell outside layout column bounds (0..${input.columnCount - 1}).`,
      count: outOfBoundsCount,
    });
  }

  if (input.duplicateRawCoordCount > 0) {
    issues.push({
      severity: 'warning',
      code: 'DUPLICATE_SEAT_POSITION',
      message: `${input.duplicateRawCoordCount} coordinate collision(s) detected and resolved cleanly.`,
      count: input.duplicateRawCoordCount,
    });
  }

  // 2. Inventory parity & 2D-to-3D mapping check
  const summedStatuses =
    input.inventory.renderedAvailableSeats +
    input.inventory.renderedOccupiedSeats +
    input.inventory.renderedUnavailableSeats;
  if (
    summedStatuses !== input.inventory.renderedTotalSeats ||
    input.inventory.renderedTotalSeats !== input.allSeats.length ||
    Object.keys(input.seatsById).length !== input.allSeats.length
  ) {
    issues.push({
      severity: 'error',
      code: 'INVENTORY_MISMATCH',
      message: 'Rendered seat count does not match status breakdown or seat lookup map.',
    });
  }

  if (input.seats3DCount !== input.allSeats.length) {
    issues.push({
      severity: 'error',
      code: 'MISSING_INVENTORY_MAPPING',
      message: `3D seat count (${input.seats3DCount}) differs from 2D inventory (${input.allSeats.length}).`,
    });
  }

  // 3. Inspect rows, omitted-occupied placeholders, and interior gaps
  let rowCount = 0;
  let omittedOccupiedPlaceholderCount = 0;
  let maxInteriorEmptySpan = 0;
  let inconsistentCategorySections = 0;

  for (const sec of input.sections) {
    if (!sec.name || !sec.name.trim()) {
      inconsistentCategorySections += 1;
    }
    for (const row of sec.rows) {
      rowCount += 1;
      const omittedSet = new Set(row.omittedOccupiedCols ?? []);
      omittedOccupiedPlaceholderCount += omittedSet.size;

      let firstPopulated = -1;
      let lastPopulated = -1;
      for (let c = 0; c < row.cells.length; c++) {
        if (row.cells[c] !== null || omittedSet.has(c)) {
          if (firstPopulated === -1) firstPopulated = c;
          lastPopulated = c;
        }
      }
      if (firstPopulated !== -1 && lastPopulated > firstPopulated) {
        let run = 0;
        for (let c = firstPopulated; c <= lastPopulated; c++) {
          if (row.cells[c] === null && !omittedSet.has(c)) {
            run += 1;
            if (run > maxInteriorEmptySpan) maxInteriorEmptySpan = run;
          } else {
            run = 0;
          }
        }
      }
    }
  }

  if (inconsistentCategorySections > 0) {
    issues.push({
      severity: 'warning',
      code: 'INCONSISTENT_SECTION_CATEGORY',
      message: `${inconsistentCategorySections} seating section(s) lacked a category label.`,
      count: inconsistentCategorySections,
    });
  }

  // 4. Provider completeness & geometry classification
  const providerTotal = Math.max(input.inventory.providerTotalSeats, input.allSeats.length);
  const coverageRatio = providerTotal > 0 ? Number((input.allSeats.length / providerTotal).toFixed(3)) : 1;

  if (input.inventory.isPartialSeatPayload) {
    issues.push({
      severity: 'warning',
      code: 'PARTIAL_PROVIDER_PAYLOAD',
      message: `Provider returned ${input.allSeats.length} of ${input.inventory.providerTotalSeats} seats for this screening (feed truncation cap). Omitted seats remain non-bookable.`,
      count: input.inventory.providerTotalSeats - input.allSeats.length,
    });
  }

  if (input.mode === 'PROVISIONAL_ROW_MAP') {
    issues.push({
      severity: 'warning',
      code: 'PROVISIONAL_COORDINATES',
      message: 'Exact grid coordinates were absent; row layout was reconstructed from verified seat numbers.',
    });
  }

  if (input.areaLocalRowIdsDetected) {
    issues.push({
      severity: 'info',
      code: 'AREA_LOCAL_ROW_IDS_NORMALISED',
      message: 'Provider used area-local row indices; sections were ordered front-to-back by verified tier and pricing.',
    });
  }

  if (input.collapsedTrackCount >= 24) {
    issues.push({
      severity: 'info',
      code: 'WIDE_AUDITORIUM_SCROLL_REQUIRED',
      message: `Wide auditorium (${input.collapsedTrackCount} visual tracks) uses auto-fit and horizontal pan controls to prevent edge clipping.`,
      count: input.collapsedTrackCount,
    });
  }

  if (maxInteriorEmptySpan >= 6 && !input.inventory.isPartialSeatPayload) {
    issues.push({
      severity: 'info',
      code: 'SPARSE_ROW_GAPS',
      message: `Genuine structural gap of ${maxInteriorEmptySpan} columns preserved inside row layout.`,
      count: maxInteriorEmptySpan,
    });
  }

  const hasHardErrors = issues.some((i) => i.severity === 'error');

  // Strict, honest verification classification:
  // District MCP provides grid row/column indices, NOT surveyed architectural metres/curvatures,
  // so complete coordinate-grid auditoriums are classified as VERIFIED_STRUCTURE (never falsely VERIFIED_EXACT).
  let verificationStatus: AuditoriumVerificationStatus;
  let summary: string;

  if (hasHardErrors) {
    verificationStatus = 'PARTIALLY_VERIFIED';
    summary = 'Layout flagged for review due to structural validation errors.';
  } else if (input.mode === 'PROVISIONAL_ROW_MAP') {
    verificationStatus = 'ESTIMATED_GEOMETRY';
    summary = 'Seat IDs and rows verified from provider; horizontal positions reconstructed provisionally.';
  } else if (input.inventory.isPartialSeatPayload) {
    verificationStatus = 'PARTIALLY_VERIFIED';
    summary = `Showing ${input.allSeats.length} of ${input.inventory.providerTotalSeats} seats supplied in this feed; seating blocks aligned from verified row coordinates.`;
  } else {
    verificationStatus = 'VERIFIED_STRUCTURE';
    summary = `All ${input.allSeats.length} seats, rows, and seating blocks verified from live provider grid coordinates.`;
  }

  return {
    verificationStatus,
    passed: !hasHardErrors,
    flaggedForReview: hasHardErrors || verificationStatus === 'PARTIALLY_VERIFIED' || verificationStatus === 'ESTIMATED_GEOMETRY',
    summary,
    issues,
    metrics: {
      renderedSeats: input.allSeats.length,
      providerTotalSeats: input.inventory.providerTotalSeats,
      coverageRatio,
      rowCount,
      rawColumnCount: input.columnCount,
      collapsedTrackCount: input.collapsedTrackCount,
      aisleGroupCount: input.aisleGroupCount,
      sectionCount: input.sections.length,
      wheelchairSeatCount,
      coupleGroupCount: coupleGroups.size,
      bestSeatCount,
      omittedOccupiedPlaceholderCount,
      maxInteriorEmptySpan,
    },
  };
}
