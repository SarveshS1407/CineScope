import test from 'node:test';
import assert from 'node:assert/strict';
import type { DistrictMovie } from '../server/districtMcp/types';
import {
  MOOD_CATALOG,
  compareMovieDNA,
  computeMovieDNA,
  findSimilarMoviesByDNA,
  matchMoviesToMood,
  parseRuntimeMinutes,
} from './movieIntelligence';

function makeMovie(overrides: Partial<DistrictMovie>): DistrictMovie {
  return {
    districtMovieId: overrides.districtMovieId ?? 'm-1',
    title: overrides.title ?? 'Sample Film',
    description: overrides.description ?? '',
    posterUrl: null,
    listingUrl: null,
    genres: overrides.genres ?? [],
    languages: overrides.languages ?? ['English'],
    certification: overrides.certification ?? 'UA',
    durationText: overrides.durationText ?? '2h 10m',
    releaseDate: overrides.releaseDate ?? '2026-11-01',
    status: 'NOW_SHOWING',
    bookableCinemasCount: 5,
    cast: [],
    sourceProvider: 'district_mcp',
    retrievedAt: '2026-11-26T00:00:00.000Z',
    freshness: 'LIVE',
    tmdbCrossReferenceKey: '',
  };
}

const CATALOG: DistrictMovie[] = [
  makeMovie({
    districtMovieId: 'feel-good-comedy',
    title: 'Sunny Side Bakery',
    genres: ['Comedy', 'Family'],
    languages: ['English', 'Tamil'],
    durationText: '1h 45m',
    description:
      'A charming, heartwarming misadventure about friends saving a neighbourhood bakery with plenty of laughs and playful banter.',
  }),
  makeMovie({
    districtMovieId: 'dark-horror',
    title: 'Midnight Corridor',
    genres: ['Horror', 'Thriller'],
    languages: ['English'],
    durationText: '1h 52m',
    description:
      'A brutal supernatural haunting traps investigators inside a cursed hospital filled with terror, murder, and nightmares.',
  }),
  makeMovie({
    districtMovieId: 'spy-thriller',
    title: 'Operation Mole',
    genres: ['Action', 'Thriller', 'Crime'],
    languages: ['Hindi', 'Tamil', 'Telugu'],
    durationText: '2h 25m',
    description:
      'An undercover espionage mission uncovers a high-stakes conspiracy and relentless chase to expose a mole inside intelligence.',
  }),
  makeMovie({
    districtMovieId: 'epic-fantasy',
    title: 'Ramayana: Realm of Dawn',
    genres: ['Epic', 'Mythological', 'Adventure'],
    languages: ['Hindi', 'Tamil', 'English'],
    durationText: '2h 55m',
    description:
      'A grand mythological odyssey across ancient kingdoms, cosmic battles, and an unforgettable visual spectacle.',
  }),
  makeMovie({
    districtMovieId: 'intimate-drama',
    title: 'Letters to My Father',
    genres: ['Drama', 'Biography'],
    languages: ['Malayalam'],
    durationText: '2h 08m',
    description:
      'A deeply moving family story of sacrifice, grief, forgiveness, and enduring devotion between a father and daughter.',
  }),
  makeMovie({
    districtMovieId: 'pure-romance',
    title: 'Monsoon in Pondicherry',
    genres: ['Romance', 'Drama'],
    languages: ['Tamil'],
    durationText: '2h 02m',
    description:
      'Two architects reunite during a coastal monsoon in a tender love story filled with longing, passion, and quiet affection.',
  }),
  makeMovie({
    districtMovieId: 'cerebral-scifi',
    title: 'The Memory Labyrinth',
    genres: ['Sci-Fi', 'Mystery', 'Psychological'],
    languages: ['English'],
    durationText: '2h 18m',
    description:
      'A detective unravels a layered timeline conspiracy questioning memory, identity, and moral truth.',
  }),
  makeMovie({
    districtMovieId: 'missing-metadata',
    title: 'Untitled Listing',
    genres: [],
    languages: ['Tamil'],
    durationText: '',
    description: '',
  }),
];

test('parseRuntimeMinutes handles hours+minutes, minutes-only, and invalid values', () => {
  assert.equal(parseRuntimeMinutes('2h 25m'), 145);
  assert.equal(parseRuntimeMinutes('1h 45m'), 105);
  assert.equal(parseRuntimeMinutes('132 mins'), 132);
  assert.equal(parseRuntimeMinutes('', 118), 118);
  assert.equal(parseRuntimeMinutes('unknown'), null);
});

test('MoodMatch penalises incompatible genres and prevents horror/action from polluting Feel Good or Relax', () => {
  const feelGood = matchMoviesToMood(CATALOG, 'feel_good');
  assert.ok(feelGood.length > 0);
  assert.equal(feelGood[0].movie.districtMovieId, 'feel-good-comedy');
  assert.equal(
    feelGood.some((r) => r.movie.districtMovieId === 'dark-horror'),
    false,
    'Dark horror must never be recommended for Feel Good',
  );
  assert.equal(
    feelGood.some((r) => r.movie.districtMovieId === 'spy-thriller'),
    false,
    'Crime spy thriller must not pollute Feel Good',
  );

  const relax = matchMoviesToMood(CATALOG, 'relax');
  assert.equal(
    relax.some((r) => r.movie.districtMovieId === 'dark-horror'),
    false,
    'Dark horror must never appear under Relax',
  );
});

test('MoodMatch matches every supported mood logically and respects whole-word boundaries', () => {
  // Award-winning drama with "award" should NOT trigger "war" keyword
  const awardDrama = makeMovie({
    districtMovieId: 'award-drama',
    title: 'The Award Ceremony',
    genres: ['Drama'],
    description: 'An award-winning quiet portrait of a painter moving forward toward retirement.',
  });
  const intenseCheck = matchMoviesToMood([awardDrama], 'something_intense');
  assert.equal(intenseCheck.length, 0, '"award" and "toward" must not falsely trigger "war"');

  // Verify top matches across key moods
  assert.equal(matchMoviesToMood(CATALOG, 'laugh')[0]?.movie.districtMovieId, 'feel-good-comedy');
  assert.equal(matchMoviesToMood(CATALOG, 'get_emotional')[0]?.movie.districtMovieId, 'intimate-drama');
  assert.equal(matchMoviesToMood(CATALOG, 'romantic')[0]?.movie.districtMovieId, 'pure-romance');
  assert.equal(matchMoviesToMood(CATALOG, 'escape_reality')[0]?.movie.districtMovieId, 'epic-fantasy');
  assert.equal(matchMoviesToMood(CATALOG, 'think_deeply')[0]?.movie.districtMovieId, 'cerebral-scifi');

  const thrillerTop = matchMoviesToMood(CATALOG, 'thrill_me').map((r) => r.movie.districtMovieId);
  assert.ok(thrillerTop.includes('spy-thriller'));

  // Every mood in MOOD_CATALOG returns a valid structured array without throwing
  for (const mood of MOOD_CATALOG) {
    const res = matchMoviesToMood(CATALOG, mood.id);
    assert.ok(Array.isArray(res));
    for (const item of res) {
      assert.ok(item.explanation.length > 10);
      assert.notEqual(item.explanation, 'AI thinks you will love this.');
      if (item.matchScore !== null) {
        assert.ok(item.matchScore >= 38 && item.matchScore <= 96);
      }
    }
  }
});

test('MoodMatch deduplicates movies, excludes missing metadata, and supports language/runtime/contradictory filters', () => {
  const dupCatalog = [...CATALOG, CATALOG[0], CATALOG[2]];
  const laugh = matchMoviesToMood(dupCatalog, 'laugh');
  const ids = laugh.map((r) => r.movie.districtMovieId);
  assert.equal(new Set(ids).size, ids.length, 'Duplicates must be removed');
  assert.equal(
    ids.includes('missing-metadata'),
    false,
    'Movies with zero metadata must be excluded from scored mood matches',
  );

  // Language filter
  const malayalamEmotional = matchMoviesToMood(CATALOG, 'get_emotional', undefined, 0, {
    language: 'Malayalam',
  });
  assert.equal(malayalamEmotional.length, 1);
  assert.equal(malayalamEmotional[0].movie.districtMovieId, 'intimate-drama');

  // Runtime filter (epic >= 150m)
  const epicEscape = matchMoviesToMood(CATALOG, 'escape_reality', undefined, 0, {
    runtime: 'epic',
  });
  assert.equal(epicEscape.length, 1);
  assert.equal(epicEscape[0].movie.districtMovieId, 'epic-fantasy');

  // Contradictory filter: Feel Good + Intense runtime/intensity -> honest empty result
  const impossible = matchMoviesToMood(CATALOG, 'laugh', undefined, 0, {
    language: 'French',
  });
  assert.equal(impossible.length, 0);

  // Empty catalog
  assert.deepEqual(matchMoviesToMood([], 'thrill_me'), []);
});

test('Movie DNA returns honest unavailable state for missing metadata instead of fabricating scores', () => {
  const emptyMovie = CATALOG.find((m) => m.districtMovieId === 'missing-metadata')!;
  const dna = computeMovieDNA(emptyMovie);
  assert.equal(dna.available, false);
  assert.equal(dna.confidence, 'INSUFFICIENT');
  assert.equal(dna.dominantTrait, null);
  assert.ok(dna.attributes.every((a) => a.score === null && a.confidence === 'INSUFFICIENT'));
});

test('Movie DNA differentiates distinct genres cleanly without inflated flat floors', () => {
  const comedyDna = computeMovieDNA(CATALOG.find((m) => m.districtMovieId === 'feel-good-comedy')!);
  const horrorDna = computeMovieDNA(CATALOG.find((m) => m.districtMovieId === 'dark-horror')!);
  const spyDna = computeMovieDNA(CATALOG.find((m) => m.districtMovieId === 'spy-thriller')!);

  assert.equal(comedyDna.available, true);
  assert.equal(comedyDna.confidence, 'HIGH');

  const getScore = (dna: ReturnType<typeof computeMovieDNA>, key: string) =>
    dna.attributes.find((a) => a.key === key)?.score ?? 0;

  assert.ok(getScore(comedyDna, 'comedy') >= 65, 'Comedy film should score high on Comedy');
  assert.ok(getScore(comedyDna, 'suspense') <= 20, 'Light comedy should score low on Suspense');
  assert.ok(getScore(horrorDna, 'suspense') >= 60, 'Horror thriller should score high on Suspense');
  assert.ok(getScore(horrorDna, 'comedy') <= 15, 'Dark horror should score minimal on Comedy');
  assert.ok(getScore(spyDna, 'actionIntensity') >= 60, 'Spy action film should score high on Action');
});

test('Movie DNA comparison does not inflate similarity between unrelated films and handles insufficient data honestly', () => {
  const comedyDna = computeMovieDNA(CATALOG.find((m) => m.districtMovieId === 'feel-good-comedy')!);
  const horrorDna = computeMovieDNA(CATALOG.find((m) => m.districtMovieId === 'dark-horror')!);
  const spyDna = computeMovieDNA(CATALOG.find((m) => m.districtMovieId === 'spy-thriller')!);
  const emptyDna = computeMovieDNA(CATALOG.find((m) => m.districtMovieId === 'missing-metadata')!);

  const unrelated = compareMovieDNA(comedyDna, horrorDna);
  assert.equal(unrelated.comparable, true);
  assert.ok(
    (unrelated.similarityPercent ?? 100) <= 42,
    `Unrelated comedy vs horror should have low similarity (got ${unrelated.similarityPercent})`,
  );

  const related = compareMovieDNA(horrorDna, spyDna);
  assert.equal(related.comparable, true);
  assert.ok(
    (related.similarityPercent ?? 0) > (unrelated.similarityPercent ?? 100),
    'Horror/Thriller and Action/Thriller should be more similar than Comedy and Horror',
  );

  const missingCmp = compareMovieDNA(comedyDna, emptyDna);
  assert.equal(missingCmp.comparable, false);
  assert.equal(missingCmp.similarityPercent, null);

  // Similar movies excludes insufficient-data listings and itself
  const similarToSpy = findSimilarMoviesByDNA(
    CATALOG.find((m) => m.districtMovieId === 'spy-thriller')!,
    CATALOG,
    undefined,
    3,
  );
  assert.equal(similarToSpy.some((s) => s.movie.districtMovieId === 'missing-metadata'), false);
  assert.equal(similarToSpy.some((s) => s.movie.districtMovieId === 'spy-thriller'), false);
});
