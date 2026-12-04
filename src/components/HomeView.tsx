import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowUpRight,
  MapPin,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import type { CityName } from '../domain/types';
import type {
  DistrictDiscoveryResult,
  DistrictMovie,
  DistrictSeatMapResult,
} from '../server/districtMcp/types';
import {
  discoverDistrictMovies,
  fetchDistrictSeatAvailability,
  fetchImaxSpotlight,
  type ClientImaxShowItem,
  type ClientImaxSpotlightResult,
} from '../services/providers';
import {
  evaluateSeatInspectionResult,
  mapSeatInspectionError,
  validateScreeningSelection,
} from '../engine/seatInspection';
import { CinemaStageCarousel } from './home/CinemaStageCarousel';
import { NextShowingRow } from './home/NextShowingRow';
import { CinemaCollectionRail } from './home/CinemaCollectionRail';
import { MoodMatchSection } from './discovery/MoodMatchSection';
import { FormatIntelligenceSection } from './discovery/FormatIntelligenceSection';
import { MovieDnaCard } from './discovery/MovieDnaCard';
import {
  ImaxSpotlightSection,
  type HomeDiscoveryMode,
} from './home/ImaxSpotlightSection';
import {
  SeatQuantityModal,
  type SeatQuantityShowSummary,
} from './booking/SeatQuantityModal';
import type { SeatBookingShowtimeContext } from './booking/SeatBookingPage';
import { ScrollProgressBar } from './interaction/ScrollReveal';
import { GenieScrollSection } from './motion/CinemaMotion';
import { CinemaEmptyState, CinemaLoader } from './interaction/CinemaFeedback';

interface HomeViewProps {
  city: CityName;
  locality: string | null;
  coords: { lat: number; lng: number } | null;
  preciseLocation: boolean;
  onOpenCityPicker: () => void;
  onUseDeviceLocation: () => void;
  onClearLocality: () => void;
  locationNotice?: string | null;
  favouriteMovieIds: string[];
  confirmedVisitCount?: number;
  onToggleFavouriteMovie: (movie: DistrictMovie) => void;
  onSelectMovie: (movie: DistrictMovie) => void;
  onSelectShowtime?: (
    ctx: SeatBookingShowtimeContext,
    initialViewMode?: '2d' | '3d',
    verifiedSeatMap?: DistrictSeatMapResult | null,
  ) => void;
  onOpenExploreSearch: (initialQuery?: string) => void;
  onNavigateTab?: (tab: 'discover' | 'cinemas' | 'squad' | 'my_cinema') => void;
  onMoviesLoaded?: (movies: DistrictMovie[]) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  city,
  locality,
  coords,
  preciseLocation,
  onOpenCityPicker,
  onUseDeviceLocation,
  onClearLocality,
  locationNotice,
  favouriteMovieIds,
  confirmedVisitCount = 0,
  onToggleFavouriteMovie,
  onSelectMovie,
  onSelectShowtime,
  onOpenExploreSearch,
  onNavigateTab,
  onMoviesLoaded,
}) => {
  const [discovery, setDiscovery] = useState<DistrictDiscoveryResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [unavailable, setUnavailable] = useState<boolean>(false);
  const [searchText, setSearchText] = useState<string>('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All');
  const [discoveryMode, setDiscoveryMode] = useState<HomeDiscoveryMode>('all');

  const [imaxSpotlight, setImaxSpotlight] = useState<ClientImaxSpotlightResult | null>(null);
  const [imaxLoading, setImaxLoading] = useState<boolean>(true);

  const [pendingImaxShow, setPendingImaxShow] = useState<SeatQuantityShowSummary | null>(null);
  const [seatModalLoading, setSeatModalLoading] = useState<boolean>(false);
  const [seatModalError, setSeatModalError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const liveServiceNotConfigured =
    Capacitor.isNativePlatform() && !import.meta.env.VITE_API_BASE_URL?.trim();

  const loadMovies = async () => {
    setLoading(true);
    setUnavailable(false);
    try {
      const res = await discoverDistrictMovies({
        city,
        locality,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        precise: preciseLocation,
      });
      setDiscovery(res);
      setSelectedLanguage('All');
      if (res.freshness === 'UNAVAILABLE' && res.movies.length === 0) {
        setUnavailable(true);
      }
      if (onMoviesLoaded && res.movies.length > 0) {
        onMoviesLoaded(res.movies);
      }
    } catch {
      setDiscovery(null);
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMovies();
  }, [city, locality, coords?.lat, coords?.lng, preciseLocation]);

  useEffect(() => {
    let active = true;
    setImaxLoading(true);
    fetchImaxSpotlight(city)
      .then((res) => {
        if (!active) return;
        setImaxSpotlight(res);
      })
      .catch(() => {
        if (!active) return;
        setImaxSpotlight(null);
      })
      .finally(() => {
        if (active) setImaxLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city]);

  const movies = discovery?.movies ?? [];

  const imaxMovieIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of imaxSpotlight?.movies ?? []) {
      ids.add(entry.movie.districtMovieId);
    }
    return ids;
  }, [imaxSpotlight]);

  const localImaxMovieIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of imaxSpotlight?.movies ?? []) {
      if (entry.localScreeningCount > 0) {
        ids.add(entry.movie.districtMovieId);
      }
    }
    return ids;
  }, [imaxSpotlight]);

  const availableLanguages = useMemo(() => {
    const langs = new Set<string>();
    for (const m of movies) {
      for (const l of m.languages) {
        if (l.trim()) langs.add(l.trim());
      }
    }
    return ['All', ...Array.from(langs).sort()];
  }, [movies]);

  const filteredMovies = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return movies.filter((m) => {
      if (discoveryMode === 'imax_movies' && !imaxMovieIdSet.has(m.districtMovieId)) {
        return false;
      }
      if (discoveryMode === 'imax_showtimes' && !localImaxMovieIdSet.has(m.districtMovieId)) {
        return false;
      }
      if (selectedLanguage !== 'All' && !m.languages.includes(selectedLanguage)) {
        return false;
      }
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.genres.some((g) => g.toLowerCase().includes(q)) ||
        m.languages.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [movies, searchText, selectedLanguage, discoveryMode, imaxMovieIdSet, localImaxMovieIdSet]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchText.trim().length >= 2 && filteredMovies.length === 0) {
      onOpenExploreSearch(searchText.trim());
    }
  };

  const handleOpenImaxShowModal = (
    show: ClientImaxShowItem & {
      movieId: string;
      movieTitle: string;
      moviePosterUrl: string | null;
    },
  ) => {
    setSeatModalError(null);
    setSeatModalLoading(false);
    setPendingImaxShow({
      showtimeId: show.showtimeId,
      cinemaId: show.cinemaId,
      cinemaName: show.cinemaName,
      cinemaLocality: show.cinemaLocality,
      movieId: show.movieId,
      movieTitle: show.movieTitle,
      moviePosterUrl: show.moviePosterUrl,
      date: show.date,
      startTime12: show.startTime12,
      startTime24: show.startTime24,
      language: show.language,
      format: show.format,
      screenName: show.screenName,
      minPrice: show.minPrice,
      availableSeats: show.availableSeats,
    });
  };

  const handleConfirmImaxSeatQuantity = async (quantity: number) => {
    if (!pendingImaxShow || inFlightRef.current || !onSelectShowtime) return;

    const validated = validateScreeningSelection({
      movieId: pendingImaxShow.movieId,
      cinemaId: pendingImaxShow.cinemaId,
      showtimeId: pendingImaxShow.showtimeId,
      screenName: pendingImaxShow.screenName,
    });
    if (!validated.valid) {
      setSeatModalError(validated.message);
      return;
    }

    inFlightRef.current = true;
    setSeatModalLoading(true);
    setSeatModalError(null);

    try {
      const seatRes = await fetchDistrictSeatAvailability({
        cinemaId: validated.cinemaId,
        sessionId: validated.showtimeId,
      });
      const evaluated = evaluateSeatInspectionResult(seatRes, {
        cinemaId: validated.cinemaId,
        showtimeId: validated.showtimeId,
      });

      if (evaluated.status === 'success' && evaluated.seatMap) {
        const show = pendingImaxShow;
        setPendingImaxShow(null);
        onSelectShowtime(
          {
            showtimeId: show.showtimeId,
            cinemaId: show.cinemaId,
            sessionId: show.showtimeId,
            movieId: show.movieId,
            movieTitle: show.movieTitle,
            moviePosterUrl: show.moviePosterUrl,
            cinemaName: show.cinemaName,
            cinemaLocality: show.cinemaLocality,
            screenName: show.screenName,
            auditoriumId: validated.auditoriumId,
            date: show.date,
            startTime12: show.startTime12,
            startTime24: show.startTime24,
            language: show.language,
            format: show.format,
            requestedSeatCount: quantity,
          },
          '2d',
          evaluated.seatMap,
        );
        return;
      }

      setSeatModalError(evaluated.message);
    } catch (err) {
      setSeatModalError(mapSeatInspectionError(err).message);
    } finally {
      setSeatModalLoading(false);
      inFlightRef.current = false;
    }
  };

  const cityFormats = useMemo(() => {
    const out: string[] = ['2D'];
    if ((imaxSpotlight?.localImaxCount ?? 0) > 0) out.push('IMAX');
    return out;
  }, [imaxSpotlight?.localImaxCount]);

  return (
    <div className="space-y-12 sm:space-y-14 pb-16" data-testid="home-view">
      <ScrollProgressBar testId="home-scroll-progress" />

      {/* 1. Editorial City Context + Dynamic Cinema Midnight Hero */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-display text-2xl sm:text-[32px] font-bold tracking-[-0.03em] text-[#1A1C22] dark:text-[#F3EEE5]">
              Now Showing in{' '}
              <button
                type="button"
                onClick={onOpenCityPicker}
                className="text-[#FF6B61] hover:text-[#D9B779] hover:underline underline-offset-4 decoration-2 transition-colors"
              >
                {locality ? `${locality}, ${city}` : city}
              </button>
            </h1>
            <span className="text-xs font-mono font-medium text-[#727786] dark:text-[#858B96] tabular-nums">
              {loading
                ? 'Loading listings…'
                : `${movies.length} ${movies.length === 1 ? 'film' : 'films'} playing`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {locality && (
              <button
                type="button"
                onClick={onClearLocality}
                className="cinema-btn min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-xs font-medium text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-[#FF6B61]" aria-hidden="true" />
                <span>{locality}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onUseDeviceLocation}
              className="group cinema-btn min-h-[36px] px-3.5 rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#71B8A4]/65 inline-flex items-center gap-1.5"
            >
              <Navigation className="w-3.5 h-3.5 text-[#71B8A4] cinema-icon-react" aria-hidden="true" />
              <span>Near me</span>
            </button>
          </div>
        </div>

        {locationNotice && (
          <p className="text-xs font-medium text-[#1E6E5B] dark:text-[#71B8A4]">
            {locationNotice}
          </p>
        )}

        {/* Dynamic Magazine Editorial Hero */}
        {!loading && movies.length > 0 && (
          <CinemaStageCarousel
            city={city}
            movies={movies}
            localImaxMovieIds={localImaxMovieIdSet}
            favouriteMovieIds={favouriteMovieIds}
            onSelectMovie={onSelectMovie}
            onToggleFavouriteMovie={onToggleFavouriteMovie}
          />
        )}

        {/* Reactive Expanding Search + Language Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 pt-1">
          <form
            onSubmit={handleSearchSubmit}
            data-trail-zone="disabled"
            className="group relative flex-1 max-w-md lg:focus-within:max-w-lg transition-[max-width] duration-300 ease-out"
          >
            <Search
              className="w-4 h-4 text-[#727786] dark:text-[#858B96] group-focus-within:text-[#FF6B61] group-focus-within:scale-110 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-all duration-200"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search titles, genres, or languages"
              aria-label={`Search movies in ${city}`}
              className={`w-full min-h-[42px] pl-10 ${searchText ? 'pr-24' : 'pr-4'} rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5] placeholder:text-[#727786] dark:placeholder:text-[#858B96] focus:outline-none focus:border-[#FF6B61] focus:ring-2 focus:ring-[#FF6B61]/25 focus:shadow-[0_10px_28px_-16px_rgba(255,107,97,0.45)] transition-all duration-200`}
            />
            {searchText && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-[#F6F4EF] dark:bg-[#1C1F25] text-[#D9B779] tabular-nums">
                  {filteredMovies.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  aria-label="Clear search"
                  className="cinema-btn p-1 rounded-lg text-[#727786] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </form>

          {availableLanguages.length > 2 && (
            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
              role="group"
              aria-label="Filter movies by language"
            >
              {availableLanguages.map((lang) => {
                const active = selectedLanguage === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setSelectedLanguage(lang)}
                    className={`cinema-btn min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#FF6B61] border-[#FF6B61] text-white shadow-sm'
                        : 'bg-white dark:bg-[#242831] border-[#E2DFD7] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] hover:border-[#D9B779]/60'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2. Interactive Poster-First Variable Discovery Grid */}
      {loading ? (
        <CinemaLoader
          testId="home-movies-loading"
          variant="posters"
          label={`Cueing films playing in ${city}…`}
          count={10}
        />
      ) : unavailable ? (
        <CinemaEmptyState
          testId="home-movies-unavailable"
          icon="reel"
          title={liveServiceNotConfigured ? 'Live movie listings need a connection.' : 'Cinema listings are temporarily unavailable.'}
          description={
            liveServiceNotConfigured
              ? 'Verified movies and showtimes will appear here once this app is connected to CineScope’s secure live service.'
              : 'Our live cinema feed is unavailable right now. Try again to reconnect to verified showtimes.'
          }
          primaryActionLabel="Try again"
          onPrimaryAction={loadMovies}
        />
      ) : movies.length === 0 ? (
        <CinemaEmptyState
          testId="home-movies-empty"
          icon="clapper"
          title={`No movies are currently available in ${city}.`}
          description="Try switching to another nearby metro to browse live theatrical showtimes."
          primaryActionLabel="Switch city"
          onPrimaryAction={onOpenCityPicker}
        />
      ) : filteredMovies.length === 0 ? (
        <CinemaEmptyState
          icon="ticket"
          title={
            discoveryMode === 'imax_showtimes'
              ? `No confirmed IMAX screenings in ${city} right now.`
              : discoveryMode === 'imax_movies'
                ? `No verified IMAX releases match the active filter in ${city}.`
                : `No matching movies in ${city} for “${searchText || selectedLanguage}”.`
          }
          description="Clear your active search or language filter to see all live theatrical listings."
          primaryActionLabel="Show all movies"
          onPrimaryAction={() => {
            setSearchText('');
            setSelectedLanguage('All');
            setDiscoveryMode('all');
          }}
          secondaryActionLabel={searchText.trim().length >= 2 ? 'Search all listings' : undefined}
          onSecondaryAction={
            searchText.trim().length >= 2
              ? () => onOpenExploreSearch(searchText.trim())
              : undefined
          }
        />
      ) : (
        <NextShowingRow
          title={
            discoveryMode === 'imax_movies'
              ? 'Verified IMAX Releases'
              : discoveryMode === 'imax_showtimes'
                ? `Showing in IMAX · ${city}`
                : 'Now Showing'
          }
          subtitle={
            discoveryMode === 'all'
              ? `Live theatrical listings across ${city} cinemas.`
              : `Filtered live listings playing in ${city}.`
          }
          movies={filteredMovies}
          localImaxMovieIds={localImaxMovieIdSet}
          favouriteMovieIds={favouriteMovieIds}
          onSelectMovie={onSelectMovie}
          onToggleFavouriteMovie={onToggleFavouriteMovie}
          rightSlot={
            <div className="flex items-center gap-3">
              {discoveryMode !== 'all' && (
                <button
                  type="button"
                  onClick={() => setDiscoveryMode('all')}
                  className="text-xs font-semibold text-[#FF655B] hover:underline"
                >
                  Clear filter
                </button>
              )}
              <span className="text-xs font-mono font-medium text-[#5E6272] dark:text-[#A3A8BA] tabular-nums">
                {filteredMovies.length} {filteredMovies.length === 1 ? 'title' : 'titles'}
              </span>
            </div>
          }
        />
      )}

      {/* 2.5 Interactive Horizontal Cinema Collection Rail (Bollywood / Kollywood / Hollywood) */}
      {!loading && movies.length >= 3 && (
        <GenieScrollSection
          testId="reveal-collections"
          variant="rail"
          className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38]"
        >
          <CinemaCollectionRail city={city} movies={movies} onSelectMovie={onSelectMovie} />
        </GenieScrollSection>
      )}

      {/* 3. MoodMatch — Colourful Interactive Mood Discovery (Genie Scroll) */}
      {!loading && movies.length > 0 && (
        <GenieScrollSection
          testId="reveal-moodmatch"
          variant="unfold"
          className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38]"
        >
          <MoodMatchSection city={city} movies={movies} onSelectMovie={onSelectMovie} compact />
        </GenieScrollSection>
      )}

      {/* 4. IMAX Spotlight — Champagne & Slate Format Showcase (Genie Scroll) */}
      <GenieScrollSection
        testId="reveal-imax"
        variant="stage"
        className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38]"
      >
        <ImaxSpotlightSection
          city={city}
          spotlight={imaxSpotlight}
          loading={imaxLoading}
          discoveryMode={discoveryMode}
          onDiscoveryModeChange={setDiscoveryMode}
          onSelectMovie={onSelectMovie}
          onSelectImaxShow={handleOpenImaxShowModal}
        />
      </GenieScrollSection>

      {/* 5. Movie DNA — Interactive Movie Personality Experience (Genie Scroll) */}
      {!loading && movies[0] && (
        <GenieScrollSection
          testId="reveal-dna"
          variant="unfold"
          className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38]"
        >
          <MovieDnaCard
            movie={movies[0]}
            compareCandidates={movies.slice(1, 6)}
            onSelectSimilarMovie={onSelectMovie}
            allowComparison
          />
        </GenieScrollSection>
      )}

      {/* 6. Format Guide (Genie Scroll) */}
      <GenieScrollSection
        testId="reveal-formats"
        variant="rail"
        className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38]"
      >
        <FormatIntelligenceSection availableFormatsInCity={cityFormats} />
      </GenieScrollSection>

      {/* 7. Colour-Coded Editorial Feature Hub */}
      {onNavigateTab && (
        <GenieScrollSection testId="reveal-feature-hub" variant="unfold">
        <section
          aria-label="Explore CineScope sections"
          data-testid="home-feature-hub"
          className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {[
            {
              tab: 'cinemas' as const,
              testId: 'home-cta-cinemas',
              accent: '#71B8A4',
              title: 'Cinemas & 3D Views',
              desc: `Browse ${city} PVR and independent venues, screens, and auditorium sightlines.`,
              cta: 'Explore cinemas',
            },
            {
              tab: 'squad' as const,
              testId: 'home-cta-squad',
              accent: '#8295D8',
              title: 'Squad Planning',
              desc: 'Start a group voting room with a 6-character code and find adjacent seats.',
              cta: 'Open Squad',
            },
            {
              tab: 'discover' as const,
              testId: 'home-cta-discover',
              accent: '#FF6B61',
              title: 'Discover & Movie DNA',
              desc: `Filter by mood, compare film DNA side by side, and search all ${city} titles.`,
              cta: 'Open Discover',
            },
            {
              tab: 'my_cinema' as const,
              testId: 'home-cta-my-cinema',
              accent: '#D9B779',
              title: 'My Cinema',
              desc:
                confirmedVisitCount > 0
                  ? `${confirmedVisitCount} confirmed ${confirmedVisitCount === 1 ? 'visit' : 'visits'} logged in your ticket wallet and passport.`
                  : 'Your confirmed tickets, watchlist, and personal cinema log.',
              cta: 'Open My Cinema',
            },
          ].map((item) => (
              <button
              key={item.tab}
              type="button"
              onClick={() => onNavigateTab(item.tab)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
                e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
              }}
              data-testid={item.testId}
              data-cursor-label="Explore"
              data-cursor-color={item.accent}
              style={{ '--movie-card-accent': item.accent } as React.CSSProperties}
              className="cinema-card-hover cinema-surface-glow group relative overflow-hidden rounded-2xl p-5 bg-white dark:bg-[#181B22] border border-[#E2DFD7] dark:border-white/[0.09] text-left flex flex-col justify-between gap-4"
            >
              <div className="relative z-10 space-y-2">
                <h3 className="font-display text-base font-bold text-[#1A1C22] dark:text-[#F3EEE5] dark:group-hover:text-white transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs text-[#4D515E] dark:text-[#9DA3B2] leading-relaxed">
                  {item.desc}
                </p>
              </div>
              <span
                className="relative z-10 text-xs font-semibold inline-flex items-center gap-1"
                style={{ color: item.accent }}
              >
                <span>{item.cta}</span>
                <ArrowUpRight
                  className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          ))}
        </section>
        </GenieScrollSection>
      )}

      {/* Seat Quantity Modal for Direct IMAX Showtime Selection */}
      <SeatQuantityModal
        open={Boolean(pendingImaxShow)}
        show={pendingImaxShow}
        loading={seatModalLoading}
        errorMessage={seatModalError}
        onClose={() => {
          if (!seatModalLoading) {
            setPendingImaxShow(null);
            setSeatModalError(null);
          }
        }}
        onConfirmChooseSeats={(qty) => void handleConfirmImaxSeatQuantity(qty)}
        onRetry={(qty) => void handleConfirmImaxSeatQuantity(qty)}
      />
    </div>
  );
};
