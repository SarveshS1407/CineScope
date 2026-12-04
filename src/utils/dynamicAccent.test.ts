import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_ACCENT_THEMES,
  buildSeatGroupPreview,
  getNextCalmAccentTheme,
  resolveSessionAccentTheme,
} from './dynamicAccent';

test('dynamic accent collection provides 8 distinct themes and never defaults to purple', () => {
  assert.equal(SESSION_ACCENT_THEMES.length, 8);
  const ids = new Set(SESSION_ACCENT_THEMES.map((t) => t.id));
  assert.equal(ids.size, 8);

  // Check all starting seeds skip violet so purple is never the default primary
  for (let seed = 0; seed < 14; seed += 1) {
    const theme = resolveSessionAccentTheme(seed);
    assert.notEqual(theme.id, 'violet', `Seed ${seed} should not start on violet`);
    assert.match(theme.accent, /^#[0-9A-Fa-f]{6}$/);
  }
});

test('calm accent cycling advances deterministically through all themes', () => {
  const first = SESSION_ACCENT_THEMES[0];
  const next = getNextCalmAccentTheme(first.id);
  assert.equal(next.id, SESSION_ACCENT_THEMES[1].id);

  const last = SESSION_ACCENT_THEMES[SESSION_ACCENT_THEMES.length - 1];
  assert.equal(getNextCalmAccentTheme(last.id).id, first.id);
});

test('buildSeatGroupPreview generates exact synchronized chair arrangements for counts 1..10', () => {
  const solo = buildSeatGroupPreview(1);
  assert.equal(solo.count, 1);
  assert.equal(solo.arrangement, 'solo');
  assert.equal(solo.hasCoupleBridge, false);
  assert.deepEqual(solo.rows, [{ rowIndex: 0, seatIndices: [1] }]);

  const pair = buildSeatGroupPreview(2);
  assert.equal(pair.count, 2);
  assert.equal(pair.arrangement, 'pair');
  assert.equal(pair.hasCoupleBridge, true);
  assert.deepEqual(pair.rows, [{ rowIndex: 0, seatIndices: [1, 2] }]);

  const quad = buildSeatGroupPreview(4);
  assert.equal(quad.count, 4);
  assert.equal(quad.arrangement, 'row');
  assert.deepEqual(quad.rows[0].seatIndices, [1, 2, 3, 4]);

  const six = buildSeatGroupPreview(6);
  assert.equal(six.rows.length, 1);
  assert.equal(six.rows[0].seatIndices.length, 6);

  const eight = buildSeatGroupPreview(8);
  assert.equal(eight.arrangement, 'cluster');
  assert.equal(eight.rows.length, 2);
  assert.equal(eight.rows[0].seatIndices.length + eight.rows[1].seatIndices.length, 8);

  // Clamps invalid out-of-range inputs safely
  assert.equal(buildSeatGroupPreview(0).count, 1);
  assert.equal(buildSeatGroupPreview(99).count, 10);
});
