import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Clock,
  Crosshair,
  Film,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import type { CityName } from '../../domain/types';
import type {
  DistrictDiscoveryResult,
  DistrictLocationCandidate,
  DistrictMovie,
  DistrictSeatMapResult,
  DistrictShowtimesResult,
} from '../../server/districtMcp/types';
import {
  discoverDistrictMovies,
  fetchDistrictMovieDetails,
  fetchDistrictMovieShowtimes,
  fetchDistrictSeatAvailability,
  searchDistrictLocations,
} from '../../services/providers';
import {
  ShowtimeExplorerPanel,
  type UnifiedShowtimeItem,
} from '../showtimes/ShowtimeExplorerPanel';
import { AVAILABILITY_SYSTEM } from '../../domain/showtimeAvailability';
import { formatINR } from '../../domain/bookingMath';
import { PosterImage } from '../common/CineScopeLogo';
import { CinemaSectionIntro } from '../common/CinemaSectionIntro';
import { CinematicTransitionOverlay } from '../common/CinematicTransitionOverlay';

interface LocationAwareDistrictDiscoveryProps {
  selectedCity: CityName;
}

interface ActiveLocationState {
  mode: 'SELECTED_CITY' | 'MANUAL_LOCALITY' | 'PRECISE_DEVICE';
  locality: string | null;
  lat: number | null;
  lng: number | null;
  label: string;
}

/**
 * Location-aware live Now Playing discovery powered by CineScope's backend cinema feed.
 * Customer-facing UI uses pure CineScope editorial branding with zero provider terminology.
 */
export const LocationAwareDistrictDiscovery: React.FC<LocationAwareDistrictDiscoveryProps> = ({
  selectedCity,
}) => {
  const [locationState, setLocationState] = useState<ActiveLocationState>({
    mode: 'SELECTED_CITY',
    locality: null,
    lat: null,
    lng: null,
    label: selectedCity,
  });
  const [geoStatus, setGeoStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported'>('idle');
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  // Manual locality/landmark search
  const [localityInput, setLocalityInput] = useState('');
  const [localityMatches, setLocalityMatches] = useState<DistrictLocationCandidate[]>([]);
  const [searchingLocality, setSearchingLocality] = useState(false);

  // Live discovery results
  const [discovery, setDiscovery] = useState<DistrictDiscoveryResult | null>(null);
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  // Selected movie -> live details + showtimes
  const [selectedMovie, setSelectedMovie] = useState<DistrictMovie | null>(null);
  const [movieDetails, setMovieDetails] = useState<DistrictMovie | null>(null);
  const [showtimes, setShowtimes] = useState<DistrictShowtimesResult | null>(null);
  const [loadingShowtimes, setLoadingShowtimes] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);
  const [selectedLangId, setSelectedLangId] = useState<string | undefined>(undefined);
  const [selectedShowId, setSelectedShowId] = useState<string | null>(null);
  const [posterLightboxOpen, setPosterLightboxOpen] = useState(false);

  // Selected showtime -> live seat availability & area pricing
  const [seatMap, setSeatMap] = useState<DistrictSeatMapResult | null>(null);
  const [loadingSeats, setLoadingSeats] = useState(false);

  // Sync manual city changes automatically
  useEffect(() => {
    setLocationState({
      mode: 'SELECTED_CITY',
      locality: null,
      lat: null,
      lng: null,
      label: selectedCity,
    });
    setSelectedMovie(null);
    setMovieDetails(null);
    setShowtimes(null);
    setSeatMap(null);
    setSelectedShowId(null);
  }, [selectedCity]);

  const loadDiscovery = useCallback(async () => {
    setLoadingDiscovery(true);
    setDiscoveryError(null);
    try {
      const res = await discoverDistrictMovies({
        city: selectedCity,
        locality: locationState.locality,
        lat: locationState.lat,
        lng: locationState.lng,
        precise: locationState.mode === 'PRECISE_DEVICE',
      });
      setDiscovery(res);
      if (res.freshness === 'UNAVAILABLE' && res.error) {
        setDiscoveryError(
          `Live listings for ${locationState.label} are temporarily unavailable. Try refreshing or selecting another area.`,
        );
      }
    } catch {
      setDiscoveryError(
        `Live listings for ${locationState.label} are temporarily unavailable right now.`,
      );
    } finally {
      setLoadingDiscovery(false);
    }
  }, [selectedCity, locationState]);

  useEffect(() => {
    loadDiscovery();
  }, [loadDiscovery]);

  // Optional precise device location ONLY when user explicitly clicks "Use My Location"
  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('unsupported');
      setGeoNotice(
        'Device geolocation is not available in this browser. Choose your city or search a neighbourhood below.',
      );
      return;
    }
    setGeoStatus('requesting');
    setGeoNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setGeoStatus('granted');
        setGeoNotice('Using your current location to find nearby screenings and verified distances.');
        setLocationState({
          mode: 'PRECISE_DEVICE',
          locality: null,
          lat,
          lng,
          label: 'Your Location',
        });
      },
      (err) => {
        setGeoStatus('denied');
        setGeoNotice(
          err.code === err.PERMISSION_DENIED
            ? `Location permission was declined. Showing screenings for ${selectedCity} — you can narrow by neighbourhood below.`
            : `Unable to read device location. Showing screenings for ${selectedCity}.`,
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  const handleSearchLocality = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = localityInput.trim();
    if (q.length < 2) return;
    setSearchingLocality(true);
    try {
      const res = await searchDistrictLocations(`${q}, ${selectedCity}`);
      setLocalityMatches(res.places);
      if (res.places.length === 0) {
        setGeoNotice(`No matching neighbourhoods found in ${selectedCity} for "${q}".`);
      }
    } catch {
      setGeoNotice('Neighbourhood lookup is temporarily unavailable.');
    } finally {
      setSearchingLocality(false);
    }
  };

  const handleSelectLocalityCandidate = (place: DistrictLocationCandidate) => {
    setLocationState({
      mode: 'MANUAL_LOCALITY',
      locality: place.name,
      lat: place.lat,
      lng: place.lng,
      label: `${place.name}, ${selectedCity}`,
    });
    setLocalityMatches([]);
    setLocalityInput(place.name);
    setGeoNotice(`Showing cinemas and showtimes around ${place.name}, ${selectedCity}.`);
  };

  const handleClearLocality = () => {
    setLocalityInput('');
    setLocalityMatches([]);
    setGeoNotice(null);
    setLocationState({
      mode: 'SELECTED_CITY',
      locality: null,
      lat: null,
      lng: null,
      label: selectedCity,
    });
  };

  const loadMovieShowtimes = useCallback(
    async (movie: DistrictMovie, date?: string, languageId?: string) => {
      const isNewMovie = selectedMovie?.districtMovieId !== movie.districtMovieId;
      setSelectedMovie(movie);
      if (isNewMovie) {
        setMovieDetails(null);
        setShowtimes(null);
      }
      setLoadingShowtimes(true);
      setSeatMap(null);
      setSelectedShowId(null);
      try {
        const [showtimesRes, detailsRes] = await Promise.all([
          fetchDistrictMovieShowtimes({
            movieId: movie.districtMovieId,
            city: selectedCity,
            locality: locationState.locality,
            date,
            languageId,
            lat: locationState.lat,
            lng: locationState.lng,
            precise: locationState.mode === 'PRECISE_DEVICE',
          }),
          isNewMovie
            ? fetchDistrictMovieDetails({
                movieId: movie.districtMovieId,
                city: selectedCity,
                lat: locationState.lat,
                lng: locationState.lng,
              }).catch(() => null)
            : Promise.resolve(null),
        ]);
        setShowtimes(showtimesRes);
        setSelectedDate(showtimesRes.dateServed);
        if (detailsRes?.movie) {
          setMovieDetails(detailsRes.movie);
        }
      } finally {
        setLoadingShowtimes(false);
      }
    },
    [selectedCity, locationState, selectedMovie?.districtMovieId],
  );

  const unifiedShowtimes: UnifiedShowtimeItem[] = useMemo(() => {
    if (!showtimes) return [];
    const list: UnifiedShowtimeItem[] = [];
    for (const c of showtimes.cinemas) {
      for (const s of c.shows) {
        list.push({
          id: `${c.districtCinemaId}::${s.districtShowId}`,
          cinemaId: c.districtCinemaId,
          cinemaName: c.name,
          cinemaLocality: c.locality,
          distanceKm: s.distanceKm,
          distanceVerified: s.distanceVerified,
          amenities: c.amenities,
          physicalScreenLabel: s.physicalScreenNumber ?? s.auditoriumName,
          screenNumberKey: s.physicalScreenNumber ?? s.auditoriumName,
          auditoriumName: s.auditoriumName,
          projectionFormat: s.format,
          audioFormat: s.audioFormat,
          language: s.language,
          date: s.date,
          startTime24: s.startTime24,
          startTime12: s.startTime12,
          minPrice: s.minPrice,
          maxPrice: s.maxPrice,
          availabilityStatus: s.availabilityState,
          availableSeatsCount: s.availableSeats,
          availabilityNote: s.availabilityReason,
          dataState: s.freshness,
          sourceLabel: 'Verified Screening',
          retrievedAt: s.retrievedAt,
        });
      }
    }
    return list;
  }, [showtimes]);

  const handleInspectSeats = async (item: UnifiedShowtimeItem) => {
    const [cinemaId, sessionId] = item.id.split('::');
    if (!cinemaId || !sessionId) return;
    setSelectedShowId(item.id);
    setLoadingSeats(true);
    try {
      const seatsRes = await fetchDistrictSeatAvailability({ cinemaId, sessionId });
      setSeatMap(seatsRes);
    } finally {
      setLoadingSeats(false);
    }
  };

  const activeDetails = movieDetails ?? selectedMovie;
  const activeHeadline = discovery?.nearbyVerified
    ? `Now Playing Near You — ${discovery.locationLabel}`
    : `On the Big Screen in ${selectedCity}`;

  return (
    <section
      className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#C6A36A]/30 space-y-6 cinema-frame-enter"
      aria-label={`Now Playing in ${selectedCity}`}
      data-testid="district-mcp-live-section"
    >
      {/* Marquee Section Introduction + Location Controls */}
      <div className="space-y-4">
        <CinemaSectionIntro
          marqueeLabel={discovery?.nearbyVerified ? 'NOW PLAYING NEAR YOU' : 'NOW PLAYING'}
          headline={activeHeadline}
          subtitle="Your City. Your Movies. Your Showtimes."
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={geoStatus === 'requesting'}
                data-testid="use-my-location-btn"
                className="cinema-btn min-h-[40px] px-3.5 rounded-xl bg-zinc-100 dark:bg-[#211E1A] border border-zinc-200 dark:border-[#826747]/40 hover:border-[#C6A36A] text-xs font-medium text-zinc-800 dark:text-[#F1E9DC] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {geoStatus === 'requesting' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C6A36A]" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                )}
                Use My Location
              </button>

              <button
                type="button"
                onClick={loadDiscovery}
                disabled={loadingDiscovery}
                data-testid="refresh-district-discovery-btn"
                className="cinema-btn min-h-[40px] px-3.5 rounded-xl bg-[#922E3A] hover:bg-[#A83745] disabled:opacity-60 text-[#F1E9DC] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingDiscovery ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Refresh Showtimes
              </button>
            </div>
          }
        />

        {/* Quiet Editorial Metadata Strip (Unboxed — Zero Pill Clutter) */}
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400"
          data-testid="district-freshness-badge"
        >
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
            <span>{discovery?.queryDateIst ?? 'Today'}</span>
          </span>
          {discovery?.retrievedAt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                <span>
                  Updated{' '}
                  {new Date(discovery.retrievedAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </span>
            </>
          )}
          {discovery?.nearbyVerified && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                Verified nearby distances active
              </span>
            </>
          )}
        </div>
      </div>

      {/* Neighbourhood / Landmark Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <form onSubmit={handleSearchLocality} className="flex-1 flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={localityInput}
              onChange={(e) => setLocalityInput(e.target.value)}
              placeholder={`Narrow within ${selectedCity} by area, mall, or landmark…`}
              data-testid="district-locality-input"
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 text-xs text-zinc-900 dark:text-[#F1E9DC] placeholder:text-zinc-500 focus:outline-none focus:border-[#C6A36A]"
            />
          </div>
          <button
            type="submit"
            disabled={searchingLocality || localityInput.trim().length < 2}
            data-testid="district-locality-search-btn"
            className="cinema-btn min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-[#211E1A] border border-zinc-700 dark:border-[#826747]/40 text-white dark:text-[#E0C99D] text-xs font-medium disabled:opacity-50 whitespace-nowrap"
          >
            {searchingLocality ? 'Searching…' : 'Find Area'}
          </button>
          {(locationState.locality || locationState.mode === 'PRECISE_DEVICE') && (
            <button
              type="button"
              onClick={handleClearLocality}
              className="cinema-btn min-h-[42px] px-3.5 rounded-xl bg-zinc-100 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap"
            >
              Reset to {selectedCity}
            </button>
          )}
        </form>
      </div>

      {geoNotice && (
        <div
          className="text-xs px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 text-zinc-700 dark:text-[#E0C99D] flex items-center gap-2"
          data-testid="district-location-notice"
        >
          <MapPin className="w-3.5 h-3.5 text-[#C6A36A] shrink-0" aria-hidden="true" />
          <span>{geoNotice}</span>
        </div>
      )}

      {localityMatches.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="district-locality-results">
          {localityMatches.slice(0, 6).map((place, idx) => (
            <button
              key={`${place.name}-${idx}`}
              type="button"
              onClick={() => handleSelectLocalityCandidate(place)}
              className="cinema-btn min-h-[36px] px-3 rounded-xl bg-zinc-100 dark:bg-[#211E1A] hover:border-[#C6A36A] border border-zinc-200 dark:border-[#826747]/35 text-xs text-zinc-800 dark:text-[#F1E9DC] text-left"
            >
              <span className="font-semibold">{place.name}</span>
              <span className="text-zinc-500 dark:text-zinc-400 ml-1.5 text-[11px]">
                {place.address.slice(0, 40)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Main Body: Live Movie Poster Grid OR Cinematic Movie Details + Showtimes */}
      {selectedMovie ? (
        <div className="space-y-6 pt-3 border-t border-zinc-200 dark:border-[#826747]/25 cinema-frame-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedMovie(null);
                setMovieDetails(null);
                setShowtimes(null);
                setSeatMap(null);
                setSelectedShowId(null);
              }}
              className="cinema-btn min-h-[40px] px-3.5 rounded-xl bg-zinc-100 dark:bg-[#211E1A] border border-zinc-200 dark:border-[#826747]/35 text-xs font-medium text-zinc-800 dark:text-[#F1E9DC] inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              All Movies in {selectedCity}
            </button>

            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {selectedCity}
              {activeDetails?.durationText ? ` · ${activeDetails.durationText}` : ''}
              {activeDetails?.certification ? ` · ${activeDetails.certification}` : ''}
            </span>
          </div>

          {loadingShowtimes && !showtimes ? (
            <CinematicTransitionOverlay
              artworkUrl={selectedMovie.posterUrl}
              movieTitle={selectedMovie.title}
              caption="Preparing your movie experience…"
            />
          ) : (
            <>
              {/* Step Into the Story — Verified Movie Details + Promotional Artwork */}
              {activeDetails && (
                <div className="relative rounded-2xl overflow-hidden bg-[#0B0A09] border border-[#826747]/35 p-5 sm:p-6 text-[#F1E9DC] cinema-spotlight cinema-film-grain">
                  <div className="relative z-10 flex flex-col sm:flex-row gap-5 items-start">
                    <button
                      type="button"
                      onClick={() => activeDetails.posterUrl && setPosterLightboxOpen(true)}
                      aria-label={`Inspect poster artwork for ${activeDetails.title}`}
                      className="w-28 sm:w-36 aspect-[2/3] rounded-xl overflow-hidden border border-[#C6A36A]/35 shrink-0 bg-[#151413] group relative"
                    >
                      <PosterImage
                        src={activeDetails.posterUrl ?? ''}
                        alt={activeDetails.title}
                        title={activeDetails.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </button>

                    <div className="space-y-3 min-w-0 flex-1">
                      <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#C6A36A]">
                        Step Into the Story
                      </div>
                      <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F1E9DC] leading-tight">
                        {activeDetails.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#E0C99D]/85">
                        {activeDetails.genres.length > 0 && (
                          <span>{activeDetails.genres.join(' · ')}</span>
                        )}
                        {activeDetails.languages.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{activeDetails.languages.join(', ')}</span>
                          </>
                        )}
                        {activeDetails.releaseDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Released {activeDetails.releaseDate}</span>
                          </>
                        )}
                      </div>

                      {activeDetails.description && (
                        <p className="text-xs sm:text-sm text-[#F1E9DC]/80 leading-relaxed max-w-2xl line-clamp-4">
                          {activeDetails.description}
                        </p>
                      )}

                      {activeDetails.cast.length > 0 && (
                        <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#E0C99D]/75">
                          <span className="inline-flex items-center gap-1 text-[#C6A36A] font-medium">
                            <Users className="w-3.5 h-3.5" aria-hidden="true" />
                            Behind Every Great Film:
                          </span>
                          <span>
                            {activeDetails.cast
                              .slice(0, 6)
                              .map((c) => c.name)
                              .join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Choose Your Moment — Dates & Language Selector */}
              <div className="space-y-3">
                <CinemaSectionIntro
                  marqueeLabel="YOUR EVENING, YOUR SCREEN"
                  headline="Choose Your Moment."
                  subtitle={`Pick a show in ${discovery?.locationLabel ?? selectedCity} to inspect real-time seat availability and category pricing.`}
                />

                {showtimes && showtimes.availableDates.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {showtimes.availableDates.slice(0, 6).map((d) => {
                        const active = d === (selectedDate ?? showtimes.dateServed);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              setSelectedDate(d);
                              loadMovieShowtimes(selectedMovie, d, selectedLangId);
                            }}
                            className={`cinema-btn min-h-[38px] px-3.5 rounded-xl font-mono text-xs border transition-colors shrink-0 ${
                              active
                                ? 'bg-[#922E3A] border-[#C6A36A]/60 text-[#F1E9DC] font-semibold'
                                : 'bg-zinc-50 dark:bg-[#1B1917] border-zinc-200 dark:border-[#826747]/30 text-zinc-700 dark:text-zinc-300 hover:border-[#C6A36A]/60'
                            }`}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>

                    {showtimes.availableLanguages.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {showtimes.availableLanguages.map((lang) => {
                          const active = lang.selected || lang.id === selectedLangId;
                          return (
                            <button
                              key={lang.id}
                              type="button"
                              onClick={() => {
                                setSelectedLangId(lang.id);
                                loadMovieShowtimes(selectedMovie, selectedDate, lang.id);
                              }}
                              className={`cinema-btn min-h-[36px] px-3 rounded-lg text-xs font-medium border ${
                                active
                                  ? 'bg-[#C6A36A] border-[#C6A36A] text-[#0B0A09] font-semibold'
                                  : 'bg-zinc-100 dark:bg-[#1B1917] border-zinc-200 dark:border-[#826747]/30 text-zinc-700 dark:text-zinc-300 hover:border-[#C6A36A]/60'
                              }`}
                            >
                              {lang.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {loadingShowtimes ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#C6A36A]" />
                  Updating showtimes for {selectedMovie.title}…
                </div>
              ) : showtimes && showtimes.freshness === 'UNAVAILABLE' ? (
                <div className="p-5 rounded-xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 text-xs text-zinc-600 dark:text-zinc-400">
                  No screenings are currently scheduled for this date and location. Try another date or city.
                </div>
              ) : (
                <ShowtimeExplorerPanel
                  items={unifiedShowtimes}
                  selectedShowId={selectedShowId}
                  onSelectShow={(item) => handleInspectSeats(item)}
                  primaryActionLabel="Inspect Seat Availability & Pricing"
                  onConfirmSelectedShow={(item) => handleInspectSeats(item)}
                  dataFreshnessBanner={
                    showtimes
                      ? `Screenings for ${showtimes.dateServed} · ${showtimes.totalCinemas} cinemas · Updated ${new Date(showtimes.retrievedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                      : null
                  }
                />
              )}

              {/* Live Seat Availability & Verified Category Pricing Panel */}
              {(loadingSeats || seatMap) && (
                <div
                  className="p-5 rounded-2xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#C6A36A]/45 space-y-4 cinema-frame-enter"
                  data-testid="district-live-seatmap-panel"
                >
                  {loadingSeats ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#C6A36A]" />
                      Loading live seat availability and pricing…
                    </div>
                  ) : seatMap ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#9C7A42] dark:text-[#C6A36A]">
                            Live Seat Availability &amp; Pricing
                          </div>
                          <h4 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
                            {seatMap.cinemaName ?? 'Selected Cinema'} — {seatMap.screenName ?? 'Auditorium'}
                          </h4>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {seatMap.availableSeatsCount !== null
                              ? `${seatMap.availableSeatsCount} open${seatMap.totalSeatsCount ? ` of ${seatMap.totalSeatsCount}` : ''} seats`
                              : 'Seat count unavailable'}{' '}
                            · Checked{' '}
                            {new Date(seatMap.retrievedAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${AVAILABILITY_SYSTEM[seatMap.availabilityState].badgeClass}`}
                        >
                          {AVAILABILITY_SYSTEM[seatMap.availabilityState].label}
                        </span>
                      </div>

                      {seatMap.areas.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {seatMap.areas.map((area) => (
                            <div
                              key={`${area.areaCode}-${area.areaNum}`}
                              className="p-3.5 rounded-xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="text-xs font-semibold text-zinc-900 dark:text-[#F1E9DC]">
                                  {area.name}
                                </div>
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  {area.availableCount}/{area.totalCount} seats open
                                </div>
                              </div>
                              <div className="font-mono text-sm font-semibold text-[#9C7A42] dark:text-[#C6A36A] tabular-nums">
                                {formatINR(area.price)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {seatMap.seats.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                            Open Seats Available Now ({seatMap.seats.length} verified):
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {seatMap.seats.slice(0, 28).map((st, idx) => (
                              <span
                                key={`${st.label}-${idx}`}
                                className="px-2 py-1 rounded-md text-[10px] font-mono bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-500/35"
                              >
                                {st.label}
                              </span>
                            ))}
                            {seatMap.seats.length > 28 && (
                              <span className="px-2 py-1 text-[10px] font-mono text-zinc-500">
                                +{seatMap.seats.length - 28} more
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      <p className="text-xs text-zinc-600 dark:text-zinc-400 pt-2 border-t border-zinc-200 dark:border-[#826747]/20">
                        Live availability and category pricing are verified for this screening. Direct online ticket checkout is enabled once cinema partner ticketing is active for this venue.
                      </p>
                    </>
                  ) : null}
                </div>
              )}
            </>
          )}

          {/* Promotional Artwork Lightbox ("A Glimpse Behind the Frame") */}
          {posterLightboxOpen && activeDetails?.posterUrl && (
            <div
              className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label={`Artwork for ${activeDetails.title}`}
            >
              <div className="max-w-md w-full rounded-2xl overflow-hidden bg-[#151413] border border-[#C6A36A]/40 cinema-modal-enter">
                <div className="px-4 py-3 border-b border-[#826747]/30 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#C6A36A]">
                      A Glimpse Behind the Frame
                    </div>
                    <div className="font-display text-sm font-semibold text-[#F1E9DC]">
                      {activeDetails.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPosterLightboxOpen(false)}
                    aria-label="Close artwork preview"
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center text-[#F1E9DC]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 bg-[#0B0A09] flex justify-center">
                  <PosterImage
                    src={activeDetails.posterUrl}
                    alt={activeDetails.title}
                    title={activeDetails.title}
                    className="max-h-[70vh] w-auto rounded-xl object-contain"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      ) : loadingDiscovery ? (
        <CinematicTransitionOverlay
          caption={`Finding what's playing in ${selectedCity}…`}
        />
      ) : discovery && discovery.movies.length > 0 ? (
        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4"
          data-testid="district-live-movies-grid"
        >
          {discovery.movies.slice(0, 10).map((mv) => (
            <button
              key={mv.districtMovieId}
              type="button"
              onClick={() => loadMovieShowtimes(mv)}
              data-testid={`district-movie-card-${mv.districtMovieId}`}
              className="cinema-poster-card group text-left rounded-2xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 hover:border-[#C6A36A]/75 overflow-hidden flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A36A]"
            >
              <div className="aspect-[2/3] w-full bg-[#0B0A09] overflow-hidden relative">
                <PosterImage
                  src={mv.posterUrl ?? ''}
                  alt={mv.title}
                  title={mv.title}
                  className="w-full h-full object-cover group-hover:scale-[1.045] transition-transform duration-300 ease-out"
                />
                {/* Restrained warm lighting sheen on hover */}
                <div
                  className="cinema-poster-sheen absolute inset-0 pointer-events-none"
                  aria-hidden="true"
                />
                {/* Desktop hover quick action reveal (never required on mobile) */}
                <div className="hidden sm:flex absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-[#0B0A09]/90 via-[#0B0A09]/45 to-transparent opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#F1E9DC] inline-flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                    Pick a Show
                  </span>
                </div>
              </div>
              <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="font-display text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC] group-hover:text-[#922E3A] dark:group-hover:text-[#C6A36A] transition-colors line-clamp-1">
                    {mv.title}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                    {mv.languages.slice(0, 3).join(' · ') || 'Multiple Languages'}
                  </div>
                </div>
                <div className="pt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#922E3A] dark:text-[#C6A36A]">
                  <Ticket className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Explore Showtimes</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div
          className="p-6 rounded-2xl bg-zinc-50 dark:bg-[#1B1917] border border-zinc-200 dark:border-[#826747]/30 text-xs text-zinc-600 dark:text-zinc-400 flex items-start gap-3"
          data-testid="district-unavailable-state"
        >
          <AlertCircle className="w-4 h-4 text-[#C6A36A] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-display text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC]">
              Showtimes are currently unavailable for {locationState.label}
            </div>
            <p className="leading-relaxed">
              {discoveryError ??
                'No active screenings were returned for this area right now. Try selecting another city or searching a nearby neighbourhood.'}
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
