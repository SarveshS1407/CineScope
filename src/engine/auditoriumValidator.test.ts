import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAuditoriumLayout,
  type ValidatableLayoutInput,
  type ValidatableSeatNode,
} from './auditoriumValidator';

function makeSeat(overrides: Partial<ValidatableSeatNode> & { id: string }): ValidatableSeatNode {
  return {
    id: overrides.id,
    label: overrides.label ?? overrides.id,
    rowLabel: overrides.rowLabel ?? 'A',
    areaCode: overrides.areaCode ?? '10',
    areaNum: overrides.areaNum ?? '1',
    areaName: overrides.areaName ?? 'STANDARD',
    price: overrides.price ?? 180,
    status: overrides.status ?? 'available',
    gridCol: overrides.gridCol ?? 0,
    rawGridRow: overrides.rawGridRow ?? 10,
    rawGridSeat: overrides.rawGridSeat ?? 1,
    accessibleRole: overrides.accessibleRole ?? null,
    coupleGroupId: overrides.coupleGroupId ?? null,
    isBestSeat: overrides.isBestSeat ?? false,
  };
}

function makeBaseInput(overrides?: Partial<ValidatableLayoutInput>): ValidatableLayoutInput {
  const s1 = makeSeat({ id: 'A1', gridCol: 0, rawGridSeat: 1 });
  const s2 = makeSeat({ id: 'A2', gridCol: 1, rawGridSeat: 2, status: 'occupied' });
  const s3 = makeSeat({ id: 'A4', gridCol: 3, rawGridSeat: 4, accessibleRole: 'wheelchair', isBestSeat: true });
  const allSeats = [s1, s2, s3];
  return {
    mode: 'COORDINATE_GRID',
    cinemaId: '1037033',
    screenId: 'd-lounge',
    auditoriumId: '1037033::d-lounge',
    showtimeId: 'show-1',
    columnCount: 4,
    collapsedTrackCount: 4,
    aisleGroupCount: 1,
    areaLocalRowIdsDetected: false,
    duplicateRawCoordCount: 0,
    sections: [
      {
        areaCode: '10',
        areaNum: '1',
        name: 'STANDARD',
        price: 180,
        rows: [
          {
            rowKey: 'A',
            rowLabel: 'A',
            cells: [s1, s2, null, s3],
          },
        ],
        totalRenderedCount: 3,
        providerReportedTotalCount: 3,
      },
    ],
    allSeats,
    seatsById: { A1: s1, A2: s2, A4: s3 },
    inventory: {
      renderedTotalSeats: 3,
      renderedAvailableSeats: 2,
      renderedOccupiedSeats: 1,
      renderedUnavailableSeats: 0,
      providerTotalSeats: 3,
      providerAvailableSeats: 2,
      isPartialSeatPayload: false,
    },
    seats3DCount: 3,
    ...overrides,
  };
}

test('classifies complete valid coordinate grid strictly as VERIFIED_STRUCTURE (never falsely VERIFIED_EXACT)', () => {
  const report = validateAuditoriumLayout(makeBaseInput());
  assert.equal(report.verificationStatus, 'VERIFIED_STRUCTURE');
  assert.equal(report.passed, true);
  assert.equal(report.flaggedForReview, false);
  assert.equal(report.metrics.renderedSeats, 3);
  assert.equal(report.metrics.coverageRatio, 1);
  assert.equal(report.metrics.wheelchairSeatCount, 1);
  assert.equal(report.metrics.bestSeatCount, 1);
});

test('returns UNABLE_TO_VERIFY for unavailable or empty payloads', () => {
  const report = validateAuditoriumLayout(
    makeBaseInput({
      mode: 'UNAVAILABLE',
      allSeats: [],
      seatsById: {},
      sections: [],
      seats3DCount: 0,
    }),
  );
  assert.equal(report.verificationStatus, 'UNABLE_TO_VERIFY');
  assert.equal(report.passed, false);
  assert.equal(report.flaggedForReview, true);
  assert.ok(report.issues.some((i) => i.code === 'UNAVAILABLE_PAYLOAD'));
});

test('returns VERIFIED_STRUCTURE for open-seating (FREE_SEATING) auditoriums', () => {
  const report = validateAuditoriumLayout(
    makeBaseInput({
      mode: 'FREE_SEATING',
      allSeats: [],
      seatsById: {},
      seats3DCount: 0,
    }),
  );
  assert.equal(report.verificationStatus, 'VERIFIED_STRUCTURE');
  assert.equal(report.passed, true);
});

test('returns ESTIMATED_GEOMETRY when exact grid coordinates are absent (PROVISIONAL_ROW_MAP)', () => {
  const report = validateAuditoriumLayout(makeBaseInput({ mode: 'PROVISIONAL_ROW_MAP' }));
  assert.equal(report.verificationStatus, 'ESTIMATED_GEOMETRY');
  assert.equal(report.passed, true);
  assert.equal(report.flaggedForReview, true);
  assert.ok(report.issues.some((i) => i.code === 'PROVISIONAL_COORDINATES'));
});

test('returns PARTIALLY_VERIFIED when provider feed is truncated (e.g. 300/887 seats)', () => {
  const base = makeBaseInput();
  const report = validateAuditoriumLayout({
    ...base,
    inventory: {
      ...base.inventory,
      providerTotalSeats: 887,
      isPartialSeatPayload: true,
    },
  });
  assert.equal(report.verificationStatus, 'PARTIALLY_VERIFIED');
  assert.equal(report.passed, true);
  assert.equal(report.flaggedForReview, true);
  assert.ok(report.issues.some((i) => i.code === 'PARTIAL_PROVIDER_PAYLOAD'));
  assert.ok(report.metrics.coverageRatio < 0.01);
});

test('detects duplicate seat IDs, out-of-bounds coordinates, and 2D-to-3D inventory mismatches as hard errors', () => {
  const dup = makeSeat({ id: 'A1', gridCol: 99, rowLabel: '' });
  const base = makeBaseInput();
  const report = validateAuditoriumLayout({
    ...base,
    allSeats: [...base.allSeats, dup],
    seats3DCount: 2,
    duplicateRawCoordCount: 2,
    areaLocalRowIdsDetected: true,
    collapsedTrackCount: 28,
  });

  assert.equal(report.passed, false);
  assert.equal(report.flaggedForReview, true);
  const codes = new Set(report.issues.map((i) => i.code));
  assert.ok(codes.has('DUPLICATE_SEAT_ID'));
  assert.ok(codes.has('SEAT_OUT_OF_BOUNDS'));
  assert.ok(codes.has('MISSING_ROW_LABEL'));
  assert.ok(codes.has('INVENTORY_MISMATCH'));
  assert.ok(codes.has('MISSING_INVENTORY_MAPPING'));
  assert.ok(codes.has('DUPLICATE_SEAT_POSITION'));
  assert.ok(codes.has('AREA_LOCAL_ROW_IDS_NORMALISED'));
  assert.ok(codes.has('WIDE_AUDITORIUM_SCROLL_REQUIRED'));
});
