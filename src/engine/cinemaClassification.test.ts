import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyCinemaVenue,
  buildCinemaFilterCatalog,
  filterClassifiedCinemas,
  type CinemaClassificationInput,
} from './cinemaClassification';

const SAMPLE_VENUES: Array<CinemaClassificationInput & { movies?: Array<{ title: string }> }> = [
  {
    cinemaId: '1022304',
    cinemaName: 'PVR VR Mall, Anna Nagar, Chennai',
    locality: 'Anna Nagar',
    formats: ['2D', '3D', 'IMAX 3D'],
    screens: ['AUDI 01', 'AUDI 02'],
    movies: [{ title: 'Ramayana' }],
  },
  {
    cinemaId: '1020779',
    cinemaName: 'INOX Phoenix Market City, Velachery, Chennai',
    locality: 'Velachery',
    formats: ['2D', 'IMAX 3D'],
    screens: ['IMAX', 'AUDI 02'],
    movies: [{ title: 'Ramayana' }],
  },
  {
    cinemaId: '1022257',
    cinemaName: 'PVR Escape, Express Avenue Mall, Royapettah, Chennai',
    locality: 'Royapettah',
    formats: ['2D', '3D'],
    screens: ['AUDI 01'],
    movies: [{ title: 'Ramayana' }],
  },
  {
    cinemaId: '999001',
    cinemaName: "PVR Director's Cut, Ambience Mall, Gurugram",
    locality: 'Ambience Mall',
    formats: ['2D'],
    screens: ['AUDI 01'],
  },
  {
    cinemaId: '999002',
    cinemaName: 'PVR Luxe, Phoenix Market City, Chennai',
    locality: 'Velachery',
    formats: ['2D'],
    screens: ['LUXE 01'],
  },
  {
    cinemaId: '999003',
    cinemaName: 'PVR INOX Maison, Jio World Drive, Mumbai',
    locality: 'BKC',
    formats: ['2D', 'IMAX 3D'],
    screens: ['MAISON 01'],
  },
  {
    cinemaId: '999004',
    cinemaName: 'PVR INOX Oberoi Mall, Goregaon, Mumbai',
    locality: 'Goregaon',
    formats: ['2D', '3D'],
    screens: ['AUDI 01'],
  },
  {
    cinemaId: '10185',
    cinemaName: 'AGS Cinemas, OMR, Navlur, Chennai',
    locality: 'Navlur',
    formats: ['2D', '3D'],
    screens: ['SCREEN 1', 'SCREEN 2'],
  },
  {
    cinemaId: '9505',
    cinemaName: 'Cinepolis BSR Mall, OMR, Thoraipakkam, Chennai',
    locality: 'Thoraipakkam',
    formats: ['2D', '3D'],
    screens: ['AUDI 01'],
  },
  {
    cinemaId: '1037033',
    cinemaName: 'Sangam Cinemas (4K RGB Laser Dolby Atmos 64CH | Couple Sofa), Kilpauk, Chennai',
    locality: 'Kilpauk',
    formats: ['2D', '3D'],
    amenities: ['4K RGB Laser', 'Dolby Atmos'],
    screens: ['SANGAM', 'PADMAM', 'D LOUNGE'],
    movies: [{ title: 'Ramayana' }],
  },
  {
    cinemaId: '1044001',
    cinemaName: 'Woodlands Theatre, Royapettah, Chennai',
    locality: 'Royapettah',
    formats: ['2D'],
    screens: ['MAIN SCREEN'],
  },
  {
    cinemaId: '1099999',
    cinemaName: 'Apollo Pavilion',
    locality: 'Central',
    formats: ['2D'],
    screens: [],
  },
];

test('classifies PVR, INOX, PVR INOX, Director’s Cut, Luxe, and specialty PVR brands accurately', () => {
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[0]).pvrSubcategory, 'pvr');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[1]).pvrSubcategory, 'inox');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[1]).operatorType, 'PVR');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[2]).pvrSubcategory, 'pvr_other_brands');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[2]).brandName, 'PVR Escape');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[3]).pvrSubcategory, 'pvr_directors_cut');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[4]).pvrSubcategory, 'pvr_luxe');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[5]).pvrSubcategory, 'pvr_other_brands');
  assert.equal(classifyCinemaVenue(SAMPLE_VENUES[6]).pvrSubcategory, 'pvr_inox');
});

test('classifies Non-PVR chains, premium independents, single-screen theatres, and honest UNKNOWN venues', () => {
  const ags = classifyCinemaVenue(SAMPLE_VENUES[7]);
  assert.equal(ags.operatorType, 'NON_PVR');
  assert.equal(ags.nonPvrSubcategory, 'regional_chains');
  assert.equal(ags.verifiedChainSlug, 'ags_cinemas');
  assert.equal(ags.classificationConfidence, 'HIGH');

  const cinepolis = classifyCinemaVenue(SAMPLE_VENUES[8]);
  assert.equal(cinepolis.operatorType, 'NON_PVR');
  assert.equal(cinepolis.nonPvrSubcategory, 'other_multiplex_chains');
  assert.equal(cinepolis.verifiedChainSlug, 'cinepolis');

  const sangam = classifyCinemaVenue(SAMPLE_VENUES[9]);
  assert.equal(sangam.operatorType, 'NON_PVR');
  assert.equal(sangam.nonPvrSubcategory, 'premium_independent');
  assert.equal(sangam.classificationConfidence, 'MEDIUM');
  assert.equal(sangam.parentOperator, null);

  const singleScreen = classifyCinemaVenue(SAMPLE_VENUES[10]);
  assert.equal(singleScreen.operatorType, 'NON_PVR');
  assert.equal(singleScreen.nonPvrSubcategory, 'single_screen');
  assert.equal(singleScreen.venueType, 'SINGLE_SCREEN');

  const unknown = classifyCinemaVenue(SAMPLE_VENUES[11]);
  assert.equal(unknown.operatorType, 'UNKNOWN');
  assert.equal(unknown.classificationConfidence, 'LOW');
  assert.equal(unknown.parentOperator, null);
});

test('deduplicates cinemas strictly by cinemaId and computes only populated subcategories', () => {
  const withDuplicates = [...SAMPLE_VENUES, SAMPLE_VENUES[0], SAMPLE_VENUES[9]];
  const catalog = buildCinemaFilterCatalog(withDuplicates);

  assert.equal(catalog.deduplicated.length, SAMPLE_VENUES.length);
  assert.equal(catalog.counts.all, 12);
  assert.equal(catalog.counts.pvr, 7);
  assert.equal(catalog.counts.nonPvr, 4);
  assert.equal(catalog.counts.unknown, 1);

  assert.deepEqual(
    catalog.localNonPvrChains.map((c) => c.id).sort(),
    ['chain:ags_cinemas', 'chain:cinepolis'],
  );
});

test('filters independently by operator classification, subcategory/chain, screening format, and search', () => {
  const catalog = buildCinemaFilterCatalog(SAMPLE_VENUES);

  // PVR + IMAX 3D (keeps screening format strictly separate from operator filter)
  const pvrImax = filterClassifiedCinemas(catalog.deduplicated, {
    primary: 'PVR',
    subcategory: 'ALL',
    format: 'IMAX 3D',
  });
  assert.deepEqual(
    pvrImax.map((i) => i.venue.cinemaId).sort(),
    ['1020779', '1022304', '999003'],
  );

  // PVR -> INOX subcategory
  const onlyInox = filterClassifiedCinemas(catalog.deduplicated, {
    primary: 'PVR',
    subcategory: 'inox',
    format: 'ALL',
  });
  assert.equal(onlyInox.length, 1);
  assert.equal(onlyInox[0].venue.cinemaId, '1020779');

  // Non-PVR -> local verified chain AGS Cinemas
  const onlyAgs = filterClassifiedCinemas(catalog.deduplicated, {
    primary: 'NON_PVR',
    subcategory: 'chain:ags_cinemas',
    format: 'ALL',
  });
  assert.equal(onlyAgs.length, 1);
  assert.equal(onlyAgs[0].venue.cinemaId, '10185');

  // Non-PVR -> Premium Independent + 3D
  const prem3D = filterClassifiedCinemas(catalog.deduplicated, {
    primary: 'NON_PVR',
    subcategory: 'premium_independent',
    format: '3D',
  });
  assert.equal(prem3D.length, 1);
  assert.equal(prem3D[0].venue.cinemaId, '1037033');

  // Unknown venues remain honestly discoverable without polluting PVR or Non-PVR
  const unknowns = filterClassifiedCinemas(catalog.deduplicated, {
    primary: 'UNKNOWN',
    subcategory: 'ALL',
    format: 'ALL',
  });
  assert.equal(unknowns.length, 1);
  assert.equal(unknowns[0].venue.cinemaId, '1099999');
});
