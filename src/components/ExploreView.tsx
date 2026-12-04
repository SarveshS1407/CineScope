import React, { useEffect, useMemo, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import type { CityName } from '../domain/types';
import type { DistrictMovie } from '../server/districtMcp/types';
import { discoverDistrictMovies, searchDistrictMovies } from '../services/providers';
import { PosterImage } from './common/CineScopeLogo';
import { CinemaEmptyState, CinemaLoader } from './interaction/CinemaFeedback';
import { emitCinemaParticleBurst } from './interaction/CinemaCursor';
import { getMovieAccentPalette } from '../utils/moviePalette';

interface ExploreViewProps {
  initialQuery: string;
  preferredCity: CityName;
  coords?: { lat: number; lng: number } | null;
  preciseLocation?: boolean;
  onSelectMovie: (movie: DistrictMovie) => void;
  onOpenCityPicker: () => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  initialQuery,
  preferredCity,
  coords,
  preciseLocation,
  onSelectMovie,
  onOpenCityPicker,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<DistrictMovie[]>([]);
  const [cityMovies, setCityMovies] = useState<DistrictMovie[]>([]);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setUnavailable(false);
    discoverDistrictMovies({
      city: preferredCity,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      precise: preciseLocation,
    })
      .then((res) => {
        if (!active) return;
        setCityMovies(res.movies);
        if (!initialQuery.trim()) {
          setResults(res.movies);
        }
        if (res.freshness === 'UNAVAILABLE' && res.movies.length === 0) {
          setUnavailable(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setCityMovies([]);
        setUnavailable(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [preferredCity, coords?.lat, coords?.lng, preciseLocation]);

  const runSearch = async (text: string) => {
    const clean = text.trim();
    if (clean.length < 2) {
      setHasSearched(false);
      setResults(cityMovies);
      return;
    }
    setLoading(true);
    setUnavailable(false);
    setHasSearched(true);
    try {
      const res = await searchDistrictMovies({
        keyword: clean,
        city: preferredCity,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        precise: preciseLocation,
      });
      setResults(res.movies);
      if (res.freshness === 'UNAVAILABLE' && res.movies.length === 0) {
        setUnavailable(true);
      }
    } catch {
      setResults([]);
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery.trim().length >= 2) {
      setQuery(initialQuery);
      void runSearch(initialQuery);
    }
  }, [initialQuery, preferredCity]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const displayedMovies = hasSearched ? results : cityMovies;

  const quickSuggestions = useMemo(() => {
    const terms: string[] = [];
    for (const m of cityMovies.slice(0, 4)) {
      if (m.title && !terms.includes(m.title)) terms.push(m.title);
    }
    for (const m of cityMovies) {
      for (const g of m.genres ?? []) {
        if (terms.length < 7 && g && !terms.includes(g)) terms.push(g);
      }
    }
    return terms.slice(0, 6);
  }, [cityMovies]);

  return (
    <div className="space-y-5" data-testid="search-view">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#585956] dark:text-[#B1B4BC]">
          Find films currently playing in {preferredCity}.
        </p>

        <button
          type="button"
          onClick={onOpenCityPicker}
          className="text-xs font-medium text-[#E55A50] dark:text-[#D9B779] hover:underline"
        >
          Change city ({preferredCity})
        </button>
      </div>

      <div className="space-y-2.5">
        <form onSubmit={handleSubmit} className="flex gap-2.5">
          <div className="relative flex-1 group rounded-xl transition-shadow duration-200 focus-within:shadow-[0_12px_28px_-14px_rgba(255,107,97,0.45)]">
            <Search
              className="w-4 h-4 text-[#7D7F7A] dark:text-[#858B96] group-focus-within:text-[#FF6B61] group-focus-within:scale-110 transition-all duration-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                const v = e.target.value;
                setQuery(v);
                if (!v.trim()) {
                  setHasSearched(false);
                  setResults(cityMovies);
                }
              }}
              placeholder={`Search titles, languages, or genres in ${preferredCity}…`}
              aria-label="Search movies"
              className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-white dark:bg-[#1C1F25] border border-[#E3E3DF] dark:border-[#333946] text-sm text-[#161719] dark:text-[#F3EEE5] placeholder:text-[#7D7F7A] dark:placeholder:text-[#858B96] focus:outline-none focus:border-[#FF6B61] focus:ring-2 focus:ring-[#FF6B61]/20 transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setHasSearched(false);
                  setResults(cityMovies);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#7D7F7A] dark:text-[#858B96] hover:text-[#161719] dark:hover:text-[#F3EEE5] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="cinema-btn cinema-cta-sweep min-h-[44px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-sm font-semibold transition-colors shrink-0"
          >
            Search
          </button>
        </form>

        {quickSuggestions.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5"
            aria-label="Quick search suggestions"
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7D7F7A] dark:text-[#858B96] mr-1">
              <Sparkles className="w-3 h-3 text-[#D9B779]" aria-hidden="true" />
              Try:
            </span>
            {quickSuggestions.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setQuery(term);
                  void runSearch(term);
                }}
                className="cinema-btn px-2.5 py-1 rounded-lg bg-[#F6F4EF] dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-[11px] font-medium text-[#4D515E] dark:text-[#D5D1C8] hover:border-[#FF6B61]/60 hover:text-[#FF6B61] transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <CinemaLoader variant="strip" label={`Scanning live showtimes in ${preferredCity}…`} />
      ) : unavailable ? (
        <CinemaEmptyState
          icon="clapper"
          title="Cinema listings are temporarily unavailable"
          description="Live listings could not be reached right now. Try switching cities or retrying in a moment."
          primaryActionLabel={`Change city (${preferredCity})`}
          onPrimaryAction={onOpenCityPicker}
        />
      ) : displayedMovies.length === 0 ? (
        <CinemaEmptyState
          icon="reel"
          title={
            hasSearched
              ? `No movies found for “${query}” in ${preferredCity}`
              : `No movies are currently available in ${preferredCity}`
          }
          description="Try another title, genre, or explore all films currently showing in your city."
          primaryActionLabel={hasSearched ? 'Show all city films' : 'Switch city'}
          onPrimaryAction={() => {
            if (hasSearched) {
              setQuery('');
              setHasSearched(false);
              setResults(cityMovies);
            } else {
              onOpenCityPicker();
            }
          }}
        />
      ) : (
        <div
          key={`explore-grid-${hasSearched ? query : 'all'}-${displayedMovies.length}`}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {displayedMovies.slice(0, hasSearched ? 24 : 6).map((movie, idx) => {
            const palette = getMovieAccentPalette(movie);
            return (
              <button
                key={movie.districtMovieId}
                type="button"
                onClick={(e) => {
                  emitCinemaParticleBurst({
                    kind: 'ticket',
                    color: palette.accent,
                    x: e.clientX,
                    y: e.clientY,
                  });
                  onSelectMovie(movie);
                }}
                data-cursor-label="View film"
                data-cursor-color={palette.accent}
                style={
                  {
                    '--stagger-delay': `${Math.min(idx * 40, 240)}ms`,
                    '--movie-card-accent': palette.accent,
                  } as React.CSSProperties
                }
                className="cinema-card-hover cinema-stagger-item group text-left p-3.5 rounded-2xl bg-white dark:bg-[#242831] border border-[#E3E3DF] dark:border-[#333946] flex gap-3.5 items-start"
              >
                <div className="w-16 aspect-[2/3] rounded-lg overflow-hidden shrink-0 bg-[#EFEFED] dark:bg-[#1C1F25]">
                  <PosterImage
                    src={movie.posterUrl || ''}
                    alt={movie.title}
                    title={movie.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="text-sm font-semibold text-[#161719] dark:text-[#F3EEE5] line-clamp-2 group-hover:text-[#E55A50] dark:group-hover:text-[#FF6B61] transition-colors">
                    {movie.title}
                  </h2>
                  {movie.languages.length > 0 && (
                    <p className="text-xs text-[#585956] dark:text-[#B1B4BC] line-clamp-1">
                      {movie.languages.join(', ')}
                    </p>
                  )}
                  {movie.genres.length > 0 && (
                    <p className="text-xs text-[#7D7F7A] dark:text-[#858B96] line-clamp-1">
                      {movie.genres.join(' · ')}
                    </p>
                  )}
                  <span className="inline-block pt-1 text-xs font-medium text-[#E55A50] dark:text-[#D9B779] group-hover:translate-x-1 transition-transform">
                    View showtimes →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
