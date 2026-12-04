import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectGuestMigrationConflicts,
  evaluatePasswordStrength,
  isValidEmail,
  mergeGuestDataIntoUser,
  validateAvatarDataUrl,
  validateSafeRedirectPath,
  validateUsername,
} from './passwordPolicy';
import type { GuestStatePayload } from '../domain/authTypes';
import type { DistrictMovie } from '../server/districtMcp/types';

function makeMovie(id: string, title: string): DistrictMovie {
  return {
    districtMovieId: id,
    title,
    description: '',
    posterUrl: null,
    listingUrl: null,
    languages: ['Tamil'],
    genres: ['Thriller'],
    certification: 'UA 13+',
    durationText: '2h 15m',
    releaseDate: '2026-01-01',
    status: 'NOW_SHOWING',
    bookableCinemasCount: 4,
    cast: [],
    sourceProvider: 'district_mcp',
    retrievedAt: '2026-11-28T00:00:00.000Z',
    freshness: 'LIVE',
    tmdbCrossReferenceKey: `${title.toLowerCase()}::2026`,
  };
}

describe('passwordPolicy & validation helpers', () => {
  it('classifies password strength across 5 tiers and rejects weak or common passwords', () => {
    const empty = evaluatePasswordStrength('');
    assert.equal(empty.tier, 'very_weak');
    assert.equal(empty.isAcceptable, false);

    const common = evaluatePasswordStrength('password123');
    assert.equal(common.isAcceptable, false);
    assert.equal(common.checks.notCommon, false);

    const short = evaluatePasswordStrength('Ab1!');
    assert.equal(short.isAcceptable, false);

    const fair = evaluatePasswordStrength('Cinema2026');
    assert.equal(fair.isAcceptable, true);
    assert.ok(fair.score >= 2);

    const veryStrong = evaluatePasswordStrength('V3lv3t!Projector#8842', {
      email: 'aarav@example.com',
      displayName: 'Aarav Menon',
    });
    assert.equal(veryStrong.tier, 'very_strong');
    assert.equal(veryStrong.isAcceptable, true);
  });

  it('penalizes passwords containing user email or name', () => {
    const leaky = evaluatePasswordStrength('aarav1234', {
      email: 'aarav@example.com',
      displayName: 'Aarav Menon',
    });
    assert.equal(leaky.checks.notContainingIdentity, false);
  });

  it('validates email and usernames cleanly', () => {
    assert.equal(isValidEmail('cinephile@example.com'), true);
    assert.equal(isValidEmail('not-an-email'), false);

    assert.equal(validateUsername('aarav_imax').valid, true);
    assert.equal(validateUsername('admin').valid, false);
    assert.equal(validateUsername('ab').valid, false);
    assert.equal(validateUsername('bad handle!').valid, false);
  });

  it('prevents open redirect paths', () => {
    assert.equal(validateSafeRedirectPath('/movie/123'), '/movie/123');
    assert.equal(validateSafeRedirectPath('/my-cinema?tab=settings'), '/my-cinema?tab=settings');
    assert.equal(validateSafeRedirectPath('//evil.com'), '/');
    assert.equal(validateSafeRedirectPath('https://evil.com/phish'), '/');
    assert.equal(validateSafeRedirectPath('/javascript:alert(1)'), '/');
  });

  it('strictly validates uploaded avatar data URLs', () => {
    const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    assert.equal(validateAvatarDataUrl(validPng).valid, true);
    assert.equal(validateAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=').valid, false);
    assert.equal(validateAvatarDataUrl('javascript:alert(1)').valid, false);
    assert.equal(validateAvatarDataUrl(null).valid, true);
  });

  it('detects guest-to-account conflicts and deduplicates merged watchlists', () => {
    const m1 = makeMovie('m1', 'Vikram');
    const m2 = makeMovie('m2', 'Interstellar');
    const m3 = makeMovie('m3', 'Dune');

    const guest: GuestStatePayload = {
      preferredCity: 'Mumbai',
      theme: 'light',
      watchlist: [m1, m2],
      recentlyViewed: [m2],
      moodHistory: ['electric'],
    };
    const account = {
      preferredCity: 'Chennai' as const,
      theme: 'dark' as const,
      watchlist: [m2, m3],
      recentlyViewed: [],
      moodHistory: ['cozy'],
    };

    const conflicts = detectGuestMigrationConflicts(guest, account);
    assert.equal(conflicts.hasConflicts, true);
    assert.deepEqual(conflicts.cityConflict, { guestCity: 'Mumbai', accountCity: 'Chennai' });
    assert.equal(conflicts.newWatchlistCount, 1);

    const merged = mergeGuestDataIntoUser(guest, account, 'merge');
    assert.equal(merged.preferredCity, 'Chennai');
    assert.equal(merged.watchlist.length, 3);
    assert.deepEqual(
      merged.watchlist.map((m) => m.districtMovieId).sort(),
      ['m1', 'm2', 'm3'],
    );

    const preferGuest = mergeGuestDataIntoUser(guest, account, 'prefer_guest');
    assert.equal(preferGuest.preferredCity, 'Mumbai');
    assert.equal(preferGuest.theme, 'light');
    assert.equal(preferGuest.watchlist.length, 3);
  });
});
