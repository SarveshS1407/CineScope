import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPhysicalAuditoriumId,
  evaluateSeatInspectionResult,
  mapSeatInspectionError,
  validateScreeningSelection,
} from './seatInspection';
import { ApiResponseError } from '../services/apiClient';
import type { DistrictSeatMapResult } from '../server/districtMcp/types';

function makeLiveSeatMap(overrides?: Partial<DistrictSeatMapResult>): DistrictSeatMapResult {
  return {
    districtCinemaId: '1022289',
    districtShowId: '23392',
    tempTransId: 'tx-100',
    movieTitle: 'Aakasamlo Oka Tara',
    cinemaName: 'PVR VR Chennai',
    screenName: 'AUDI 03',
    language: 'Telugu',
    format: '2D',
    showDateTimeIso: '2026-11-21T16:30:00.000Z',
    freeSeating: false,
    maxTickets: 10,
    areas: [
      {
        areaCode: 'PE',
        areaNum: '2',
        name: 'PE',
        price: 202.49,
        ticketType: 'PE',
        availableCount: 2,
        totalCount: 3,
      },
    ],
    availableSeatsCount: 2,
    totalSeatsCount: 3,
    availabilityState: 'AVAILABLE',
    seats: [
      { label: 'A1', row: 'A', number: '1', areaCode: 'PE', areaNum: '2', gridRowId: '10', gridSeatNumber: '1', status: 'available' },
      { label: 'A2', row: 'A', number: '2', areaCode: 'PE', areaNum: '2', gridRowId: '10', gridSeatNumber: '2', status: 'available' },
      { label: 'A3', row: 'A', number: '3', areaCode: 'PE', areaNum: '2', gridRowId: '10', gridSeatNumber: '3', status: 'occupied' },
    ],
    sourceProvider: 'district_mcp',
    retrievedAt: '2026-11-21T10:00:00.000Z',
    freshness: 'LIVE',
    ...overrides,
  };
}

test('validates screening selection and builds deterministic physical auditorium IDs', () => {
  const ok = validateScreeningSelection({
    movieId: '203295',
    cinemaId: '1022289',
    showtimeId: '23392',
    screenName: 'AUDI 03',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.auditoriumId, 'aud:1022289:audi-03');
  }

  // Same physical screen for a different movie resolves the exact same auditoriumId
  assert.equal(
    buildPhysicalAuditoriumId('1022289', 'AUDI 03'),
    buildPhysicalAuditoriumId('1022289', 'Audi 03'),
  );
  // Different physical screen at same cinema resolves a distinct auditoriumId
  assert.notEqual(
    buildPhysicalAuditoriumId('1022289', 'AUDI 03'),
    buildPhysicalAuditoriumId('1022289', 'AUDI 04'),
  );

  const missingShow = validateScreeningSelection({
    movieId: '203295',
    cinemaId: '1022289',
    showtimeId: '',
  });
  assert.equal(missingShow.valid, false);
});

test('accepts matching live seat inventory with available seats', () => {
  const res = evaluateSeatInspectionResult(makeLiveSeatMap(), {
    cinemaId: '1022289',
    showtimeId: '23392',
  });
  assert.equal(res.status, 'success');
  assert.equal(res.canOpenSeatMap, true);
  assert.equal(res.availableSeatsCount, 2);
  assert.equal(res.totalSeatsCount, 3);
});

test('rejects mismatched screening ID to prevent stale cross-movie inventory', () => {
  const res = evaluateSeatInspectionResult(
    makeLiveSeatMap({ districtShowId: 'OTHER-SHOW-999' }),
    { cinemaId: '1022289', showtimeId: '23392' },
  );
  assert.equal(res.status, 'error');
  assert.equal(res.canOpenSeatMap, false);
  assert.equal(res.seatMap, null);
  assert.equal(res.message, "We couldn't retrieve seat availability. Please try again.");
});

test('classifies sold-out show with 0 available seats honestly', () => {
  const soldOut = makeLiveSeatMap({
    availableSeatsCount: 0,
    availabilityState: 'SOLD_OUT',
    seats: [
      { label: 'A1', row: 'A', number: '1', areaCode: 'PE', areaNum: '2', gridRowId: '10', gridSeatNumber: '1', status: 'occupied' },
      { label: 'A2', row: 'A', number: '2', areaCode: 'PE', areaNum: '2', gridRowId: '10', gridSeatNumber: '2', status: 'occupied' },
    ],
  });
  const res = evaluateSeatInspectionResult(soldOut, {
    cinemaId: '1022289',
    showtimeId: '23392',
  });
  assert.equal(res.status, 'sold_out');
  assert.equal(res.availableSeatsCount, 0);
  assert.equal(res.message, 'No seats are currently available for this show.');
  assert.equal(res.canOpenSeatMap, true);
});

test('classifies missing/unavailable inventory honestly without fabricating seats', () => {
  const unavailable = makeLiveSeatMap({
    freshness: 'UNAVAILABLE',
    seats: [],
    areas: [],
    error: 'Upstream feed did not return seating.',
  });
  const res = evaluateSeatInspectionResult(unavailable, {
    cinemaId: '1022289',
    showtimeId: '23392',
  });
  assert.equal(res.status, 'unavailable');
  assert.equal(res.canOpenSeatMap, false);
  assert.equal(res.message, 'Seat availability is currently unavailable for this screening.');
});

test('classifies provider authentication error as retryable failure', () => {
  const authFailed = makeLiveSeatMap({
    freshness: 'UNAVAILABLE',
    seats: [],
    error: 'HTTP 401 Unauthorized: provider token rejected',
  });
  const res = evaluateSeatInspectionResult(authFailed, {
    cinemaId: '1022289',
    showtimeId: '23392',
  });
  assert.equal(res.status, 'error');
  assert.equal(res.canOpenSeatMap, false);
  assert.equal(res.message, "We couldn't retrieve seat availability. Please try again.");
});

test('maps API timeout, HTML fallback, and invalid screening 400/404 errors properly', () => {
  const timeoutErr = new ApiResponseError({
    userMessage: 'Timed out',
    status: 408,
    contentType: '',
    endpoint: '/api/district-mcp/shows/1/2/seats',
    isTimeout: true,
  });
  assert.equal(mapSeatInspectionError(timeoutErr).status, 'error');
  assert.equal(
    mapSeatInspectionError(timeoutErr).message,
    "We couldn't retrieve seat availability. Please try again.",
  );

  const htmlErr = new ApiResponseError({
    userMessage: 'HTML fallback',
    status: 200,
    contentType: 'text/html',
    endpoint: '/api/district-mcp/shows/1/2/seats',
    isHtmlFallback: true,
  });
  assert.equal(mapSeatInspectionError(htmlErr).status, 'error');

  const invalidScreeningErr = new ApiResponseError({
    userMessage: 'Valid cinemaId and sessionId are required.',
    status: 400,
    contentType: 'application/json',
    endpoint: '/api/district-mcp/shows/invalid/seats',
  });
  assert.equal(mapSeatInspectionError(invalidScreeningErr).status, 'unavailable');
  assert.equal(
    mapSeatInspectionError(invalidScreeningErr).message,
    'Seat availability is currently unavailable for this screening.',
  );
});
