import test from 'node:test';
import assert from 'node:assert/strict';
import type { AuditoriumSpec } from '../domain/types';
import {
  computeScreenContentFit,
  cycleVisualAsset,
  getCompatibleVisualAssets,
  LIGHTING_PRESET_LIST,
  SCREEN_VISUAL_ASSETS,
  selectContextAwareVariant,
} from './visualVariationEngine';

const imaxHall: AuditoriumSpec = {
  id: 'test-imax',
  cinemaId: 'test-c1',
  name: 'IMAX Screen',
  screenNumber: 1,
  format: 'IMAX 2D',
  projectionSystem: 'IMAX Laser',
  screenCurvature: 'Deep Curved IMAX',
  rows: 9,
  seatsPerRow: 12,
  rowSpacing: 1.05,
  seatSpacing: 0.68,
  floorSlopeDeg: 13,
  aisleAfterColumns: [6],
  screenWidth: 18,
  screenHeight: 9.5,
  screenElevation: 1.7,
  screenZ: -5.5,
  firstRowZ: 2.5,
  reclinerRowsFromBack: 1,
  primeRowStart: 4,
  accessibleSeatCoords: [],
  reconstructionConfidence: 'ESTIMATED',
  geometryClassification: 'ESTIMATED_RECONSTRUCTION',
  reconstructionSource: 'Unit test fixture',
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

const standardHall: AuditoriumSpec = {
  ...imaxHall,
  id: 'test-std',
  name: 'Standard Screen',
  format: '2D Standard',
  screenWidth: 12,
  screenHeight: 5.5,
};

test('visual registry ships 11 distinct licensed screen appearances and 5 lighting presets', () => {
  assert.equal(SCREEN_VISUAL_ASSETS.length, 11);
  assert.equal(LIGHTING_PRESET_LIST.length, 5);
  const ids = new Set(SCREEN_VISUAL_ASSETS.map((a) => a.id));
  assert.equal(ids.size, 11);
  for (const asset of SCREEN_VISUAL_ASSETS) {
    assert.ok(asset.license.includes('Original Procedural Asset'));
    assert.ok(asset.visualParams.roughness >= 0.72 && asset.visualParams.roughness <= 0.9);
  }
});

test('non-IMAX 2D standard hall never receives IMAX large-format visual preset', () => {
  const compatible = getCompatibleVisualAssets(standardHall);
  assert.equal(
    compatible.some((a) => a.stylePreset === 'IMAX_LARGE_FORMAT'),
    false,
  );
});

test('context-aware auto-selection avoids immediate repeats and respects saved preferences', () => {
  const first = selectContextAwareVariant({ spec: imaxHall, seed: 4 });
  const second = selectContextAwareVariant({
    spec: imaxHall,
    lastAssetId: first.id,
    seed: 4,
  });
  assert.notEqual(second.id, first.id);

  const preferred = selectContextAwareVariant({
    spec: imaxHall,
    lastAssetId: 'warm_cinematic_scene',
    preferredAssetId: 'warm_cinematic_scene',
    seed: 9,
  });
  assert.equal(preferred.id, 'warm_cinematic_scene');
});

test('manual cycling (next, prev, shuffle) returns valid distinct variants without mutating physical spec', () => {
  const origW = imaxHall.screenWidth;
  const origH = imaxHall.screenHeight;
  const compatible = getCompatibleVisualAssets(imaxHall);

  const next = cycleVisualAsset(compatible, compatible[0].id, 'next');
  assert.equal(next.id, compatible[1].id);
  const prev = cycleVisualAsset(compatible, next.id, 'prev');
  assert.equal(prev.id, compatible[0].id);
  const shuffled = cycleVisualAsset(compatible, compatible[0].id, 'shuffle', 0.42);
  assert.notEqual(shuffled.id, compatible[0].id);

  assert.equal(imaxHall.screenWidth, origW);
  assert.equal(imaxHall.screenHeight, origH);
});

test('computeScreenContentFit preserves aspect ratio via letterbox/pillarbox without distorting physical screen', () => {
  const letterbox = computeScreenContentFit(1024, 538, 2.39);
  assert.equal(letterbox.letterboxed, true);
  assert.equal(letterbox.drawW, 1024);
  assert.ok(letterbox.drawY > 0);

  const pillarbox = computeScreenContentFit(1024, 428, 1.85);
  assert.equal(pillarbox.pillarboxed, true);
  assert.equal(pillarbox.drawH, 428);
  assert.ok(pillarbox.drawX > 0);
});
