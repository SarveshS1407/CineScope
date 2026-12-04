import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAspectRatio,
  calculateDiagonalMeters,
  computeProportionalScreenComparison,
  createDefaultDiscoveryFilters,
  deriveSeatCategorySections,
  filterDiscoveryCatalog,
  getTimeOfDaySlot,
} from './cinemaSpecs';
import type { AuditoriumSpec, Cinema, Movie, Seat3D, Show } from './types';

const makeSpec = (overrides: Partial<AuditoriumSpec> = {}): AuditoriumSpec => ({
  id: 'audi-test-1',
  cinemaId: 'cin-test',
  screenNumber: 1,
  name: 'Screen 1 · Grand IMAX',
  format: 'IMAX 2D',
  projectionSystem: 'Dual 4K Laser',
  audioSpec: {
    audioTechnology: 'IMAX 12-Channel',
    channelConfiguration: '12.0 Precision Array',
    verifiedSpeakerCount: 24,
    speakerCountVerified: true,
    frontSpeakers: '3 Main Screen Arrays',
    surroundSpeakers: '12 Side & Rear Surrounds',
    overheadSpeakers: '4 Overhead Channels',
    subwooferConfig: 'Dual Sub-Bass Arrays',
    acousticNotes: 'Calibrated demo spec',
  },
  rows: 9,
  seatsPerRow: 12,
  screenWidth: 16.4,
  screenHeight: 7.4,
  screenElevation: 1.5,
  screenZ: -7.5,
  firstRowZ: -2.2,
  rowSpacing: 1.15,
  seatSpacing: 0.85,
  floorSlopeDeg: 13.5,
  aisleAfterColumns: [6],
  reclinerRowsFromBack: 2,
  primeRowStart: 3,
  accessibleSeatCoords: [],
  reconstructionConfidence: 'VERIFIED',
  reconstructionSource: 'Blueprint',
  lastVerifiedDate: '2026-10-28',
  modelReference: 'ref-1',
  ...overrides,
});

describe('cinemaSpecs pure domain calculations', () => {
  it('computes screen aspect ratio and diagonal accurately', () => {
    const ar = calculateAspectRatio(16.4, 7.4);
    assert.equal(ar.ratioNumeric, 2.22);
    assert.equal(ar.ratioLabel, '2.22:1');
    assert.equal(calculateDiagonalMeters(16.4, 7.4), 17.99);
  });

  it('computes proportional screen sizes strictly on a shared metric scale', () => {
    const large = makeSpec({ id: 'a1', screenWidth: 16.4, screenHeight: 7.4 });
    const small = makeSpec({ id: 'a2', screenNumber: 3, screenWidth: 10.2, screenHeight: 4.4 });
    const comparison = computeProportionalScreenComparison([large, small], {
      'cin-test': {
        id: 'cin-test',
        name: 'Test Multiplex',
        chain: 'Test',
        city: 'Mumbai',
        locality: 'Lower Parel',
        address: 'Test Addr',
        distanceKm: 2.0,
        coordinates: { lat: 19, lng: 72 },
        rating: 4.8,
        photo: '',
        amenities: [],
        formats: ['IMAX 2D'],
        auditoriumIds: ['a1', 'a2'],
        dataSourceLabel: 'Sample',
      },
    });

    assert.equal(comparison.sharedScaleMaxWidthMeters, 18);
    assert.ok(comparison.entries[0].proportionalWidthPct > comparison.entries[1].proportionalWidthPct);
    const ratioOfWidths =
      comparison.entries[0].proportionalWidthPct / comparison.entries[1].proportionalWidthPct;
    assert.ok(Math.abs(ratioOfWidths - 16.4 / 10.2) < 0.02);
    assert.equal(comparison.entries[0].relativeAreaPctOfLargest, 100);
    assert.ok(comparison.entries[1].relativeAreaPctOfLargest < 45);
  });

  it('derives dynamic 3D seat category sections from actual seat data', () => {
    const seats: Seat3D[] = [
      { id: 'A1', auditoriumId: 'a1', row: 'A', rowIndex: 0, number: 1, x: -2, y: 0, z: -2, category: 'CLASSIC', priceMultiplier: 1, price: 300, status: 'AVAILABLE' },
      { id: 'B1', auditoriumId: 'a1', row: 'B', rowIndex: 1, number: 1, x: 2, y: 0.25, z: -0.8, category: 'CLASSIC', priceMultiplier: 1, price: 300, status: 'OCCUPIED' },
      { id: 'D1', auditoriumId: 'a1', row: 'D', rowIndex: 3, number: 1, x: 0, y: 0.75, z: 1.5, category: 'PRIME', priceMultiplier: 1.25, price: 400, status: 'AVAILABLE' },
      { id: 'H1', auditoriumId: 'a1', row: 'H', rowIndex: 7, number: 1, x: 0, y: 1.75, z: 6.0, category: 'RECLINER', priceMultiplier: 1.8, price: 650, status: 'AVAILABLE' },
      { id: 'I1', auditoriumId: 'a1', row: 'I', rowIndex: 8, number: 1, x: 0, y: 2.0, z: 7.2, category: 'RECLINER', priceMultiplier: 1.8, price: 650, status: 'AVAILABLE' },
    ];

    const sections = deriveSeatCategorySections(seats);
    assert.equal(sections.length, 3);
    assert.equal(sections[0].rowRangeText, 'Rows A–B');
    assert.equal(sections[0].availableCount, 1);
    assert.equal(sections[1].rowRangeText, 'Row D');
    assert.equal(sections[2].rowRangeText, 'Rows H–I');
    assert.equal(sections[2].minPrice, 650);
    assert.ok(sections[2].anchor3D.z > sections[0].anchor3D.z);
  });

  it('composes multi-facet filters accurately (Bengaluru + Tomorrow + Evening + IMAX + English + Under 500)', () => {
    assert.equal(getTimeOfDaySlot('18:30'), 'EVENING');
    assert.equal(getTimeOfDaySlot('09:30'), 'MORNING');
    assert.equal(getTimeOfDaySlot('14:00'), 'AFTERNOON');
    assert.equal(getTimeOfDaySlot('21:45'), 'NIGHT');

    const movie: Movie = {
      id: 'm1',
      title: 'Orbital Zero',
      tagline: '',
      description: '',
      poster: '',
      backdrop: '',
      genres: ['Sci-Fi'],
      durationMinutes: 140,
      certification: 'UA 13+',
      languages: ['English', 'Hindi'],
      formats: ['IMAX 2D'],
      releaseDate: '2026-11-10',
      rating: 8.8,
      votesCount: '10K',
      status: 'NOW_SHOWING',
      trailerDuration: '2:15',
      trailerCaption: '',
      cast: [],
      crew: [],
    };
    const cinema: Cinema = {
      id: 'c1',
      name: 'Horizon Indiranagar',
      chain: 'Horizon',
      city: 'Bengaluru',
      locality: 'Indiranagar',
      address: '100 Ft Rd',
      distanceKm: 3.1,
      coordinates: { lat: 12.97, lng: 77.64 },
      rating: 4.7,
      photo: '',
      amenities: ['Dolby Atmos', 'Recliner Seats'],
      formats: ['IMAX 2D'],
      auditoriumIds: ['a1'],
      dataSourceLabel: 'Sample',
    };
    const audi = makeSpec({ id: 'a1', cinemaId: 'c1', screenNumber: 2, format: 'IMAX 2D' });
    const shows: Show[] = [
      {
        id: 's-match',
        movieId: 'm1',
        cinemaId: 'c1',
        auditoriumId: 'a1',
        date: '2026-11-22',
        startTime: '18:15',
        language: 'English',
        format: 'IMAX 2D',
        basePrice: 440,
        availabilityLabel: 'Available',
        initialOccupiedSeats: [],
      },
      {
        id: 's-too-expensive',
        movieId: 'm1',
        cinemaId: 'c1',
        auditoriumId: 'a1',
        date: '2026-11-22',
        startTime: '19:30',
        language: 'English',
        format: 'IMAX 2D',
        basePrice: 560,
        availabilityLabel: 'Available',
        initialOccupiedSeats: [],
      },
    ];

    const filters = {
      ...createDefaultDiscoveryFilters('Bengaluru'),
      date: '2026-11-22',
      timeSlots: ['EVENING' as const],
      languages: ['English'],
      formats: ['IMAX 2D' as const],
      customMaxPrice: 500,
    };

    const result = filterDiscoveryCatalog(filters, {
      movies: [movie],
      cinemas: [cinema],
      auditoriums: [audi],
      shows,
    });

    assert.equal(result.matchedShows.length, 1);
    assert.equal(result.matchedShows[0].id, 's-match');
    assert.equal(result.matchedMovies.length, 1);
    assert.equal(result.matchedCinemas.length, 1);
  });
});
