import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITY_CHOSEN_STORAGE_KEY,
  ENTRY_DISMISSED_STORAGE_KEY,
  resolveAppLaunchFlow,
  resolvePostSplashPhase,
  resolveStartupProgressPercent,
  validateDistinctCollageSets,
} from './onboardingFlow';
import {
  CITY_LANDMARKS,
  FEATURED_CITY_LANDMARKS,
  filterCityLandmarks,
  getCityLandmark,
} from '../data/cityLandmarks';
import { CITIES } from '../data/catalog';
import type { IconicFilmTile } from '../server/cinemaCollage';

test('onboarding persistence uses v3 keys isolated from legacy v2 defaults', () => {
  assert.notEqual(CITY_CHOSEN_STORAGE_KEY, 'cinescope_city_chosen_v2');
  assert.notEqual(ENTRY_DISMISSED_STORAGE_KEY, 'cinescope_entry_completed_v2');
  assert.equal(CITY_CHOSEN_STORAGE_KEY, 'cinescope_city_confirmed_v3');
});

test('resolveAppLaunchFlow sends first-time root visitors through Splash -> Auth/Guest -> City', () => {
  assert.equal(
    resolveAppLaunchFlow({
      pathname: '/',
      search: '',
      hasPreviouslyEntered: false,
      hasSelectedCity: false,
    }),
    'splash_to_auth_city',
  );
});

test('resolveAppLaunchFlow sends returning visitors with a chosen city directly via short splash', () => {
  assert.equal(
    resolveAppLaunchFlow({
      pathname: '/',
      search: '',
      hasPreviouslyEntered: true,
      hasSelectedCity: true,
    }),
    'returning_splash',
  );
});

test('resolveAppLaunchFlow routes returning visitors without a chosen city to City Selection', () => {
  assert.equal(
    resolveAppLaunchFlow({
      pathname: '/',
      search: '',
      hasPreviouslyEntered: true,
      hasSelectedCity: false,
    }),
    'splash_to_city',
  );
});

test('resolvePostSplashPhase never skips City Selection unless city was explicitly confirmed', () => {
  // First-time unauthenticated user -> Authentication screen (which then advances to City Selection)
  assert.equal(
    resolvePostSplashPhase({
      mode: 'splash_to_auth_city',
      isAuthenticated: false,
      hasSelectedCity: false,
    }),
    'signin',
  );

  // Authenticated user who has NOT selected a city -> City Selection
  assert.equal(
    resolvePostSplashPhase({
      mode: 'splash_to_auth_city',
      isAuthenticated: true,
      hasSelectedCity: false,
    }),
    'city',
  );

  // Returning guest without confirmed city -> City Selection
  assert.equal(
    resolvePostSplashPhase({
      mode: 'splash_to_city',
      isAuthenticated: false,
      hasSelectedCity: false,
    }),
    'city',
  );

  // Guard: even if returning_splash were passed without a confirmed city, force City Selection
  assert.equal(
    resolvePostSplashPhase({
      mode: 'returning_splash',
      isAuthenticated: false,
      hasSelectedCity: false,
    }),
    'city',
  );

  // Returning user WITH confirmed city -> enter existing homepage directly
  assert.equal(
    resolvePostSplashPhase({
      mode: 'returning_splash',
      isAuthenticated: false,
      hasSelectedCity: true,
    }),
    'enter_app',
  );
  assert.equal(
    resolvePostSplashPhase({
      mode: 'returning_splash',
      isAuthenticated: true,
      hasSelectedCity: true,
    }),
    'enter_app',
  );
});

test('resolveAppLaunchFlow honors explicit preview params and deep-link bypasses', () => {
  assert.equal(
    resolveAppLaunchFlow({
      pathname: '/',
      search: '?signin=1',
      hasPreviouslyEntered: true,
      hasSelectedCity: true,
    }),
    'splash_to_auth_city',
  );
  assert.equal(
    resolveAppLaunchFlow({
      pathname: '/',
      search: '?city=1',
      hasPreviouslyEntered: true,
      hasSelectedCity: true,
    }),
    'splash_to_city',
  );
  assert.equal(
    resolveAppLaunchFlow({
      pathname: '/movie/tt123',
      search: '',
      hasPreviouslyEntered: false,
      hasSelectedCity: false,
    }),
    'direct',
  );
  assert.equal(
    resolveAppLaunchFlow({
      pathname: '/',
      search: '?autostart=1',
      hasPreviouslyEntered: false,
      hasSelectedCity: false,
    }),
    'direct',
  );
});

test('splash progress reports only completed auth and collage checks', () => {
  assert.equal(resolveStartupProgressPercent(false, false), 0);
  assert.equal(resolveStartupProgressPercent(true, false), 50);
  assert.equal(resolveStartupProgressPercent(false, true), 50);
  assert.equal(resolveStartupProgressPercent(true, true), 100);
});

test('validateDistinctCollageSets confirms zero overlap and 3-industry coverage', () => {
  const mk = (tmdbId: number, industry: IconicFilmTile['industry']): IconicFilmTile => ({
    id: `${industry}-${tmdbId}`,
    tmdbId,
    title: `Film ${tmdbId}`,
    year: 1995,
    industry,
    posterUrl: `https://image.tmdb.org/t/p/w500/${tmdbId}.jpg`,
    backdropUrl: `https://image.tmdb.org/t/p/w1280/${tmdbId}_bg.jpg`,
  });

  const splash = [mk(238, 'hollywood'), mk(12259, 'bollywood'), mk(29971, 'kollywood')];
  const signin = [mk(597, 'hollywood'), mk(360814, 'bollywood'), mk(49074, 'kollywood')];

  const result = validateDistinctCollageSets(splash, signin);
  assert.equal(result.distinct, true);
  assert.deepEqual(result.overlappingIds, []);
  assert.deepEqual(result.splashIndustries, ['bollywood', 'hollywood', 'kollywood']);
  assert.deepEqual(result.signinIndustries, ['bollywood', 'hollywood', 'kollywood']);

  const overlapResult = validateDistinctCollageSets(splash, [...signin, mk(238, 'hollywood')]);
  assert.equal(overlapResult.distinct, false);
  assert.deepEqual(overlapResult.overlappingIds, ['hollywood-238']);
});

test('cityLandmarks covers every supported city with verified Wikimedia Commons attribution', () => {
  assert.equal(CITY_LANDMARKS.length, CITIES.length);
  assert.ok(FEATURED_CITY_LANDMARKS.length >= 6);

  const imagePaths = new Set<string>();
  for (const city of CITIES) {
    const entry = getCityLandmark(city);
    assert.equal(entry.city, city);
    assert.ok(entry.landmark.length > 0);
    assert.ok(entry.imageUrl.startsWith('/landmarks/'));
    assert.equal(entry.attribution.source, 'Wikimedia Commons');
    assert.ok(entry.attribution.commonsUrl.startsWith('https://commons.wikimedia.org/'));
    assert.ok(entry.attribution.license.length > 0);
    imagePaths.add(entry.imageUrl);
  }
  // Every city must have its own distinct landmark asset (no shared generic skyline)
  assert.equal(imagePaths.size, CITIES.length);
});

test('filterCityLandmarks matches by city name, state/region, and landmark name', () => {
  assert.equal(filterCityLandmarks('').length, CITIES.length);
  assert.equal(filterCityLandmarks('charminar')[0]?.city, 'Hyderabad');
  assert.equal(filterCityLandmarks('howrah')[0]?.city, 'Kolkata');
  assert.equal(filterCityLandmarks('tamil nadu').length, 2);
  assert.equal(filterCityLandmarks('nonexistent-city').length, 0);
});
