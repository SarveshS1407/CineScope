import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDistrictSeatLayout } from './districtSeatLayout';
import { computeAuditoriumDimensions } from './auditoriumGeometry';
import type { DistrictSeatMapResult } from '../server/districtMcp/types';

function makeSampleSeatMap(overrides?: Partial<DistrictSeatMapResult>): DistrictSeatMapResult {
  return {
    districtCinemaId: '1042615',
    districtShowId: 'show-ega-1',
    tempTransId: 'tx-1',
    movieTitle: 'Ramayana',
    cinemaName: 'EGA Cinemas, Kilpauk, Chennai',
    screenName: 'SCREEN 2 DOLBY AUDIO',
    language: 'Tamil',
    format: '3D',
    showDateTimeIso: '2026-11-21T17:05:00.000Z',
    freeSeating: false,
    maxTickets: 6,
    areas: [
      {
        areaCode: '10',
        areaNum: '3',
        name: 'PLATINUM',
        price: 175,
        ticketType: 'PLATINUM',
        availableCount: 1,
        totalCount: 2,
      },
      {
        areaCode: '11',
        areaNum: '2',
        name: 'GOLD',
        price: 160,
        ticketType: 'GOLD',
        availableCount: 2,
        totalCount: 4,
      },
      {
        areaCode: '12',
        areaNum: '1',
        name: 'COPPER',
        price: 54.35,
        ticketType: 'COPPER',
        availableCount: 2,
        totalCount: 2,
      },
    ],
    availableSeatsCount: 5,
    totalSeatsCount: 8,
    availabilityState: 'LIMITED',
    seats: [
      // Front cheapest tier (area_num=1, highest gridRowId=268)
      { label: 'U1', row: 'U', number: '1', areaCode: '12', areaNum: '1', gridRowId: '268', gridSeatNumber: '1', status: 'available' },
      { label: 'U4', row: 'U', number: '4', areaCode: '12', areaNum: '1', gridRowId: '268', gridSeatNumber: '4', status: 'available' },
      // Middle tier with vertical row gap (264 -> 262) and aisle at gridSeatNumber=3
      { label: 'R1', row: 'R', number: '1', areaCode: '11', areaNum: '2', gridRowId: '264', gridSeatNumber: '1', status: 'available' },
      { label: 'R2', row: 'R', number: '2', areaCode: '11', areaNum: '2', gridRowId: '264', gridSeatNumber: '2', status: 'occupied' },
      { label: 'P1', row: 'P', number: '1', areaCode: '11', areaNum: '2', gridRowId: '262', gridSeatNumber: '1', status: 'available' },
      { label: 'P4', row: 'P', number: '4', areaCode: '11', areaNum: '2', gridRowId: '262', gridSeatNumber: '4', status: 'unavailable' },
      // Back premium tier (area_num=3, lowest gridRowId=246)
      { label: 'A1', row: 'A', number: '1', areaCode: '10', areaNum: '3', gridRowId: '246', gridSeatNumber: '1', status: 'occupied' },
      { label: 'A4', row: 'A', number: '4', areaCode: '10', areaNum: '3', gridRowId: '246', gridSeatNumber: '4', status: 'available' },
    ],
    sourceProvider: 'district_mcp',
    retrievedAt: '2026-11-21T10:00:00.000Z',
    freshness: 'LIVE',
    ...overrides,
  };
}

test('builds coordinate grid with screen-front rows first, real aisles, and zero count contradictions', () => {
  const layout = buildDistrictSeatLayout(makeSampleSeatMap());

  assert.equal(layout.mode, 'COORDINATE_GRID');
  assert.equal(layout.maxSelectableTickets, 6);
  assert.deepEqual(
    layout.sections.map((s) => s.name),
    ['COPPER', 'GOLD', 'PLATINUM'],
  );
  assert.deepEqual(layout.aisleColumnIndices, [2]);

  const gold = layout.sections[1];
  assert.equal(gold.rows.length, 2);
  assert.equal(gold.rows[0].rowLabel, 'R');
  assert.equal(gold.rows[1].rowLabel, 'P');
  assert.equal(gold.rows[1].aisleBefore, true);

  assert.equal(layout.inventory.renderedTotalSeats, 8);
  assert.equal(layout.inventory.renderedAvailableSeats, 5);
  assert.equal(layout.inventory.renderedOccupiedSeats, 2);
  assert.equal(layout.inventory.renderedUnavailableSeats, 1);
  assert.equal(
    layout.inventory.renderedAvailableSeats +
      layout.inventory.renderedOccupiedSeats +
      layout.inventory.renderedUnavailableSeats,
    layout.inventory.renderedTotalSeats,
  );
});

test('produces valid finite 3D AuditoriumSpec dimensions, riser-aligned seats, and valid SeatCategory values', () => {
  const layout = buildDistrictSeatLayout(makeSampleSeatMap());
  const spec = layout.auditoriumSpec3D;

  assert.equal(spec.screenNumber, 2);
  assert.ok(spec.firstRowZ > 0 && Number.isFinite(spec.firstRowZ));
  assert.ok(Array.isArray(spec.aisleAfterColumns));
  assert.deepEqual(spec.aisleAfterColumns, [2]);

  // Verify computeAuditoriumDimensions runs without NaN or undefined errors
  const dims = computeAuditoriumDimensions(spec);
  assert.ok(Number.isFinite(dims.width) && dims.width > 0);
  assert.ok(Number.isFinite(dims.depth) && dims.depth > 0);
  assert.ok(Number.isFinite(dims.ceilingHeight) && dims.ceilingHeight > 0);
  assert.ok(Number.isFinite(dims.screenCenterY) && dims.screenCenterY > 0);

  // 1:1 synchronized 2D and 3D seat IDs & valid SeatCategory
  assert.equal(layout.seats3D.length, layout.allSeats.length);
  const validCategories = new Set(['CLASSIC', 'PRIME', 'RECLINER', 'ACCESSIBLE']);
  for (const s3d of layout.seats3D) {
    assert.ok(validCategories.has(s3d.category), `Invalid SeatCategory: ${s3d.category}`);
    assert.equal(s3d.auditoriumId, layout.auditoriumId);
    assert.ok(Number.isFinite(s3d.x) && Number.isFinite(s3d.y) && Number.isFinite(s3d.z));
  }

  const front3D = layout.seats3D.find((s) => s.id === 'U1')!;
  const back3D = layout.seats3D.find((s) => s.id === 'A4')!;
  assert.ok(back3D.z > front3D.z, 'Rear premium row must sit farther from screen in 3D');
  assert.ok(back3D.y > front3D.y, 'Rear premium row must sit higher on tiered floor in 3D');
  assert.equal(front3D.price, 54.35);
  assert.equal(back3D.price, 175);
  assert.equal(layout.seats3D.find((s) => s.id === 'R2')?.status, 'OCCUPIED');
  assert.equal(layout.seats3D.find((s) => s.id === 'P4')?.status, 'RESTRICTED');

  // Verify categorySections3D contract
  assert.ok(layout.categorySections3D.length > 0);
  for (const sec of layout.categorySections3D) {
    assert.ok(sec.seatIds.length > 0);
    assert.ok(sec.rowRangeText.startsWith('Row'));
    assert.ok(Number.isFinite(sec.anchor3D.y) && Number.isFinite(sec.anchor3D.z));
  }
});

test('shares physical auditoriumId across different movies on the same screen while keeping screening inventory independent', () => {
  const showMovieA = buildDistrictSeatLayout(
    makeSampleSeatMap({
      districtCinemaId: '1042615',
      districtShowId: 'show-movie-a',
      movieTitle: 'Movie A',
      screenName: 'SCREEN 2',
    }),
  );
  const showMovieB = buildDistrictSeatLayout(
    makeSampleSeatMap({
      districtCinemaId: '1042615',
      districtShowId: 'show-movie-b',
      movieTitle: 'Movie B',
      screenName: 'SCREEN 2',
      seats: makeSampleSeatMap().seats.map((s) =>
        s.label === 'U1' ? { ...s, status: 'occupied' as const } : s,
      ),
    }),
  );
  const differentScreen = buildDistrictSeatLayout(
    makeSampleSeatMap({
      districtCinemaId: '1042615',
      districtShowId: 'show-screen-4',
      movieTitle: 'Movie A',
      screenName: 'SCREEN 4',
    }),
  );

  // Same physical screen -> identical auditoriumId, independent showtimeId & seat statuses
  assert.equal(showMovieA.auditoriumId, showMovieB.auditoriumId);
  assert.notEqual(showMovieA.showtimeId, showMovieB.showtimeId);
  assert.notEqual(showMovieA.seatMapId, showMovieB.seatMapId);
  assert.equal(showMovieA.seatsById['U1'].status, 'available');
  assert.equal(showMovieB.seatsById['U1'].status, 'occupied');

  // Different physical screen at same cinema -> distinct auditoriumId
  assert.notEqual(showMovieA.auditoriumId, differentScreen.auditoriumId);
});

test('returns honest UNAVAILABLE mode instead of fabricating a fake layout when seat data is missing', () => {
  const layout = buildDistrictSeatLayout(
    makeSampleSeatMap({
      seats: [],
      areas: [],
      freshness: 'UNAVAILABLE',
    }),
  );
  assert.equal(layout.mode, 'UNAVAILABLE');
  assert.equal(layout.allSeats.length, 0);
  assert.equal(layout.seats3D.length, 0);
});

test('classifies provisional row map honestly when grid coordinates are absent', () => {
  const raw = makeSampleSeatMap();
  raw.seats = raw.seats.map((s) => ({ ...s, gridRowId: '', gridSeatNumber: '' }));
  const layout = buildDistrictSeatLayout(raw);
  assert.equal(layout.mode, 'PROVISIONAL_ROW_MAP');
  assert.equal(layout.allSeats.length, 8);
  assert.equal(layout.seats3D.length, 8);
});

test('places cheaper front rows closest to screen even when provider numbers premium tier as area_num 1 (PVR Heritage RSL pattern)', () => {
  const pvrInverted = makeSampleSeatMap({
    cinemaName: 'PVR Heritage RSL, OMR, Chennai',
    screenName: 'AUDI 09',
    areas: [
      {
        areaCode: 'PE',
        areaNum: '1',
        name: 'PE',
        price: 202.07,
        ticketType: 'PE',
        availableCount: 4,
        totalCount: 4,
      },
      {
        areaCode: 'CC',
        areaNum: '2',
        name: 'CC',
        price: 59.32,
        ticketType: 'CC',
        availableCount: 2,
        totalCount: 2,
      },
    ],
    seats: [
      // Cheaper CC front row has higher gridRowId=10 (near screen)
      { label: 'A1', row: 'A', number: '1', areaCode: 'CC', areaNum: '2', gridRowId: '10', gridSeatNumber: '1', status: 'available' },
      { label: 'A2', row: 'A', number: '2', areaCode: 'CC', areaNum: '2', gridRowId: '10', gridSeatNumber: '2', status: 'available' },
      // More expensive PE rear rows have lower gridRowId=5..1 (toward back)
      { label: 'B1', row: 'B', number: '1', areaCode: 'PE', areaNum: '1', gridRowId: '5', gridSeatNumber: '1', status: 'available' },
      { label: 'B2', row: 'B', number: '2', areaCode: 'PE', areaNum: '1', gridRowId: '5', gridSeatNumber: '2', status: 'available' },
      { label: 'J1', row: 'J', number: '1', areaCode: 'PE', areaNum: '1', gridRowId: '1', gridSeatNumber: '1', status: 'available' },
      { label: 'J2', row: 'J', number: '2', areaCode: 'PE', areaNum: '1', gridRowId: '1', gridSeatNumber: '2', status: 'available' },
    ],
    availableSeatsCount: 6,
    totalSeatsCount: 6,
  });

  const layout = buildDistrictSeatLayout(pvrInverted);
  assert.deepEqual(
    layout.sections.map((s) => s.name),
    ['CC', 'PE'],
    'Front cheaper CC tier must appear closest to SCREEN before elevated PE tier',
  );
  assert.deepEqual(
    layout.sections[1].rows.map((r) => r.rowLabel),
    ['B', 'J'],
    'Rows must progress front-to-back from B toward rear row J',
  );

  const rowA = layout.seats3D.find((s) => s.id === 'A1')!;
  const rowJ = layout.seats3D.find((s) => s.id === 'J1')!;
  assert.ok(rowJ.z > rowA.z && rowJ.y > rowA.y, 'Rear row J must sit farther and higher than front row A in 3D');
});

test('verifies live Sangam Cinemas D LOUNGE & PADMAM layouts: row order, asymmetric aisles, and partial payload honesty', () => {
  // Representative live fixture matching Sangam Cinemas D LOUNGE 4K RGB LASER (Kilpauk, Chennai)
  const dLounge = makeSampleSeatMap({
    districtCinemaId: '1037033',
    districtShowId: '35347__1795352400__3__1829',
    cinemaName: 'Sangam Cinemas (4K RGB Laser Dolby Atmos 64CH | Couple Sofa), Kilpauk, Chennai',
    screenName: 'D LOUNGE 4K RGB LASER',
    areas: [
      { areaCode: '10', areaNum: '3', name: 'EXECUTIVE', price: 183.8, ticketType: 'EXECUTIVE', availableCount: 0, totalCount: 108 },
      { areaCode: '20', areaNum: '2', name: 'CORPORATE', price: 183.8, ticketType: 'CORPORATE', availableCount: 18, totalCount: 156 },
      { areaCode: '30', areaNum: '1', name: 'BUDGET', price: 54.35, ticketType: 'BUDGET', availableCount: 12, totalCount: 22 },
    ],
    seats: [
      // BUDGET front right-block BB (cols 10..12) + BA with gap at col 9
      { label: 'BB1', row: 'BB', number: '1', areaCode: '30', areaNum: '1', gridRowId: '146', gridSeatNumber: '10', status: 'available' },
      { label: 'BB2', row: 'BB', number: '2', areaCode: '30', areaNum: '1', gridRowId: '146', gridSeatNumber: '11', status: 'available' },
      { label: 'BA1', row: 'BA', number: '1', areaCode: '30', areaNum: '1', gridRowId: '145', gridSeatNumber: '1', status: 'available' },
      { label: 'BA8', row: 'BA', number: '8', areaCode: '30', areaNum: '1', gridRowId: '145', gridSeatNumber: '8', status: 'available' },
      { label: 'BA9', row: 'BA', number: '9', areaCode: '30', areaNum: '1', gridRowId: '145', gridSeatNumber: '10', status: 'available' },
      // CORPORATE middle rows with asymmetric gap (7 -> 11)
      { label: 'CA7', row: 'CA', number: '7', areaCode: '20', areaNum: '2', gridRowId: '134', gridSeatNumber: '7', status: 'occupied' },
      { label: 'CA8', row: 'CA', number: '8', areaCode: '20', areaNum: '2', gridRowId: '134', gridSeatNumber: '11', status: 'available' },
      // EXECUTIVE rear rows (gridRowId 125..124)
      { label: 'EB6', row: 'EB', number: '6', areaCode: '10', areaNum: '3', gridRowId: '125', gridSeatNumber: '6', status: 'occupied' },
      { label: 'EA1', row: 'EA', number: '1', areaCode: '10', areaNum: '3', gridRowId: '124', gridSeatNumber: '1', status: 'occupied' },
    ],
    availableSeatsCount: 30,
    totalSeatsCount: 286,
  });

  const dLayout = buildDistrictSeatLayout(dLounge);
  assert.deepEqual(
    dLayout.sections.map((s) => s.name),
    ['BUDGET', 'CORPORATE', 'EXECUTIVE'],
    'Sangam D LOUNGE must order BUDGET closest to screen -> CORPORATE -> EXECUTIVE at rear',
  );
  assert.equal(dLayout.inventory.isPartialSeatPayload, true, 'Fixture subset vs 286 total must be flagged honestly');
  assert.ok(dLayout.aisleColumnIndices.includes(8), 'Gap at grid column 9 (0-based index 8) must be preserved');

  // Representative live fixture matching Sangam Cinemas PADMAM 4K RGB LASER (partial sold-out BUDGET omission)
  const padmam = makeSampleSeatMap({
    districtCinemaId: '1037033',
    districtShowId: '35347__1795366800__2__1883',
    cinemaName: 'Sangam Cinemas (4K RGB Laser Dolby Atmos 64CH | Couple Sofa), Kilpauk, Chennai',
    screenName: 'PADMAM 4K RGB LASER DOLBY ATMOS',
    areas: [
      { areaCode: '10', areaNum: '3', name: 'EXECUTIVE', price: 183.8, ticketType: 'EXECUTIVE', availableCount: 122, totalCount: 142 },
      { areaCode: '20', areaNum: '2', name: 'CORPORATE', price: 183.8, ticketType: 'CORPORATE', availableCount: 270, totalCount: 270 },
      { areaCode: '30', areaNum: '1', name: 'BUDGET', price: 54.35, ticketType: 'BUDGET', availableCount: 0, totalCount: 54 },
    ],
    seats: [
      // CORPORATE rows (132..141) closer to screen than EXECUTIVE rows (124..131)
      { label: 'CJ1', row: 'CJ', number: '1', areaCode: '20', areaNum: '2', gridRowId: '141', gridSeatNumber: '1', status: 'available' },
      { label: 'CA1', row: 'CA', number: '1', areaCode: '20', areaNum: '2', gridRowId: '132', gridSeatNumber: '1', status: 'available' },
      { label: 'EI1', row: 'EI -', number: '1', areaCode: '10', areaNum: '3', gridRowId: '131', gridSeatNumber: '3', status: 'available' },
      { label: 'EB1', row: 'EB', number: '1', areaCode: '10', areaNum: '3', gridRowId: '124', gridSeatNumber: '1', status: 'available' },
    ],
    availableSeatsCount: 392,
    totalSeatsCount: 466,
  });

  const pLayout = buildDistrictSeatLayout(padmam);
  assert.deepEqual(
    pLayout.sections.map((s) => s.name),
    ['CORPORATE', 'EXECUTIVE'],
    'Sangam PADMAM must place CORPORATE closer to screen and EXECUTIVE behind it',
  );
  assert.equal(pLayout.inventory.isPartialSeatPayload, true);
  assert.equal(pLayout.inventory.providerTotalSeats, 466);
  assert.equal(pLayout.omittedSoldOutSections.length, 1);
  assert.equal(pLayout.omittedSoldOutSections[0].name, 'BUDGET');
  assert.equal(pLayout.validation.verificationStatus, 'PARTIALLY_VERIFIED');
});

test('normalises AGS Cinemas area-local grid_row_id restart so cheaper front PEARL sits closest to screen', () => {
  const ags = makeSampleSeatMap({
    districtCinemaId: '10185',
    cinemaName: 'AGS Cinemas, OMR, Navlur, Chennai',
    screenName: 'SCREEN 1',
    areas: [
      { areaCode: '1', areaNum: '1', name: 'DIAMOND', price: 183.8, ticketType: 'DIAMOND', availableCount: 4, totalCount: 4 },
      { areaCode: '2', areaNum: '2', name: 'PEARL', price: 54.35, ticketType: 'PEARL', availableCount: 2, totalCount: 2 },
    ],
    seats: [
      // DIAMOND restarts gridRowId 1..2
      { label: 'A1', row: 'A', number: '1', areaCode: '1', areaNum: '1', gridRowId: '1', gridSeatNumber: '1', status: 'available' },
      { label: 'A2', row: 'A', number: '2', areaCode: '1', areaNum: '1', gridRowId: '1', gridSeatNumber: '2', status: 'available' },
      { label: 'B1', row: 'B', number: '1', areaCode: '1', areaNum: '1', gridRowId: '2', gridSeatNumber: '1', status: 'available' },
      { label: 'B2', row: 'B', number: '2', areaCode: '1', areaNum: '1', gridRowId: '2', gridSeatNumber: '2', status: 'available' },
      // PEARL ALSO starts gridRowId at 1 (collision with DIAMOND if treated globally!)
      { label: 'P1', row: 'P', number: '1', areaCode: '2', areaNum: '2', gridRowId: '1', gridSeatNumber: '1', status: 'available' },
      { label: 'P2', row: 'P', number: '2', areaCode: '2', areaNum: '2', gridRowId: '1', gridSeatNumber: '2', status: 'available' },
    ],
    availableSeatsCount: 6,
    totalSeatsCount: 6,
  });

  const layout = buildDistrictSeatLayout(ags);
  assert.equal(layout.validation.passed, true);
  assert.ok(layout.validation.issues.some((i) => i.code === 'AREA_LOCAL_ROW_IDS_NORMALISED'));
  assert.deepEqual(
    layout.sections.map((s) => s.name),
    ['PEARL', 'DIAMOND'],
    'Front PEARL tier must precede DIAMOND even when both restart gridRowId at 1',
  );
  assert.equal(layout.allSeats.length, 6);
});

test('merges duplicate area_code across distinct area_num blocks without colliding totals (PVR Sangam pattern)', () => {
  const pvrSangam = makeSampleSeatMap({
    districtCinemaId: '1023314',
    cinemaName: 'PVR Sangam, Andheri, Mumbai',
    screenName: 'AUDI 02',
    areas: [
      { areaCode: 'QR', areaNum: '3', name: 'PRIME', price: 320, ticketType: 'PRIME', availableCount: 2, totalCount: 86 },
      { areaCode: 'QR', areaNum: '4', name: 'PRIME', price: 320, ticketType: 'PRIME', availableCount: 2, totalCount: 120 },
    ],
    seats: [
      { label: 'G1', row: 'G', number: '1', areaCode: 'QR', areaNum: '3', gridRowId: '10', gridSeatNumber: '1', status: 'available' },
      { label: 'G2', row: 'G', number: '2', areaCode: 'QR', areaNum: '3', gridRowId: '10', gridSeatNumber: '2', status: 'available' },
      { label: 'H1', row: 'H', number: '1', areaCode: 'QR', areaNum: '4', gridRowId: '8', gridSeatNumber: '1', status: 'available' },
      { label: 'H2', row: 'H', number: '2', areaCode: 'QR', areaNum: '4', gridRowId: '8', gridSeatNumber: '2', status: 'available' },
    ],
    availableSeatsCount: 4,
    totalSeatsCount: 206,
  });

  const layout = buildDistrictSeatLayout(pvrSangam);
  assert.equal(layout.sections.length, 1);
  assert.equal(layout.sections[0].providerReportedTotalCount, 206);
  assert.equal(layout.allSeats.length, 4);
});

test('collapses multi-column empty aisles into proportional single aisles and preserves wheelchair + couple groups', () => {
  const wideAisle = makeSampleSeatMap({
    cinemaName: 'M.R. Theatre, Tambaram, Chennai',
    screenName: 'SCREEN 1',
    areas: [
      { areaCode: '10', areaNum: '1', name: 'ELITE', price: 180, ticketType: 'ELITE', availableCount: 4, totalCount: 4 },
    ],
    seats: [
      // Left block cols 1..2, 4-col empty canyon cols 3..6, right block cols 7..8
      { label: 'A1', row: 'A', number: '1', areaCode: '10', areaNum: '1', gridRowId: '10', gridSeatNumber: '1', status: 'available', accessibleRole: 'wheelchair' },
      { label: 'A2', row: 'A', number: '2', areaCode: '10', areaNum: '1', gridRowId: '10', gridSeatNumber: '2', status: 'available', accessibleRole: 'wheelchair_companion' },
      { label: 'A3', row: 'A', number: '3', areaCode: '10', areaNum: '1', gridRowId: '10', gridSeatNumber: '7', status: 'available', isBestSeat: true },
      { label: 'A4', row: 'A', number: '4', areaCode: '10', areaNum: '1', gridRowId: '10', gridSeatNumber: '8', status: 'available', isBestSeat: true },
    ],
    seatGroups: [[
      { areaNum: '1', gridRowId: '10', gridSeatNumber: '7' },
      { areaNum: '1', gridRowId: '10', gridSeatNumber: '8' },
    ]],
    availableSeatsCount: 4,
    totalSeatsCount: 4,
  });

  const layout = buildDistrictSeatLayout(wideAisle);
  const aisleTracks = layout.columnTracks.filter((t) => t.type === 'aisle');
  assert.equal(aisleTracks.length, 1, '4 consecutive empty columns should collapse into 1 proportional aisle track');
  assert.ok(aisleTracks[0].widthFactor > 0.5 && aisleTracks[0].widthFactor <= 1.6);
  assert.equal(layout.seatsById['A1'].accessibleRole, 'wheelchair');
  assert.equal(layout.seats3D.find((s) => s.id === 'A1')?.category, 'ACCESSIBLE');
  assert.ok(layout.seatsById['A3'].coupleGroupId && layout.seatsById['A3'].coupleGroupId === layout.seatsById['A4'].coupleGroupId);
  assert.equal(layout.validation.metrics.wheelchairSeatCount, 2);
  assert.equal(layout.validation.metrics.coupleGroupCount, 1);
  assert.equal(layout.validation.metrics.bestSeatCount, 2);
});

test('keeps omitted-occupied placeholders in 300-cap truncated feeds strictly non-bookable and outside seatsById', () => {
  const truncated = makeSampleSeatMap({
    areas: [
      { areaCode: '20', areaNum: '1', name: 'CORPORATE', price: 183.8, ticketType: 'CORPORATE', availableCount: 14, totalCount: 18 },
    ],
    seats: [
      // Row CA has only cols 1 and 6 returned (cols 2..5 omitted due to provider cap)
      { label: 'CA1', row: 'CA', number: '1', areaCode: '20', areaNum: '1', gridRowId: '20', gridSeatNumber: '1', status: 'available' },
      { label: 'CA6', row: 'CA', number: '6', areaCode: '20', areaNum: '1', gridRowId: '20', gridSeatNumber: '6', status: 'available' },
      // Two reference rows (CB & CC) confirm cols 1..6 are genuine physical seat columns
      ...[1, 2, 3, 4, 5, 6].map((c) => ({
        label: `CB${c}`, row: 'CB', number: String(c), areaCode: '20', areaNum: '1', gridRowId: '21', gridSeatNumber: String(c), status: 'available' as const,
      })),
      ...[1, 2, 3, 4, 5, 6].map((c) => ({
        label: `CC${c}`, row: 'CC', number: String(c), areaCode: '20', areaNum: '1', gridRowId: '22', gridSeatNumber: String(c), status: 'available' as const,
      })),
    ],
    availableSeatsCount: 14,
    totalSeatsCount: 18,
  });

  const layout = buildDistrictSeatLayout(truncated);
  assert.equal(layout.allSeats.length, 14, 'Never fabricate bookable seats into allSeats');
  assert.equal(Object.keys(layout.seatsById).length, 14, 'Never fabricate seats into seatsById');
  assert.equal(layout.seats3D.length, 14, '3D seat count stays strictly 1:1 with real provider seats');
  const rowCA = layout.sections[0].rows.find((r) => r.rowLabel === 'CA')!;
  assert.deepEqual(rowCA.omittedOccupiedCols, [1, 2, 3, 4]);
});
