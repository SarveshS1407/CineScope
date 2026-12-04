import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AVAILABILITY_SYSTEM,
  classifyTimeOfDaySlot,
  deriveShowAvailability,
  format24hTo12h,
  matchesPriceRangeFilter,
} from './showtimeAvailability';
import type { AuditoriumSpec, Show } from './types';

const baseAudi: AuditoriumSpec = {
  id: 'aud-1',
  cinemaId: 'cin-1',
  screenNumber: 1,
  name: 'Screen 1 IMAX',
  format: 'IMAX 2D',
  projectionSystem: 'IMAX Laser',
  audioSpec: {
    audioTechnology: 'IMAX 12-Channel',
    channelConfiguration: '12.0',
    verifiedSpeakerCount: null,
    speakerCountVerified: false,
    frontSpeakers: null,
    surroundSpeakers: null,
    overheadSpeakers: null,
    subwooferConfig: null,
    acousticNotes: 'Estimated',
  },
  rows: 10,
  seatsPerRow: 10,
  screenWidth: 18,
  screenHeight: 10,
  screenElevation: 1.5,
  screenZ: -8,
  firstRowZ: -2,
  rowSpacing: 1.2,
  seatSpacing: 0.8,
  floorSlopeDeg: 14,
  aisleAfterColumns: [5],
  reclinerRowsFromBack: 1,
  primeRowStart: 3,
  accessibleSeatCoords: [],
  reconstructionConfidence: 'ESTIMATED',
  reconstructionSource: 'Test',
  lastVerifiedDate: '2026-11-21',
  modelReference: 'test',
};

const baseShow: Show = {
  id: 'show-1',
  movieId: 'mov-1',
  cinemaId: 'cin-1',
  auditoriumId: 'aud-1',
  date: '2026-11-21',
  startTime: '18:30',
  language: 'Tamil',
  format: 'IMAX 2D',
  basePrice: 380,
  availabilityLabel: 'Available',
  initialOccupiedSeats: ['A1', 'A2'],
  dataState: 'LIVE',
};

describe('showtimeAvailability domain logic', () => {
  it('never marks unverified SAMPLE shows as green AVAILABLE', () => {
    const sampleShow: Show = { ...baseShow, dataState: 'SAMPLE' };
    const result = deriveShowAvailability(sampleShow, baseAudi);
    assert.equal(result.status, 'UNAVAILABLE');
    assert.equal(result.remainingSeats, null);
    assert.notEqual(result.status, 'AVAILABLE');
    assert.notEqual(result.status, 'SOLD_OUT');
  });

  it('derives AVAILABLE, FAST_FILLING, LIMITED, and SOLD_OUT from verified LIVE inventory', () => {
    assert.equal(deriveShowAvailability(baseShow, baseAudi).status, 'AVAILABLE');

    const fastShow: Show = { ...baseShow, availabilityLabel: 'Filling Fast' };
    assert.equal(deriveShowAvailability(fastShow, baseAudi).status, 'FAST_FILLING');

    const limitedShow: Show = { ...baseShow, availabilityLabel: 'Almost Full' };
    assert.equal(deriveShowAvailability(limitedShow, baseAudi).status, 'LIMITED');

    const soldOutShow: Show = { ...baseShow, availabilityLabel: 'Sold Out' };
    assert.equal(deriveShowAvailability(soldOutShow, baseAudi).status, 'SOLD_OUT');
    assert.equal(AVAILABILITY_SYSTEM.SOLD_OUT.bookable, false);
    assert.equal(AVAILABILITY_SYSTEM.UNAVAILABLE.bookable, true);
  });

  it('classifies Morning, Afternoon, Evening, and Night timings accurately', () => {
    assert.equal(classifyTimeOfDaySlot('09:30'), 'MORNING');
    assert.equal(classifyTimeOfDaySlot('14:15'), 'AFTERNOON');
    assert.equal(classifyTimeOfDaySlot('18:45'), 'EVENING');
    assert.equal(classifyTimeOfDaySlot('22:35'), 'NIGHT');
    assert.equal(format24hTo12h('22:35'), '10:35 PM');
    assert.equal(format24hTo12h('09:05'), '9:05 AM');
  });

  it('filters ticket prices across configured ranges', () => {
    assert.equal(matchesPriceRangeFilter(175, 'UNDER_200'), true);
    assert.equal(matchesPriceRangeFilter(350, '200_400'), true);
    assert.equal(matchesPriceRangeFilter(520, '400_700'), true);
    assert.equal(matchesPriceRangeFilter(900, 'ABOVE_700'), true);
    assert.equal(matchesPriceRangeFilter(null, 'UNDER_200'), false);
  });
});
