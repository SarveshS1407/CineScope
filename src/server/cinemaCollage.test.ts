import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDistrictCollageSets } from './cinemaCollage';

test('buildDistrictCollageSets uses only secure live provider poster URLs and keeps the two screens distinct', () => {
    const payload = buildDistrictCollageSets([
      { districtMovieId: '101', title: 'Live Tamil', posterUrl: 'https://cdn.district.in/101.jpg', originalLanguage: 'Tamil', releaseDate: '2026-12-01' },
      { districtMovieId: '102', title: 'Live English', posterUrl: 'https://cdn.district.in/102.jpg', originalLanguage: 'en', releaseDate: null },
      { districtMovieId: '103', title: 'Live Malayalam', posterUrl: 'https://cdn.district.in/103.jpg', originalLanguage: null, releaseDate: null },
      { districtMovieId: '104', title: 'No Artwork', posterUrl: null, originalLanguage: 'hi', releaseDate: null },
      { districtMovieId: '105', title: 'Insecure Artwork', posterUrl: 'http://example.test/poster.jpg', originalLanguage: 'hi', releaseDate: null },
    ], '2026-12-05T00:00:00.000Z');

    assert.equal(payload.source, 'district_mcp');
    assert.deepEqual(payload.splash.map((tile) => tile.title), ['Live Tamil', 'Live English']);
    assert.deepEqual(payload.signin.map((tile) => tile.title), ['Live Malayalam']);
    assert.equal(payload.splash[0].industry, 'kollywood');
    assert.equal(payload.signin[0].industry, 'other');
    assert.equal(payload.signin[0].year, undefined);
    assert.equal(new Set([...payload.splash, ...payload.signin].map((tile) => tile.id)).size, 3);
});

test('buildDistrictCollageSets reports artwork unavailable instead of inventing poster images', () => {
    const payload = buildDistrictCollageSets([
      { districtMovieId: '101', title: 'No image', posterUrl: null, originalLanguage: 'Tamil', releaseDate: null },
    ]);
    assert.equal(payload.source, 'unavailable');
    assert.deepEqual(payload.splash, []);
    assert.deepEqual(payload.signin, []);
});
