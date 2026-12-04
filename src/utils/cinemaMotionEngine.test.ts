import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CINEMA_PARTICLE_KINDS,
  CINEMA_CRAFT_FACTS,
  CINEMA_MOTION_CONFIG,
  CINEMA_MOTION_TIMING,
  SESSION_ACCENT_THEMES,
  advanceLogoTapSequence,
  buildSeatGroupPreviewLayout,
  computeGenieScrollTransform,
  computeLiquidCursorState,
  computeMagneticOffset,
  computePosterTilt,
  constrainArtworkAccentColor,
  generateDisintegrationParticles,
  generateReformationParticles,
  getNextSessionAccentTheme,
  isSensitiveInteractiveElement,
  pickCinemaCraftFact,
  pickNextParticleKind,
  resolveContextualTrailSymbols,
  resolveMotionDeviceTier,
  resolveParticleSizePx,
  resolveSessionAccentTheme,
  shouldAdvanceDynamicAccent,
  shouldShowCursorSpotlight,
  shouldSpawnParticle,
  shouldSpawnScrollParticle,
  validateBookingForTicketPreview,
} from './cinemaMotionEngine';

test('session accent palette provides 5 curated Cinema Midnight modes with no purple primary', () => {
  assert.equal(SESSION_ACCENT_THEMES.length, 5);
  const ids = SESSION_ACCENT_THEMES.map((t) => t.id);
  assert.deepEqual(ids, [
    'cinema_coral',
    'champagne_premiere',
    'teal_film',
    'midnight_blue',
    'warm_burgundy',
  ]);

  const defaultTheme = resolveSessionAccentTheme(null, 0);
  assert.equal(defaultTheme.id, 'cinema_coral');
  assert.equal(defaultTheme.accent, '#FF6B61');

  // Explicit stored id restores exact session theme
  const stored = resolveSessionAccentTheme('champagne_premiere', 0);
  assert.equal(stored.id, 'champagne_premiere');
  assert.equal(stored.accent, '#D9B779');

  const burgundy = resolveSessionAccentTheme('warm_burgundy', 0);
  assert.equal(burgundy.id, 'warm_burgundy');
  assert.equal(burgundy.accent, '#C95D6D');

  // Cycling rotates cleanly across all 5 curated modes
  const next = getNextSessionAccentTheme(SESSION_ACCENT_THEMES[SESSION_ACCENT_THEMES.length - 1].id);
  assert.equal(next.id, SESSION_ACCENT_THEMES[0].id);

  assert.ok(CINEMA_MOTION_TIMING.microMs >= 100 && CINEMA_MOTION_TIMING.microMs <= 200);
  assert.ok(CINEMA_MOTION_TIMING.hoverMs >= 180 && CINEMA_MOTION_TIMING.hoverMs <= 300);
});

test('dynamic accent auto-shift respects enabled toggle, reduced motion, and minimum interval', () => {
  assert.equal(
    shouldAdvanceDynamicAccent({
      enabled: true,
      reducedMotion: false,
      nowMs: 100_000,
      lastChangeMs: 20_000,
      intervalMs: 75_000,
    }),
    true,
  );
  assert.equal(
    shouldAdvanceDynamicAccent({
      enabled: false,
      reducedMotion: false,
      nowMs: 200_000,
      lastChangeMs: 0,
    }),
    false,
  );
  assert.equal(
    shouldAdvanceDynamicAccent({
      enabled: true,
      reducedMotion: true,
      nowMs: 200_000,
      lastChangeMs: 0,
    }),
    false,
  );
  assert.equal(
    shouldAdvanceDynamicAccent({
      enabled: true,
      reducedMotion: false,
      nowMs: 40_000,
      lastChangeMs: 0,
      intervalMs: 75_000,
    }),
    false,
  );
});

test('particle throttling, 12-icon vocabulary, and desktop scroll trail sizes (20-36px) behave accurately', () => {
  assert.equal(ALL_CINEMA_PARTICLE_KINDS.length, 12);

  const base = {
    nowMs: 1000,
    lastSpawnMs: 800,
    dx: 60,
    dy: 0,
    activeCount: 2,
    maxActive: 10,
    zone: 'active' as const,
    isTouch: false,
    reducedMotion: false,
    lowPowerMode: false,
  };

  assert.equal(shouldSpawnParticle(base), true);
  assert.equal(shouldSpawnParticle({ ...base, reducedMotion: true }), false);
  assert.equal(shouldSpawnParticle({ ...base, lowPowerMode: true }), false);
  assert.equal(shouldSpawnParticle({ ...base, zone: 'disabled' }), false);
  assert.equal(shouldSpawnParticle({ ...base, activeCount: 10 }), false);
  assert.equal(shouldSpawnParticle({ ...base, nowMs: 850 }), false);
  assert.equal(shouldSpawnParticle({ ...base, dx: 12, dy: 5 }), false);
  assert.equal(shouldSpawnParticle({ ...base, isTouch: true, nowMs: 950 }), false);
  assert.equal(shouldSpawnParticle({ ...base, isTouch: true, nowMs: 1200 }), true);

  // Scroll trail throttling
  const scrollBase = {
    nowMs: 1000,
    lastSpawnMs: 700,
    scrollDeltaPx: 150,
    activeCount: 2,
    maxActive: 10,
    isTouch: false,
    reducedMotion: false,
    lowPowerMode: false,
    inDisabledView: false,
  };
  assert.equal(shouldSpawnScrollParticle(scrollBase), true);
  assert.equal(shouldSpawnScrollParticle({ ...scrollBase, scrollDeltaPx: 40 }), false);
  assert.equal(shouldSpawnScrollParticle({ ...scrollBase, nowMs: 800 }), false);
  assert.equal(shouldSpawnScrollParticle({ ...scrollBase, inDisabledView: true }), false);
  assert.equal(shouldSpawnScrollParticle({ ...scrollBase, reducedMotion: true }), false);

  // Desktop scroll icon size stays clearly visible in 24..34px, with rare 36px showcase icon
  for (let i = 0; i < 18; i++) {
    const s = resolveParticleSizePx(i, 'scroll');
    assert.ok(s >= 24 && s <= 36, `Expected scroll size 24..36, got ${s}`);
  }
  assert.equal(resolveParticleSizePx(9, 'scroll'), 36);
  for (let i = 0; i < 7; i++) {
    const cursorSize = resolveParticleSizePx(i, 'cursor');
    assert.ok(cursorSize >= 20 && cursorSize <= 32, `Expected cursor size 20..32, got ${cursorSize}`);
  }

  // Poster tilt clamps safely and computes centered glare
  const centerTilt = computePosterTilt(0, 0);
  assert.deepEqual(centerTilt, { rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 });
  const extremeTilt = computePosterTilt(5, -4, 4.5);
  assert.equal(extremeTilt.rotateX, 4.5);
  assert.equal(extremeTilt.rotateY, 4.5);
  assert.ok(extremeTilt.glareX >= 0 && extremeTilt.glareX <= 100);

  // Cursor spotlight respects fine pointer, reduced-motion, and disabled zones
  assert.equal(
    shouldShowCursorSpotlight({ finePointer: true, disabled: false, reducedMotion: false, zone: 'active' }),
    true,
  );
  assert.equal(
    shouldShowCursorSpotlight({ finePointer: true, disabled: false, reducedMotion: false, zone: 'disabled' }),
    false,
  );
  assert.equal(
    shouldShowCursorSpotlight({ finePointer: false, disabled: false, reducedMotion: false, zone: 'active' }),
    false,
  );
  assert.equal(
    shouldShowCursorSpotlight({ finePointer: true, disabled: false, reducedMotion: true, zone: 'active' }),
    false,
  );

  assert.equal(isSensitiveInteractiveElement('input'), true);
  assert.equal(isSensitiveInteractiveElement('button', 'gridcell'), true);
  assert.equal(isSensitiveInteractiveElement('div'), false);
  assert.ok(pickNextParticleKind(3, false));
  assert.ok(pickNextParticleKind(3, true));
});

test('constrainArtworkAccentColor clamps dark, neon, or greyscale artwork into readable Cinema Midnight accents', () => {
  const fromGrey = constrainArtworkAccentColor(40, 42, 44);
  assert.ok(fromGrey.accent.startsWith('#'));
  assert.equal(fromGrey.accent.length, 7);

  const fromCrimson = constrainArtworkAccentColor(255, 20, 20);
  assert.ok(fromCrimson.accent.startsWith('#'));
  assert.ok(fromCrimson.borderGlow.endsWith('66'));
  assert.ok(fromCrimson.softSurface.endsWith('22'));
});

test('seat-group preview layout matches exact count deterministically for 1 to 10 seats', () => {
  for (let n = 1; n <= 10; n++) {
    const layout = buildSeatGroupPreviewLayout(n);
    assert.equal(layout.count, n);
    const totalSeats = layout.rows.reduce((sum, r) => sum + r.seatIndices.length, 0);
    assert.equal(totalSeats, n);
  }

  const pair = buildSeatGroupPreviewLayout(2);
  assert.equal(pair.rows.length, 1);
  assert.equal(pair.rows[0].paired, true);

  const quad = buildSeatGroupPreviewLayout(4);
  assert.equal(quad.rows.length, 1);
  assert.deepEqual(quad.rows[0].seatIndices, [1, 2, 3, 4]);

  const eight = buildSeatGroupPreviewLayout(8);
  assert.equal(eight.rows.length, 2);
  assert.equal(eight.rows[0].seatIndices.length, 4);
  assert.equal(eight.rows[1].seatIndices.length, 4);
});

test('logo easter egg requires 5 rapid taps and resets cleanly', () => {
  let state = { timestamps: [] as number[] };
  for (let i = 0; i < 4; i++) {
    const res = advanceLogoTapSequence(state, 1000 + i * 250);
    assert.equal(res.triggered, false);
    state = res.nextState;
  }
  const fifth = advanceLogoTapSequence(state, 2000);
  assert.equal(fifth.triggered, true);
  assert.equal(fifth.nextState.timestamps.length, 0);

  let slowState = { timestamps: [] as number[] };
  for (let i = 0; i < 6; i++) {
    const res = advanceLogoTapSequence(slowState, i * 4000);
    assert.equal(res.triggered, false);
    slowState = res.nextState;
  }

  assert.equal(CINEMA_CRAFT_FACTS.length >= 5, true);
  assert.ok(pickCinemaCraftFact(17).fact.length > 10);
});

test('validateBookingForTicketPreview rejects empty, mismatched, or unavailable seats', () => {
  const validBase = {
    movieTitle: 'Ramayana',
    cinemaName: 'PVR Palazzo',
    date: '2026-11-27',
    startTime12: '07:15 PM',
    targetSeatCount: 2,
    selectedSeats: [
      { id: 'A1', label: 'A1', status: 'available' },
      { id: 'A2', label: 'A2', status: 'available' },
    ],
  };

  assert.deepEqual(validateBookingForTicketPreview(validBase), { valid: true });
  assert.equal(
    validateBookingForTicketPreview({ ...validBase, selectedSeats: [] }).valid,
    false,
  );
  assert.equal(
    validateBookingForTicketPreview({
      ...validBase,
      selectedSeats: [{ id: 'A1', label: 'A1', status: 'available' }],
    }).valid,
    false,
  );
  assert.equal(
    validateBookingForTicketPreview({
      ...validBase,
      selectedSeats: [
        { id: 'A1', label: 'A1', status: 'available' },
        { id: 'A2', label: 'A2', status: 'occupied' },
      ],
    }).valid,
    false,
  );
  assert.equal(
    validateBookingForTicketPreview({ ...validBase, cinemaName: '' }).valid,
    false,
  );
});

test('CINEMA_MOTION_CONFIG and device tiering respect reduced-motion and hardware capabilities', () => {
  assert.ok(CINEMA_MOTION_CONFIG.durations.flythroughMs >= 300);
  assert.equal(resolveMotionDeviceTier({ reducedMotion: true, hardwareConcurrency: 12 }), 'low');
  assert.equal(resolveMotionDeviceTier({ saveData: true, hardwareConcurrency: 8 }), 'low');
  assert.equal(resolveMotionDeviceTier({ hardwareConcurrency: 2 }), 'low');
  assert.equal(resolveMotionDeviceTier({ hardwareConcurrency: 8, deviceMemory: 8 }), 'high');
  assert.equal(resolveMotionDeviceTier({ hardwareConcurrency: 4, deviceMemory: 4 }), 'standard');
});

test('computeMagneticOffset pulls smoothly inside radius and returns zero outside or under reduced-motion', () => {
  const inside = computeMagneticOffset({ dx: 24, dy: -16, radius: 96, maxPull: 10 });
  assert.equal(inside.active, true);
  assert.ok(inside.x > 0 && inside.x <= 10);
  assert.ok(inside.y < 0 && inside.y >= -10);

  const outside = computeMagneticOffset({ dx: 120, dy: 0, radius: 96, maxPull: 10 });
  assert.deepEqual(outside, { x: 0, y: 0, active: false });

  const reduced = computeMagneticOffset({
    dx: 12,
    dy: 12,
    radius: 96,
    maxPull: 10,
    reducedMotion: true,
  });
  assert.deepEqual(reduced, { x: 0, y: 0, active: false });
});

test('computeLiquidCursorState stretches organically with velocity and expands on artwork surfaces', () => {
  const resting = computeLiquidCursorState({ vx: 0, vy: 0, mode: 'default' });
  assert.equal(resting.scaleX, 1);
  assert.equal(resting.scaleY, 1);
  assert.equal(resting.diameterPx, CINEMA_MOTION_CONFIG.cursorLens.defaultSizePx);

  const moving = computeLiquidCursorState({ vx: 32, vy: 0, mode: 'artwork' });
  assert.ok(moving.scaleX > 1.15);
  assert.ok(moving.scaleY < 1);
  assert.equal(moving.diameterPx, CINEMA_MOTION_CONFIG.cursorLens.artworkSizePx);
  assert.ok(moving.borderRadius.includes('/'));

  const pressed = computeLiquidCursorState({ vx: 0, vy: 0, mode: 'interactive', pressed: true });
  assert.ok(pressed.scaleX < 1);

  const reduced = computeLiquidCursorState({ vx: 40, vy: 20, mode: 'artwork', reducedMotion: true });
  assert.equal(reduced.scaleX, 1);
  assert.equal(reduced.borderRadius, '50%');
});

test('computeGenieScrollTransform stays flat in the center plateau and strictly bounded at viewport edges', () => {
  const settled = computeGenieScrollTransform({ progress: 0.5, velocityPxPerSec: 0 });
  assert.deepEqual(settled, { scaleX: 1, scaleY: 1, translateY: 0, rotateX: 0, opacity: 1 });

  const entering = computeGenieScrollTransform({ progress: 0, variant: 'unfold' });
  assert.ok(entering.translateY > 0 && entering.translateY <= 22);
  assert.ok(entering.scaleX < 1 && entering.scaleX >= 0.95);
  assert.ok(entering.opacity >= 0.75);

  const leaving = computeGenieScrollTransform({ progress: 1, variant: 'stage' });
  assert.ok(leaving.translateY < 0 && leaving.translateY >= -18);

  const reduced = computeGenieScrollTransform({ progress: 0, reducedMotion: true });
  assert.deepEqual(reduced, { scaleX: 1, scaleY: 1, translateY: 0, rotateX: 0, opacity: 1 });
});

test('particle disintegration & reformation respect device tier caps and disable cleanly for reduced-motion', () => {
  const rect = { x: 100, y: 120, width: 240, height: 320 };
  const disHigh = generateDisintegrationParticles({
    rect,
    colors: ['#FF6B61', '#D9B779'],
    tier: 'high',
    count: 999,
  });
  assert.equal(disHigh.length, CINEMA_MOTION_CONFIG.particleCapsByTier.high.burstMax);
  assert.ok(disHigh.every((p) => p.mode === 'disintegrate' && p.lifeMs > 0));

  const reformStd = generateReformationParticles({
    targetRect: rect,
    colors: ['#71B8A4'],
    tier: 'standard',
    count: 18,
  });
  assert.equal(reformStd.length, 18);
  assert.ok(reformStd.every((p) => p.mode === 'reform'));

  assert.deepEqual(
    generateDisintegrationParticles({ rect, colors: ['#FF6B61'], tier: 'high', reducedMotion: true }),
    [],
  );
  assert.deepEqual(
    generateReformationParticles({ targetRect: rect, colors: ['#FF6B61'], tier: 'low' }),
    [],
  );
});

test('resolveContextualTrailSymbols returns distinct cinema symbol sets per route context', () => {
  const movieSymbols = resolveContextualTrailSymbols('movie');
  const cinemaSymbols = resolveContextualTrailSymbols('cinemas');
  const bookingSymbols = resolveContextualTrailSymbols('booking');
  assert.ok(movieSymbols.includes('camera'));
  assert.ok(cinemaSymbols.includes('projector'));
  assert.ok(bookingSymbols.includes('ticket'));
  assert.ok(bookingSymbols.includes('seat'));
});
