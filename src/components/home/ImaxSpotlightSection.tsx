import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Clock, Film, MapPin } from 'lucide-react';
import type { CityName } from '../../domain/types';
import type { DistrictMovie } from '../../server/districtMcp/types';
import type { ClientImaxShowItem, ClientImaxSpotlightResult } from '../../services/providers';
import { formatINR } from '../../domain/bookingMath';
import { PosterImage } from '../common/CineScopeLogo';

export type HomeDiscoveryMode = 'all' | 'imax_movies' | 'imax_showtimes';

interface ImaxSpotlightSectionProps {
  city: CityName;
  spotlight: ClientImaxSpotlightResult | null;
  loading: boolean;
  discoveryMode: HomeDiscoveryMode;
  onDiscoveryModeChange: (mode: HomeDiscoveryMode) => void;
  onSelectMovie: (movie: DistrictMovie) => void;
  onSelectImaxShow: (
    show: ClientImaxShowItem & {
      movieId: string;
      movieTitle: string;
      moviePosterUrl: string | null;
    },
  ) => void;
}

export const ImaxSpotlightSection: React.FC<ImaxSpotlightSectionProps> = ({
  city,
  spotlight,
  loading,
  discoveryMode,
  onDiscoveryModeChange,
  onSelectMovie,
  onSelectImaxShow,
}) => {
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const scrollCarousel = (dir: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const imaxMovies = spotlight?.movies ?? [];
  const imaxCinemas = spotlight?.imaxCinemas ?? [];

  return (
    <section
      data-testid="imax-spotlight-section"
      aria-label="IMAX Spotlight"
      className="relative overflow-hidden rounded-[26px] bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 sm:p-7 space-y-6 shadow-[0_14px_40px_-28px_rgba(0,0,0,0.45)]"
    >
      {/* Champagne Gold + Cinema Blue Signature IMAX Rail */}
      <span
        aria-hidden="true"
        className="absolute top-0 left-0 right-0 h-1.5"
        style={{
          background: 'linear-gradient(90deg, #D9B779 0%, #FF6B61 52%, #8295D8 100%)',
        }}
      />

      {/* Header + 3-Button Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pt-1">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#D9B779] text-[#15171C] font-mono text-[11px] font-bold tracking-wider">
            IMAX SPOTLIGHT
          </span>
          <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[#1A1C22] dark:text-[#F3EEE5]">
            Verified IMAX in {city}
          </h2>
          <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC]">
            Confirmed IMAX screenings and officially released IMAX titles.
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] self-start lg:self-end"
          role="tablist"
          aria-label="Movie and IMAX filter"
        >
          {(
            [
              { id: 'all', label: 'All movies' },
              { id: 'imax_movies', label: 'IMAX releases' },
              { id: 'imax_showtimes', label: 'IMAX showtimes' },
            ] as const
          ).map((tab) => {
            const active = discoveryMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`discovery-mode-${tab.id}`}
                onClick={() => onDiscoveryModeChange(tab.id)}
                className={`min-h-[34px] px-3 sm:px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[#FF6B61] text-white shadow-sm'
                    : 'text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div
          data-testid="imax-spotlight-loading"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse"
        >
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946]"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Verified IMAX Releases Strip */}
          {discoveryMode !== 'imax_showtimes' && imaxMovies.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#4D515E] dark:text-[#B1B4BC]">
                  Verified IMAX titles ({imaxMovies.length})
                </span>
                {imaxMovies.length > 2 && (
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollCarousel(-1)}
                      aria-label="Scroll IMAX movies left"
                      className="cinema-btn w-8 h-8 rounded-xl bg-[#F6F4EF] dark:bg-[#2A2F38] border border-[#E2DFD7] dark:border-[#3A4150] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#D9B779] flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollCarousel(1)}
                      aria-label="Scroll IMAX movies right"
                      className="cinema-btn w-8 h-8 rounded-xl bg-[#F6F4EF] dark:bg-[#2A2F38] border border-[#E2DFD7] dark:border-[#3A4150] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#D9B779] flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              <div
                ref={carouselRef}
                data-testid="imax-movies-carousel"
                className="flex gap-4 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory"
              >
                {imaxMovies.map((entry) => {
                  const isLocalImax = entry.localScreeningCount > 0;
                  const primaryShow = entry.shows[0] ?? null;

                  return (
                    <article
                      key={entry.movie.districtMovieId}
                      data-testid={`imax-movie-card-${entry.movie.districtMovieId}`}
                      style={{ '--movie-card-accent': '#D9B779' } as React.CSSProperties}
                      className="cinema-card-hover snap-start shrink-0 w-[280px] sm:w-[320px] rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] overflow-hidden flex flex-col group"
                    >
                      <div className="relative h-36 bg-[#15171C] overflow-hidden">
                        {entry.backdropUrl ? (
                          <img
                            src={entry.backdropUrl}
                            alt={entry.movie.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <PosterImage
                            src={entry.movie.posterUrl || ''}
                            alt={entry.movie.title}
                            title={entry.movie.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#15171C]/84 via-transparent to-transparent" />
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#D9B779] text-[10px] font-mono font-bold text-[#15171C]">
                          {entry.formats.length > 0 ? entry.formats.join(' · ') : 'IMAX'}
                        </span>
                        {entry.rating !== null && (
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#15171C]/85 border border-white/15 font-mono text-[11px] font-bold text-[#D9B779] tabular-nums">
                            TMDB {entry.rating.toFixed(1)}
                          </span>
                        )}
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1">
                          <p
                            className={`text-[11px] font-semibold ${
                              isLocalImax
                                ? 'text-[#1E6E5B] dark:text-[#71B8A4]'
                                : 'text-[#3E4F94] dark:text-[#8295D8]'
                            }`}
                          >
                            {entry.classificationLabel}
                          </p>
                          <h3 className="text-base font-bold text-[#1A1C22] dark:text-[#F3EEE5] line-clamp-1">
                            {entry.movie.title}
                          </h3>
                          <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                            {entry.movie.languages.slice(0, 3).join(', ')}
                            {isLocalImax && entry.minPrice !== null
                              ? ` · From ${formatINR(entry.minPrice)}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            data-testid={
                              isLocalImax
                                ? `find-imax-showtimes-${entry.movie.districtMovieId}`
                                : undefined
                            }
                            data-cursor-label="Book"
                            data-cursor-color="#FF6B61"
                            onClick={() => onSelectMovie(entry.movie)}
                            className={`cinema-btn flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold ${
                              isLocalImax
                                ? 'cinema-cta-sweep bg-[#FF6B61] hover:bg-[#EC594F] text-white'
                                : 'bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#D9B779]'
                            }`}
                          >
                            {isLocalImax ? 'IMAX showtimes' : 'View formats'}
                          </button>

                          {isLocalImax && primaryShow && (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectImaxShow({
                                  ...primaryShow,
                                  movieId: entry.movie.districtMovieId,
                                  movieTitle: entry.movie.title,
                                  moviePosterUrl: entry.movie.posterUrl,
                                })
                              }
                              title={`Book ${primaryShow.startTime12} at ${primaryShow.cinemaName}`}
                              className="cinema-showtime-btn min-h-[38px] px-3 rounded-xl bg-[#D9B779] text-[#15171C] text-xs font-mono font-bold tabular-nums hover:brightness-105 shrink-0"
                            >
                              {primaryShow.startTime12}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* Local IMAX Cinemas */}
          <div className="space-y-3" data-testid="imax-cinemas-section">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                IMAX cinemas in {city}
              </h3>
              {imaxCinemas.length > 0 && (
                <span className="text-xs font-mono font-medium text-[#727786] dark:text-[#858B96] tabular-nums">
                  {imaxCinemas.length} {imaxCinemas.length === 1 ? 'cinema' : 'cinemas'} ·{' '}
                  {spotlight?.localImaxCount ?? 0} showtimes
                </span>
              )}
            </div>

            {imaxCinemas.length === 0 ? (
              <div
                data-testid="imax-empty-state"
                className="px-5 py-5 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] flex items-start gap-3"
              >
                <Film className="w-4 h-4 text-[#D9B779] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                    {spotlight?.emptyMessage ||
                      `No confirmed IMAX screenings are available in ${city} right now.`}
                  </p>
                  <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                    Only verified live IMAX screenings are listed. Switch cities above or browse
                    standard formats.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {imaxCinemas.map((cinema) => (
                  <div
                    key={cinema.cinemaId}
                    data-testid={`imax-cinema-card-${cinema.cinemaId}`}
                    className="cinema-venue-hover p-4 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] space-y-3"
                  >
                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-bold text-[#1A1C22] dark:text-[#F3EEE5] truncate">
                        {cinema.cinemaName}
                      </h4>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                        {cinema.locality && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#FF6B61]" aria-hidden="true" />
                            {cinema.locality}
                          </span>
                        )}
                        <span className="font-mono font-semibold text-[#8C6726] dark:text-[#D9B779]">
                          {cinema.formats.join(' · ')}
                        </span>
                        {cinema.minPrice !== null && (
                          <span className="font-mono tabular-nums">
                            From {formatINR(cinema.minPrice)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {cinema.shows.slice(0, 6).map((show) => (
                        <button
                          key={show.showtimeId}
                          type="button"
                          data-testid={`imax-show-btn-${show.showtimeId}`}
                          data-cursor-label="Book"
                          data-cursor-color="#FF6B61"
                          onClick={() => onSelectImaxShow(show)}
                          className="cinema-showtime-btn min-h-[44px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#3A4150] hover:border-[#FF6B61] text-left"
                        >
                          <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#1A1C22] dark:text-[#F3EEE5] tabular-nums">
                            <Clock className="w-3 h-3 text-[#65B995]" aria-hidden="true" />
                            <span>{show.startTime12}</span>
                            <span className="text-[10px] font-bold text-[#8C6726] dark:text-[#D9B779]">
                              {show.format}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#4D515E] dark:text-[#B1B4BC] truncate max-w-[165px]">
                            {show.movieTitle}
                            {show.minPrice !== null ? ` · ${formatINR(show.minPrice)}` : ''}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
