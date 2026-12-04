import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIBRANT_FILM_PALETTES,
  getHeroCompositionVariant,
  getMovieAccentPalette,
} from './moviePalette';

test('getMovieAccentPalette returns deterministic Cinema Midnight palettes with valid contrast ink', () => {
  const filmA = { districtMovieId: 'm1', title: 'Ramayana', genres: ['Epic', 'Mythological'] };
  const p1 = getMovieAccentPalette(filmA);
  const p2 = getMovieAccentPalette(filmA);

  assert.equal(p1.id, p2.id);
  assert.ok(['champagne', 'amber', 'coral'].includes(p1.id));
  assert.ok(p1.accent.startsWith('#'));
  assert.ok(p1.accentText.startsWith('#'));
  assert.ok(p1.inkOnAccent === '#FFFFFF' || p1.inkOnAccent === '#15171C');
});

test('getMovieAccentPalette produces distinct identities across different genre films without purple primary', () => {
  const rom = getMovieAccentPalette({ districtMovieId: 'm2', title: 'Love Letter', genres: ['Romance'] });
  const scifi = getMovieAccentPalette({ districtMovieId: 'm3', title: 'Orbital', genres: ['Sci-Fi'] });
  const comedy = getMovieAccentPalette({ districtMovieId: 'm4', title: 'Sunday Laughs', genres: ['Comedy'] });

  assert.ok(['coral', 'champagne', 'amber'].includes(rom.id));
  assert.ok(['cinema_blue', 'teal', 'champagne'].includes(scifi.id));
  assert.ok(['teal', 'emerald', 'champagne'].includes(comedy.id));
  assert.equal(VIBRANT_FILM_PALETTES.some((p) => p.id === 'violet'), false);
});

test('getHeroCompositionVariant cycles cleanly across editorial variants', () => {
  assert.equal(getHeroCompositionVariant(0), 'split-poster');
  assert.equal(getHeroCompositionVariant(1), 'framed-gallery');
  assert.equal(getHeroCompositionVariant(2), 'editorial-duo');
  assert.equal(getHeroCompositionVariant(3), 'split-poster');
  assert.ok(VIBRANT_FILM_PALETTES.length >= 6);
});
