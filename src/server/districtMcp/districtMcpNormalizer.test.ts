import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildMovieCrossReferenceKey,
  deriveDistrictAvailabilityFromInventory,
  formatIstShowtime,
  normalizeDiscoveryMovies,
  normalizeLocationSearchResponse,
  normalizeMovieShowtimesResponse,
  normalizeSearchResponse,
  normalizeSeatMapResponse,
  parseScreenAndAudioAttributes,
} from './districtMcpNormalizer';

describe('districtMcpNormalizer', () => {
  it('derives honest availability states strictly from verified seat counts', () => {
    assert.equal(deriveDistrictAvailabilityFromInventory(null).state, 'UNAVAILABLE');
    assert.equal(deriveDistrictAvailabilityFromInventory(undefined).state, 'UNAVAILABLE');
    assert.equal(deriveDistrictAvailabilityFromInventory(0).state, 'SOLD_OUT');
    assert.equal(deriveDistrictAvailabilityFromInventory(9, 200).state, 'LIMITED');
    assert.equal(deriveDistrictAvailabilityFromInventory(25, 200).state, 'FAST_FILLING');
    assert.equal(deriveDistrictAvailabilityFromInventory(120, 200).state, 'AVAILABLE');
  });

  it('distinguishes physical screen number, audio format, and verified amenities cleanly', () => {
    const parsed = parseScreenAndAudioAttributes(
      'SCREEN 3 DOLBY ATMOS RGB LASER',
      'PVR Palazzo, Vadapalani, Chennai',
    );
    assert.equal(parsed.physicalScreenNumber, 'Screen 3');
    assert.equal(parsed.audioFormat, 'Dolby Atmos');
    assert.ok(parsed.amenities.includes('RGB Laser'));
    assert.ok(parsed.amenities.includes('Dolby Atmos'));
  });

  it('normalizes live District discovery response without fabricating missing fields', () => {
    const raw = {
      rails: [
        {
          title: 'All movies',
          items: [
            {
              type: 'movie',
              id: '176276',
              name: 'Ramayana',
              description: 'Epic tale',
              tags: ['Epic'],
              languages: ['Tamil', 'Hindi'],
              date: '1793836800',
              url: 'https://www.district.in/movies/ramayana-MV176276',
              image: 'https://cdn.district.in/poster.jpg',
            },
          ],
        },
      ],
    };
    const movies = normalizeDiscoveryMovies(raw, '2026-11-21T10:00:00.000Z', 'LIVE');
    assert.equal(movies.length, 1);
    assert.equal(movies[0].districtMovieId, '176276');
    assert.equal(movies[0].sourceProvider, 'district_mcp');
    assert.equal(movies[0].freshness, 'LIVE');
    assert.equal(movies[0].certification, null);
    assert.equal(
      buildMovieCrossReferenceKey('Ramayana', '2026-11-05'),
      'ramayana::2026',
    );
  });

  it('normalizes showtimes and only exposes distance_km when nearbyVerified is true', () => {
    const raw = {
      movie: { id: '176276', name: 'Ramayana', certification: 'U', duration: '3h 15m' },
      date: '2026-11-21',
      available_dates: ['2026-11-21', '2026-11-22'],
      languages: [{ id: 'L1', name: 'Tamil', selected: true }],
      cinemas: [
        {
          id: '1042615',
          name: 'EGA Cinemas (RGB LASER | Dolby Audio), Kilpauk, Chennai',
          address: 'No. 810, Poonamallee High Road, Kilpauk, Chennai, Tamil Nadu 600010, India',
          distance_km: 3.3,
          sessions: [
            {
              id: 'sess-1',
              start_time: '2026-11-21T22:35:00+05:30',
              language: 'Tamil',
              format: '3D',
              screen: 'AUDI 2 DOLBY AUDIO',
              min_price: 54.35,
              max_price: 175,
              available_seats: 12,
            },
          ],
        },
      ],
    };

    const unverifiedNearby = normalizeMovieShowtimesResponse({
      raw,
      districtMovieId: '176276',
      locationLabel: 'Chennai',
      nearbyVerified: false,
      retrievedAt: '2026-11-21T10:00:00.000Z',
      freshness: 'LIVE',
      status: 'CONNECTED_PERSONAL_USE',
    });
    assert.equal(unverifiedNearby.cinemas[0].distanceKm, null);
    assert.equal(unverifiedNearby.cinemas[0].distanceVerified, false);
    assert.equal(unverifiedNearby.cinemas[0].shows[0].physicalScreenNumber, 'Screen 2');
    assert.equal(unverifiedNearby.cinemas[0].shows[0].availabilityState, 'LIMITED');
    assert.equal(unverifiedNearby.cinemas[0].shows[0].startTime24, '22:35');

    const verifiedNearby = normalizeMovieShowtimesResponse({
      raw,
      districtMovieId: '176276',
      locationLabel: 'Kilpauk, Chennai',
      nearbyVerified: true,
      retrievedAt: '2026-11-21T10:00:00.000Z',
      freshness: 'LIVE',
      status: 'CONNECTED_PERSONAL_USE',
    });
    assert.equal(verifiedNearby.cinemas[0].distanceKm, 3.3);
    assert.equal(verifiedNearby.cinemas[0].distanceVerified, true);
  });

  it('normalizes location search and seat map responses accurately', () => {
    const locs = normalizeLocationSearchResponse({
      places: [
        { name: 'Chennai', address: 'Chennai, Tamil Nadu', type: 'city', lat: 13.08, lng: 80.27 },
        { name: 'Invalid Zero', address: 'Nowhere', type: 'city', lat: 0, lng: 0 },
      ],
    });
    assert.equal(locs.length, 1);
    assert.equal(locs[0].name, 'Chennai');

    const seatMap = normalizeSeatMapResponse({
      raw: {
        tempTransId: 'tx-1',
        show: { movie: 'Ramayana', cinema: 'EGA', screen: 'AUDI 1', language: 'Tamil', format: '3D' },
        free_seating: false,
        max_tickets: 10,
        areas: [
          { area_code: '10', area_num: '1', name: 'PLATINUM', price: 175, ticket_type: 't1', available_count: 0, total_count: 38 },
          { area_code: '11', area_num: '2', name: 'GOLD', price: 160, ticket_type: 't2', available_count: 7, total_count: 183 },
        ],
        seats: [
          { label: 'S1', row: 'S', number: '1', area_code: '11', area_num: '2', grid_row_id: '1', grid_seat_number: '1', status: 'available' },
        ],
      },
      districtCinemaId: '1042615',
      districtShowId: 'sess-1',
      retrievedAt: '2026-11-21T10:00:00.000Z',
      freshness: 'LIVE',
    });
    assert.equal(seatMap.availableSeatsCount, 7);
    assert.equal(seatMap.totalSeatsCount, 221);
    assert.equal(seatMap.availabilityState, 'LIMITED');
    assert.equal(seatMap.seats[0].label, 'S1');

    const formatted = formatIstShowtime('2026-11-21T17:05:00.000Z');
    assert.equal(formatted.date, '2026-11-21');
    assert.equal(formatted.time24, '22:35');
  });

  it('normalizes consumer.search responses with mixed movie, cinema, and restaurant results', () => {
    const res = normalizeSearchResponse(
      {
        keyword: 'PVR',
        tab_id: 'movies',
        results: [
          { type: 'cinema', id: '1022244', name: 'PVR Sathyam, Royapettah, Chennai', image: 'https://cdn.district.in/pvr.png' },
          { type: 'movie', id: '176276', name: 'Ramayana', languages: ['Tamil'], tags: ['Epic'] },
        ],
        other_tab_results: [
          { type: 'restaurant', id: '999', name: 'Ignored Diner' },
        ],
      },
      '2026-11-21T10:00:00.000Z',
      'LIVE',
    );
    assert.equal(res.cinemas.length, 1);
    assert.equal(res.cinemas[0].districtCinemaId, '1022244');
    assert.equal(res.movies.length, 1);
    assert.equal(res.movies[0].title, 'Ramayana');
  });
});
