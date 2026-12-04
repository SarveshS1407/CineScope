import test from 'node:test';
import assert from 'node:assert/strict';
import type { DistrictMovie } from '../server/districtMcp/types';
import {
  classifyMoviesForIndustry,
  getAvailableIndustries,
  normalizeLanguageName,
  resolveVerifiedOriginalLanguage,
  type OriginalLanguageSource,
} from './industryClassification';

function makeMovie(overrides: Partial<DistrictMovie> & { districtMovieId: string; title: string }): DistrictMovie {
  return {
    description: '',
    posterUrl: null,
    listingUrl: null,
    genres: ['Action'],
    languages: ['Tamil'],
    certification: 'UA',
    durationText: '2h 20m',
    releaseDate: '2026-11-15',
    status: 'NOW_SHOWING',
    bookableCinemasCount: 12,
    cast: [],
    sourceProvider: 'district_mcp',
    retrievedAt: '2026-12-03T10:00:00.000Z',
    freshness: 'LIVE',
    tmdbCrossReferenceKey: `${overrides.title.toLowerCase()}::2026`,
    ...overrides,
  };
}

test('normalizeLanguageName handles ISO 639-1 codes, full names, and qualifiers', () => {
  assert.equal(normalizeLanguageName('ta'), 'Tamil');
  assert.equal(normalizeLanguageName('hi'), 'Hindi');
  assert.equal(normalizeLanguageName('en'), 'English');
  assert.equal(normalizeLanguageName('te'), 'Telugu');
  assert.equal(normalizeLanguageName('ml'), 'Malayalam');
  assert.equal(normalizeLanguageName('kn'), 'Kannada');
  assert.equal(normalizeLanguageName('Tamil (2D)'), 'Tamil');
  assert.equal(normalizeLanguageName('Hindi - Dubbed'), 'Hindi');
  assert.equal(normalizeLanguageName(''), null);
  assert.equal(normalizeLanguageName(null), null);
});

test('separates original Tamil films from Telugu, Hindi, and English films dubbed into Tamil', () => {
  const movies: DistrictMovie[] = [
    makeMovie({
      districtMovieId: 'm-tamil-orig',
      title: 'Kollywood Original',
      languages: ['Tamil', 'Telugu'],
    }),
    makeMovie({
      districtMovieId: 'm-telugu-dub',
      title: 'Pan India Telugu Action',
      languages: ['Telugu', 'Tamil', 'Hindi'],
    }),
    makeMovie({
      districtMovieId: 'm-hindi-dub',
      title: 'Bollywood Spectacle',
      languages: ['Hindi', 'Tamil'],
    }),
    makeMovie({
      districtMovieId: 'm-hollywood-dub',
      title: 'Hollywood Sci-Fi',
      languages: ['English', 'Tamil', 'Hindi'],
    }),
    makeMovie({
      districtMovieId: 'm-hindi-only',
      title: 'Pure Bollywood Drama',
      languages: ['Hindi'],
    }),
  ];

  const enrichment: Record<string, OriginalLanguageSource> = {
    'm-tamil-orig': { matched: true, movieId: 'm-tamil-orig', originalLanguageCode: 'ta', originalLanguage: 'Tamil' },
    'm-telugu-dub': { matched: true, movieId: 'm-telugu-dub', originalLanguageCode: 'te', originalLanguage: 'Telugu' },
    'm-hindi-dub': { matched: true, movieId: 'm-hindi-dub', originalLanguageCode: 'hi', originalLanguage: 'Hindi' },
    'm-hollywood-dub': { matched: true, movieId: 'm-hollywood-dub', originalLanguageCode: 'en', originalLanguage: 'English' },
    'm-hindi-only': { matched: true, movieId: 'm-hindi-only', originalLanguageCode: 'hi', originalLanguage: 'Hindi' },
  };

  const tamilResult = classifyMoviesForIndustry(movies, 'kollywood', enrichment);
  assert.deepEqual(
    tamilResult.original.map((x) => x.movie.districtMovieId),
    ['m-tamil-orig'],
  );
  assert.equal(tamilResult.original[0].classification, 'ORIGINAL');
  assert.equal(tamilResult.original[0].originalLanguage, 'Tamil');

  assert.deepEqual(
    tamilResult.dubbed.map((x) => x.movie.districtMovieId),
    ['m-telugu-dub', 'm-hindi-dub', 'm-hollywood-dub'],
  );
  assert.equal(tamilResult.dubbed[0].classification, 'DUBBED');
  assert.equal(tamilResult.dubbed[0].originalLanguage, 'Telugu');
  assert.deepEqual(tamilResult.dubbed[0].dubbedIntoLanguages, ['Tamil']);
  assert.equal(tamilResult.dubbed[1].originalLanguage, 'Hindi');
  assert.equal(tamilResult.dubbed[2].originalLanguage, 'English');
  assert.equal(tamilResult.unverified.length, 0);

  // Hindi-only movie must not appear in Kollywood at all
  assert.equal(tamilResult.totalCount, 4);
});

test('never classifies a movie as original or dubbed when original language metadata is missing', () => {
  const movies: DistrictMovie[] = [
    makeMovie({
      districtMovieId: 'm-unknown-1',
      title: 'Unmatched Live Film',
      languages: ['Tamil', 'Telugu'],
    }),
  ];

  // No TMDB enrichment available
  const res = classifyMoviesForIndustry(movies, 'kollywood', {});
  assert.equal(res.original.length, 0);
  assert.equal(res.dubbed.length, 0);
  assert.equal(res.unverified.length, 1);
  assert.equal(res.unverified[0].classification, 'UNVERIFIED');
  assert.equal(res.unverified[0].originalLanguage, null);
});

test('rejects mismatched TMDB movieId enrichment to prevent cross-movie contamination', () => {
  const movie = makeMovie({
    districtMovieId: 'm-real',
    title: 'Real Film',
    languages: ['Tamil'],
  });
  const wrongEnrichment: OriginalLanguageSource = {
    matched: true,
    movieId: 'm-different-movie',
    originalLanguage: 'Hindi',
  };
  const resolved = resolveVerifiedOriginalLanguage(movie, wrongEnrichment);
  assert.equal(resolved.language, null);
  assert.equal(resolved.source, 'unknown');
});

test('retains distinct original languages internally for combined Telugu & Malayalam category', () => {
  const movies: DistrictMovie[] = [
    makeMovie({
      districtMovieId: 'm-te',
      title: 'Telugu Original',
      languages: ['Telugu', 'Malayalam'],
    }),
    makeMovie({
      districtMovieId: 'm-ml',
      title: 'Malayalam Original',
      languages: ['Malayalam'],
    }),
    makeMovie({
      districtMovieId: 'm-en-dub',
      title: 'Hollywood Dubbed South',
      languages: ['English', 'Telugu', 'Malayalam'],
    }),
  ];

  const enrichment: Record<string, OriginalLanguageSource> = {
    'm-te': { matched: true, movieId: 'm-te', originalLanguage: 'Telugu' },
    'm-ml': { matched: true, movieId: 'm-ml', originalLanguage: 'Malayalam' },
    'm-en-dub': { matched: true, movieId: 'm-en-dub', originalLanguage: 'English' },
  };

  // In combined tab, both Telugu and Malayalam originals keep their own originalLanguage intact
  const combined = classifyMoviesForIndustry(movies, 'telugu_malayalam', enrichment);
  assert.equal(combined.original.length, 2);
  assert.equal(combined.original[0].originalLanguage, 'Telugu');
  assert.equal(combined.original[1].originalLanguage, 'Malayalam');
  assert.equal(combined.dubbed.length, 1);
  assert.equal(combined.dubbed[0].originalLanguage, 'English');
  assert.deepEqual(combined.dubbed[0].dubbedIntoLanguages, ['Telugu', 'Malayalam']);

  // Meanwhile in individual Malayalam tab, the Telugu movie dubbed into Malayalam is classified as DUBBED!
  const malayalamOnly = classifyMoviesForIndustry(movies, 'mollywood', enrichment);
  assert.deepEqual(
    malayalamOnly.original.map((x) => x.movie.districtMovieId),
    ['m-ml'],
  );
  assert.deepEqual(
    malayalamOnly.dubbed.map((x) => x.movie.districtMovieId),
    ['m-te', 'm-en-dub'],
  );
  assert.equal(malayalamOnly.dubbed[0].originalLanguage, 'Telugu');
});

test('deduplicates repeated movie IDs within the same classification pass', () => {
  const dup = makeMovie({
    districtMovieId: 'm-dup',
    title: 'Duplicate Film',
    languages: ['Hindi'],
    originalLanguage: 'Hindi',
  });
  const res = classifyMoviesForIndustry([dup, dup], 'bollywood');
  assert.equal(res.original.length, 1);
  assert.equal(res.dubbed.length, 0);
});

test('getAvailableIndustries dynamically omits empty industries and includes Telugu & Malayalam only when both exist', () => {
  const onlyHindiEnglish: DistrictMovie[] = [
    makeMovie({ districtMovieId: 'm1', title: 'Hindi Film', languages: ['Hindi'], originalLanguage: 'Hindi' }),
    makeMovie({ districtMovieId: 'm2', title: 'English Film', languages: ['English'], originalLanguage: 'English' }),
  ];
  const ids = getAvailableIndustries(onlyHindiEnglish).map((i) => i.id);
  assert.deepEqual(ids, ['all_trending', 'bollywood', 'hollywood']);
});
