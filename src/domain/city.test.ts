import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIES } from '../data/catalog';
import { DEFAULT_CITY, isSupportedCity, resolveCity } from './city';

test('city resolution preserves supported saved preferences', () => {
  for (const city of CITIES) {
    assert.equal(isSupportedCity(city), true);
    assert.equal(resolveCity(city), city);
  }
});

test('city resolution falls back to Chennai for absent or stale preferences', () => {
  assert.equal(DEFAULT_CITY, 'Chennai');
  assert.equal(resolveCity(null), 'Chennai');
  assert.equal(resolveCity(undefined), 'Chennai');
  assert.equal(resolveCity('New York'), 'Chennai');
  assert.equal(isSupportedCity({ city: 'Chennai' }), false);
});
