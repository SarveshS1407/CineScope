import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTitleMatchQuality,
  resolveVerifiedHeroArtwork,
  selectVerifiedTmdbCandidate,
} from './movieArtworkValidation';

test('AOT NEVER matches Our Aotearoa or Aotearoa Savior via substring', () => {
  assert.equal(evaluateTitleMatchQuality('AOT', 'Our Aotearoa', 'Our Aotearoa'), 'none');
  assert.equal(evaluateTitleMatchQuality('AOT', 'Aotearoa Savior', 'Aotearoa Savior'), 'none');
  assert.equal(evaluateTitleMatchQuality('AOT', 'AOT', 'AOT'), 'exact');

  const chosen = selectVerifiedTmdbCandidate(
    [
      {
        id: 1034048,
        title: 'Our Aotearoa',
        original_title: 'Our Aotearoa',
        original_language: 'en',
        release_date: '2022-09-01',
        backdrop_path: '/9qyBgYyrcpQPnTvQfRPqZGh95gI.jpg',
      },
      {
        id: 1742115,
        title: 'Aotearoa Savior',
        original_title: 'Aotearoa Savior',
        original_language: 'en',
        release_date: '2026-06-12',
        backdrop_path: '/np4g7YFvBqIrybrDFmlfITBYXC3.jpg',
      },
    ],
    {
      title: 'AOT',
      year: '2026-11-20',
      languages: ['Malayalam', 'Tamil'],
    },
  );
  assert.equal(chosen, null);
});

test('Ramayana 2026 rejects unrelated Russian film and selects Hindi/Sanskrit 2026 release', () => {
  const chosen = selectVerifiedTmdbCandidate(
    [
      {
        id: 1252019,
        title: 'Ramayana',
        original_title: 'Рамаяна',
        original_language: 'ru',
        release_date: '2024-01-01',
        backdrop_path: null,
      },
      {
        id: 656908,
        title: 'Ramayana',
        original_title: 'रामायणम्',
        original_language: 'hi',
        release_date: '2026-11-05',
        backdrop_path: '/prbMZ3DPf8taS6JYQd6igPnm2mA.jpg',
      },
    ],
    {
      title: 'Ramayana',
      year: '2026-11-05',
      languages: ['English', 'Hindi', 'Kannada', 'Malayalam', 'Tamil'],
    },
  );
  assert.equal(chosen?.id, 656908);
});

test('resolveVerifiedHeroArtwork enforces priority chain and rejects cross-movie enrichment', () => {
  const aot = {
    districtMovieId: '239967',
    title: 'AOT',
    posterUrl: 'https://cdn.district.in/aot-poster.jpg',
  };

  // Cross-movie enrichment belonging to another movieId MUST be ignored
  const wrongMovieResult = resolveVerifiedHeroArtwork({
    movie: aot,
    enrichment: {
      matched: true,
      movieId: '176735', // Avengers ID, NOT AOT!
      tmdbId: 1003596,
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/avengers.jpg',
      posterUrl: 'https://image.tmdb.org/t/p/w500/avengers.jpg',
    },
  });
  assert.equal(wrongMovieResult.treatment, 'poster-adapted');
  assert.equal(wrongMovieResult.imageUrl, 'https://cdn.district.in/aot-poster.jpg');
  assert.equal(wrongMovieResult.verificationStatus, 'same_movie_poster_fallback');

  // Verified exact movie backdrop wins (Priority 1)
  const verifiedBackdrop = resolveVerifiedHeroArtwork({
    movie: {
      districtMovieId: '176276',
      title: 'Ramayana',
      posterUrl: 'https://cdn.district.in/ramayana.jpg',
    },
    enrichment: {
      matched: true,
      movieId: '176276',
      tmdbId: 656908,
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/prbMZ3DPf8taS6JYQd6igPnm2mA.jpg',
      posterUrl: 'https://image.tmdb.org/t/p/w500/ramayana.jpg',
    },
  });
  assert.equal(verifiedBackdrop.treatment, 'landscape');
  assert.equal(verifiedBackdrop.artworkType, 'backdrop');
  assert.equal(verifiedBackdrop.verificationStatus, 'verified_exact');

  // Failed backdrop falls back cleanly to same-movie poster, never unrelated artwork
  const failedBackdrop = resolveVerifiedHeroArtwork({
    movie: {
      districtMovieId: '176276',
      title: 'Ramayana',
      posterUrl: 'https://cdn.district.in/ramayana.jpg',
    },
    enrichment: {
      matched: true,
      movieId: '176276',
      tmdbId: 656908,
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/broken.jpg',
      posterUrl: null,
    },
    failedUrls: new Set(['https://image.tmdb.org/t/p/w1280/broken.jpg']),
  });
  assert.equal(failedBackdrop.treatment, 'poster-adapted');
  assert.equal(failedBackdrop.imageUrl, 'https://cdn.district.in/ramayana.jpg');

  // No artwork at all -> neutral fallback
  const noArt = resolveVerifiedHeroArtwork({
    movie: { districtMovieId: '999', title: 'Untitled', posterUrl: null },
    enrichment: null,
  });
  assert.equal(noArt.treatment, 'neutral-fallback');
  assert.equal(noArt.imageUrl, null);
});
