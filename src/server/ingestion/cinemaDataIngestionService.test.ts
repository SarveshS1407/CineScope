import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CinemaDataIngestionService,
  deduplicateCinemas,
  deduplicateMovies,
  deduplicateScreenings,
} from './cinemaDataIngestionService';
import type { AuditoriumSpec, Cinema, Movie, Show } from '../../domain/types';

const TEST_MOVIE: Movie = {
  id: 'unit-movie-1',
  title: 'Test Feature',
  tagline: '',
  description: 'Unit test movie fixture',
  poster: '',
  backdrop: '',
  genres: ['Drama'],
  durationMinutes: 130,
  certification: 'UA 13+',
  languages: ['Tamil'],
  formats: ['2D Standard'],
  releaseDate: '2026-11-20',
  rating: 0,
  votesCount: '0',
  status: 'NOW_SHOWING',
  featured: false,
  trending: false,
  recommended: false,
  trailerDuration: '',
  trailerCaption: '',
  cast: [],
  crew: [],
};

const TEST_CINEMA: Cinema = {
  id: 'unit-cin-1',
  name: 'Test Multiplex',
  chain: 'Test',
  city: 'Chennai',
  locality: 'Kilpauk',
  address: 'Kilpauk, Chennai',
  distanceKm: 2.1,
  coordinates: { lat: 13.0827, lng: 80.2707 },
  rating: 4.5,
  photo: '',
  formats: ['2D Standard'],
  amenities: ['Dolby Atmos'],
  auditoriumIds: ['unit-audi-1'],
  dataSourceLabel: 'Unit test',
};

const TEST_AUDI: AuditoriumSpec = {
  id: 'unit-audi-1',
  cinemaId: 'unit-cin-1',
  name: 'Screen 1',
  screenNumber: 1,
  format: '2D Standard',
  projectionSystem: '2K Digital',
  screenCurvature: 'Flat',
  rows: 8,
  seatsPerRow: 10,
  rowSpacing: 1.0,
  seatSpacing: 0.65,
  floorSlopeDeg: 10,
  aisleAfterColumns: [5],
  screenWidth: 12,
  screenHeight: 5.5,
  screenElevation: 1.6,
  screenZ: -4.2,
  firstRowZ: 2.0,
  reclinerRowsFromBack: 0,
  primeRowStart: 4,
  accessibleSeatCoords: [],
  reconstructionConfidence: 'ESTIMATED',
  geometryClassification: 'ESTIMATED_RECONSTRUCTION',
  reconstructionSource: 'Unit test',
  lastVerifiedDate: '2026-11-21',
  modelReference: 'unit-std-v1',
  audioSpec: {
    audioTechnology: 'Dolby Atmos',
    channelConfiguration: null,
    verifiedSpeakerCount: null,
    speakerCountVerified: false,
    frontSpeakers: null,
    surroundSpeakers: null,
    overheadSpeakers: null,
    subwooferConfig: null,
    acousticNotes: 'Not verified',
  },
};

const TEST_SHOW: Show = {
  id: 'unit-show-1',
  movieId: 'unit-movie-1',
  cinemaId: 'unit-cin-1',
  auditoriumId: 'unit-audi-1',
  date: '2026-11-21',
  startTime: '19:30',
  language: 'Tamil',
  format: '2D Standard',
  basePrice: 180,
  availabilityLabel: 'Available',
  initialOccupiedSeats: ['A1'],
  status: 'ACTIVE',
};

describe('CinemaDataIngestionService', () => {
  it('never injects fabricated movies, cinemas, or showtimes when commercial REST partners are absent', async () => {
    const service = new CinemaDataIngestionService({ env: {} });
    const snapshot = await service.triggerManualSync();
    const state = service.getCatalogState();

    assert.equal(snapshot.overallDataState, 'UNAVAILABLE');
    assert.equal(snapshot.fixtureModeActive, false);
    assert.equal(state.movies.length, 0);
    assert.equal(state.cinemas.length, 0);
    assert.equal(state.shows.length, 0);
    assert.equal(snapshot.tmdbAttributionActive, false);
  });

  it('never allows TMDB alone to inject movies into Now Showing without authorised ticketing feeds', async () => {
    const mockFetch = async (): Promise<Response> =>
      new Response(JSON.stringify({ results: [{ id: 99001, title: 'TMDB Only Film' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    const service = new CinemaDataIngestionService({
      env: { tmdbAccessToken: 'test-token-value' },
      fetchImpl: mockFetch,
    });

    await service.triggerManualSync();
    const state = service.getCatalogState();
    assert.equal(state.movies.length, 0);
  });

  it('deduplicates BMS and District screenings while preserving both provider links and flagging price discrepancies', () => {
    const moviesById = new Map([[TEST_MOVIE.id, TEST_MOVIE]]);
    const cinemasById = new Map([[TEST_CINEMA.id, TEST_CINEMA]]);
    const audisById = new Map([[TEST_AUDI.id, TEST_AUDI]]);

    const bmsShow: Show = {
      ...TEST_SHOW,
      id: 'bms-s1',
      basePrice: 360,
      availabilityLabel: 'Available',
      sourceProvider: 'bookmyshow_partner',
      providerSources: ['bms'],
      providerRecords: [
        {
          provider: 'bms',
          externalId: 'bms-ext-101',
          sourceUrl: 'https://in.bookmyshow.com/buytickets/sample-101',
          price: 360,
          availabilityLabel: 'Available',
          lastSyncedAt: '2026-11-21T00:00:00Z',
        },
      ],
      bookingLinks: { bms: 'https://in.bookmyshow.com/buytickets/sample-101' },
    };
    const districtShow: Show = {
      ...TEST_SHOW,
      id: 'dist-s1',
      basePrice: 390,
      availabilityLabel: 'Filling Fast',
      sourceProvider: 'district_partner',
      providerSources: ['district'],
      providerRecords: [
        {
          provider: 'district',
          externalId: 'dist-ext-202',
          sourceUrl: 'https://www.district.in/movies/sample-202',
          price: 390,
          availabilityLabel: 'Filling Fast',
          lastSyncedAt: '2026-11-21T00:00:00Z',
        },
      ],
      bookingLinks: { district: 'https://www.district.in/movies/sample-202' },
    };

    const result = deduplicateScreenings(
      [bmsShow],
      [districtShow],
      moviesById,
      cinemasById,
      audisById,
    );

    assert.equal(result.merged.length, 1);
    assert.equal(result.deduplicatedCount, 1);
    assert.equal(result.discrepancyCount, 2);
    const merged = result.merged[0];
    assert.deepEqual(merged.providerSources?.sort(), ['bms', 'district']);
    assert.equal(merged.providerRecords?.length, 2);
    assert.ok(merged.bookingLinks?.bms);
    assert.ok(merged.bookingLinks?.district);
    assert.ok(merged.discrepancies?.some((d) => d.field === 'price'));
  });

  it('deduplicates identical movie and cinema records across sources', () => {
    const dupMovie = { ...TEST_MOVIE, id: 'dup-movie-1' };
    const mergedMovies = deduplicateMovies([TEST_MOVIE], [dupMovie]);
    assert.equal(mergedMovies.deduplicatedCount, 1);
    assert.equal(mergedMovies.merged.length, 1);

    const dupCinema = { ...TEST_CINEMA, id: 'dup-cin-1' };
    const mergedCinemas = deduplicateCinemas([TEST_CINEMA], [dupCinema]);
    assert.equal(mergedCinemas.deduplicatedCount, 1);
    assert.equal(mergedCinemas.merged.length, 1);
  });
});
