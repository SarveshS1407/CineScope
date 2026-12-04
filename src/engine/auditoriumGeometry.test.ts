import test from 'node:test';
import assert from 'node:assert/strict';
import type { AuditoriumSpec } from '../domain/types';
import {
  computeAuditoriumDimensions,
  computeFirstPersonCameraPose,
  computeSeatViewMetrics,
  generateSeatsForAuditorium,
  recommendSeatsDeterministically,
  SEATED_EYE_HEIGHT_METERS,
} from './auditoriumGeometry';
import { CinemaReconstructionEngine } from './reconstructionEngine';

const imaxSpec: AuditoriumSpec = {
  id: 'test-audi-imax',
  cinemaId: 'test-cin-1',
  name: 'Screen 1 · IMAX',
  screenNumber: 1,
  format: 'IMAX 2D',
  projectionSystem: 'IMAX Laser',
  screenCurvature: 'Deep Curved IMAX',
  rows: 9,
  seatsPerRow: 12,
  rowSpacing: 1.05,
  seatSpacing: 0.68,
  floorSlopeDeg: 13.5,
  aisleAfterColumns: [6],
  screenWidth: 18,
  screenHeight: 9.5,
  screenElevation: 1.7,
  screenZ: -5.5,
  firstRowZ: 2.5,
  reclinerRowsFromBack: 1,
  primeRowStart: 4,
  accessibleSeatCoords: [],
  reconstructionConfidence: 'VERIFIED',
  geometryClassification: 'VERIFIED_PHYSICAL',
  reconstructionSource: 'Unit test geometry fixture',
  lastVerifiedDate: '2026-11-21',
  modelReference: 'test-imax-v1',
  audioSpec: {
    audioTechnology: 'IMAX 12-Channel',
    channelConfiguration: null,
    verifiedSpeakerCount: null,
    speakerCountVerified: false,
    frontSpeakers: null,
    surroundSpeakers: null,
    overheadSpeakers: null,
    subwooferConfig: null,
    acousticNotes: 'Not verified',
  },
};

const estimatedSpec: AuditoriumSpec = {
  ...imaxSpec,
  id: 'test-audi-estimated',
  name: 'Screen 2 · Standard',
  screenNumber: 2,
  format: '2D Standard',
  reconstructionConfidence: 'ESTIMATED',
  geometryClassification: 'ESTIMATED_RECONSTRUCTION',
};

test('generates exact seat count with rising inclined floor coordinates and central aisle gap', () => {
  const { seats, walkways } = generateSeatsForAuditorium(imaxSpec, 440, new Set(['D5', 'D6']));
  assert.equal(seats.length, imaxSpec.rows * imaxSpec.seatsPerRow);
  assert.ok(walkways.length >= 3, 'Should include left, right, and central walkways');

  const rowA = seats.find((s) => s.id === 'A6')!;
  const rowF = seats.find((s) => s.id === 'F6')!;
  assert.ok(rowF.y > rowA.y, 'Rear rows must sit higher on inclined floor');
  assert.ok(rowF.z > rowA.z, 'Rear rows must sit further from screen');

  const leftOfAisle = seats.find((s) => s.id === 'E6')!;
  const rightOfAisle = seats.find((s) => s.id === 'E7')!;
  assert.ok(
    rightOfAisle.x - leftOfAisle.x > imaxSpec.seatSpacing + 0.8,
    'Central aisle gap must separate seats 6 and 7',
  );

  const occupiedSeat = seats.find((s) => s.id === 'D5')!;
  assert.equal(occupiedSeat.status, 'OCCUPIED');

  const reclinerSeat = seats.find((s) => s.id === 'I6')!;
  assert.equal(reclinerSeat.category, 'RECLINER');
});

test('first-person view metrics reflect exact 3D seat geometry and viewing angles', () => {
  const { seats } = generateSeatsForAuditorium(imaxSpec, 440);
  const frontCorner = seats.find((s) => s.id === 'A1')!;
  const midCenter = seats.find((s) => s.id === 'F6')!;

  const frontMetrics = computeSeatViewMetrics(frontCorner, imaxSpec);
  const centerMetrics = computeSeatViewMetrics(midCenter, imaxSpec);

  assert.equal(
    frontMetrics.eyePosition.y,
    Number((frontCorner.y + SEATED_EYE_HEIGHT_METERS).toFixed(2)),
  );
  assert.ok(centerMetrics.distanceMeters > frontMetrics.distanceMeters);
  assert.ok(centerMetrics.horizontalAngleDeg < frontMetrics.horizontalAngleDeg);
  assert.ok(centerMetrics.verticalAngleDeg < frontMetrics.verticalAngleDeg);
  assert.ok(centerMetrics.qualityScore > frontMetrics.qualityScore);
});

test('deterministic Seat Advisor never recommends occupied seats and respects contiguous group size', () => {
  const occupied = new Set(['E5', 'E6', 'F5', 'F6', 'F7']);
  const { seats } = generateSeatsForAuditorium(imaxSpec, 440, occupied);

  const bestGroup = recommendSeatsDeterministically(seats, imaxSpec, 'best_overall', 3);
  assert.ok(bestGroup.length > 0);
  for (const candidate of bestGroup) {
    assert.equal(candidate.seatIds.length, 3);
    for (const id of candidate.seatIds) {
      assert.equal(occupied.has(id), false, `Occupied seat ${id} must never be recommended`);
    }
  }

  const premium = recommendSeatsDeterministically(seats, imaxSpec, 'premium', 2);
  assert.ok(premium.length > 0);
  assert.equal(premium[0].category, 'RECLINER');
});

test('CinemaReconstructionEngine caches base models and computes valid auditorium dimensions', () => {
  const engine = new CinemaReconstructionEngine();
  const dims = computeAuditoriumDimensions(imaxSpec);
  assert.ok(dims.width > imaxSpec.screenWidth);
  assert.ok(dims.ceilingHeight > imaxSpec.screenElevation + imaxSpec.screenHeight);

  const model1 = engine.reconstruct(imaxSpec);
  const model2 = engine.reconstruct(imaxSpec);
  assert.equal(model1, model2);
  assert.equal(engine.getCachedModelCount(), 1);
});

test('first-person camera pose uses exact seat 3D coordinates and distinguishes verified vs estimated specs', () => {
  const { seats } = generateSeatsForAuditorium(imaxSpec, 440);
  const frontLeft = seats.find((s) => s.id === 'A2')!;
  const rearCenter = seats.find((s) => s.id === 'I6')!;

  const poseFront = computeFirstPersonCameraPose(frontLeft, imaxSpec);
  const poseRear = computeFirstPersonCameraPose(rearCenter, imaxSpec);

  assert.equal(poseFront.seatId, 'A2');
  assert.equal(poseFront.eyePosition.x, frontLeft.x);
  assert.equal(
    poseFront.eyePosition.y,
    Number((frontLeft.y + SEATED_EYE_HEIGHT_METERS).toFixed(3)),
  );
  assert.equal(poseFront.screenTarget.x, 0);
  assert.equal(poseFront.screenTarget.z, imaxSpec.screenZ);
  assert.equal(poseFront.isEstimatedGeometry, false);

  assert.ok(poseRear.eyePosition.y > poseFront.eyePosition.y, 'Rear eye position must be higher');
  assert.ok(poseRear.eyePosition.z > poseFront.eyePosition.z, 'Rear eye position must be farther back');

  const { seats: estSeats } = generateSeatsForAuditorium(estimatedSpec, 320);
  const estPose = computeFirstPersonCameraPose(estSeats[0], estimatedSpec);
  assert.equal(estPose.isEstimatedGeometry, true);
});
