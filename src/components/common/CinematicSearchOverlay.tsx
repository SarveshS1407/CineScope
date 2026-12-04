import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Clock, Film, Search, Sparkles, X } from 'lucide-react';
import type { DistrictMovie } from '../../server/districtMcp/types';
import { getMovieAccentPalette } from '../../utils/moviePalette';
import { PosterImage } from './CineScopeLogo';
import { CINEMA_EASE } from '../motion/CinemaMotion';
import { emitParticleDisintegration } from '../interaction/CinemaDisintegrationCanvas';

const RECENT_SEARCHES_KEY = 'cinescope_recent_searches_v1';

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(query: string): string[] {
  const clean = query.trim();
  if (!clean) return loadRecentSearches();
  const prev = loadRecentSearches().filter((q) => q.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, 6);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

interface CinematicSearchOverlayProps {
  open: boolean;
  city: string;
  movies: DistrictMovie[];
  onClose: () => void;
  onSelectMovie: (movie: DistrictMovie) => void;
  onExploreSearch: (query: string) => void;
}

/**
 * Phase 13 — Cinematic Search Overlay
 * Smooth focus-animated search bar grounded 100% in real loaded theatrical movies.
 * Supports keyboard navigation (ArrowUp/ArrowDown/Enter/Escape), real persisted recent
 * searches, instant poster previews, and seamless transition to Movie Details or Discover.
 */
export const CinematicSearchOverlay: React.FC<CinematicSearchOverlayProps> = ({
  open,
  city,
  movies,
  onClose,
  onSelectMovie,
  onExploreSearch,
}) => {
  const reduced = useReducedMotion();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    setRecentSearches(loadRecentSearches());
    setHighlightedIdx(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [open]);

  const trimmed = query.trim().toLowerCase();

  const suggestions = useMemo(() => {
    if (movies.length === 0) return [];
    if (!trimmed) return movies.slice(0, 6);
    return movies
      .filter((m) => {
        const hay = [
          m.title,
          ...m.genres,
          ...m.languages,
          m.certification ?? '',
          m.description ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(trimmed);
      })
      .slice(0, 8);
  }, [movies, trimmed]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [trimmed, suggestions.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown' && suggestions.length > 0) {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
      } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, suggestions.length, onClose]);

  const handleOpenMovie = (movie: DistrictMovie, el?: HTMLElement | null) => {
    if (query.trim()) {
      setRecentSearches(saveRecentSearch(query));
    }
    const palette = getMovieAccentPalette(movie);
    emitParticleDisintegration({
      element: el ?? null,
      colors: [palette.accent, '#D9B779', palette.secondary],
      count: 20,
    });
    setQuery('');
    onClose();
    onSelectMovie(movie);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (suggestions.length > 0 && highlightedIdx < suggestions.length && trimmed.length > 0) {
      handleOpenMovie(suggestions[highlightedIdx]);
      return;
    }
    if (query.trim()) {
      setRecentSearches(saveRecentSearch(query));
    }
    const q = query.trim();
    setQuery('');
    onClose();
    onExploreSearch(q);
  };

  const handleClearRecent = () => {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
    setRecentSearches([]);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Search movies playing in ${city}`}
          data-testid="cinematic-search-overlay"
          data-trail-zone="disabled"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.06 : 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-[#0B0C10]/76 backdrop-blur-md flex items-start justify-center px-4 pt-14 sm:pt-20 pb-8 overflow-y-auto"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: reduced ? 0.08 : 0.28, ease: CINEMA_EASE }}
            className="w-full max-w-2xl rounded-[26px] bg-white dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] shadow-[0_32px_70px_-24px_rgba(0,0,0,0.78)] overflow-hidden"
          >
            {/* Animated Top Cinema Accent Hairline */}
            <div
              aria-hidden="true"
              className="h-1 w-full"
              style={{
                background: 'linear-gradient(90deg, #FF6B61 0%, #D9B779 52%, #71B8A4 100%)',
              }}
            />

            {/* Search Input Form */}
            <form
              onSubmit={handleSubmit}
              className="relative flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] dark:border-[#2E3440]"
            >
              <Search className="w-5 h-5 text-[#FF6B61] shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                data-testid="cinematic-search-input"
                placeholder={`Search movies, genres, or languages in ${city}…`}
                aria-label={`Search movies in ${city}`}
                className="flex-1 bg-transparent text-base sm:text-lg font-medium text-[#1A1C22] dark:text-[#F3EEE5] placeholder:text-[#727786] dark:placeholder:text-[#858B96] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search text"
                  className="p-1.5 rounded-lg text-[#727786] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                data-testid="cinematic-search-close"
                aria-label="Close search overlay"
                className="hidden sm:inline-flex items-center px-2 py-1 rounded-lg bg-[#F6F4EF] dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-[11px] font-mono text-[#727786] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
              >
                ESC
              </button>
            </form>

            {/* Recent Searches */}
            {!trimmed && recentSearches.length > 0 && (
              <div className="px-4 sm:px-5 pt-3.5 pb-1 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#727786] dark:text-[#858B96]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    <span>Recent searches</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="text-[11px] font-sans font-medium text-[#FF6B61] hover:underline"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setQuery(term)}
                      className="cinema-btn px-3 py-1.5 rounded-xl bg-[#F6F4EF] dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#D9B779]/65 text-xs font-medium text-[#1A1C22] dark:text-[#F3EEE5]"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Grounded Movie Suggestions */}
            <div className="px-4 sm:px-5 py-4 space-y-2.5 max-h-[60vh] overflow-y-auto">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#727786] dark:text-[#858B96]">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#D9B779]" aria-hidden="true" />
                  <span>
                    {trimmed
                      ? `Matching films in ${city} (${suggestions.length})`
                      : `Now Playing in ${city}`}
                  </span>
                </span>
                <span className="hidden sm:inline">↑↓ Navigate · ↵ Open</span>
              </div>

              {suggestions.length === 0 ? (
                <div className="py-8 text-center space-y-2.5">
                  <Film className="w-7 h-7 mx-auto text-[#727786]" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#1A1C22] dark:text-[#F3EEE5]">
                    {movies.length === 0
                      ? `Listings for ${city} are still loading.`
                      : `No movies in ${city} matched “${query.trim()}”.`}
                  </p>
                  {query.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRecentSearches(saveRecentSearch(query));
                        const q = query.trim();
                        setQuery('');
                        onClose();
                        onExploreSearch(q);
                      }}
                      className="cinema-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B61] text-white text-xs font-semibold"
                    >
                      <span>Search full Discover catalog</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                <ul role="listbox" aria-label="Movie search results" className="space-y-1.5">
                  {suggestions.map((movie, idx) => {
                    const active = idx === highlightedIdx;
                    const palette = getMovieAccentPalette(movie);
                    return (
                      <li key={movie.districtMovieId} role="option" aria-selected={active}>
                        <button
                          type="button"
                          data-testid={`search-suggestion-${movie.districtMovieId}`}
                          onMouseEnter={() => setHighlightedIdx(idx)}
                          onClick={(e) => handleOpenMovie(movie, e.currentTarget)}
                          className={`w-full rounded-2xl p-2.5 flex items-center gap-3.5 text-left transition-all border ${
                            active
                              ? 'bg-[#F6F4EF] dark:bg-[#242831] border-[#D9B779]/65 shadow-sm'
                              : 'bg-transparent border-transparent hover:bg-[#F6F4EF]/70 dark:hover:bg-[#242831]/70'
                          }`}
                        >
                          <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-[#15171C] shrink-0 shadow-xs">
                            <PosterImage
                              src={movie.posterUrl || ''}
                              alt={movie.title}
                              title={movie.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: palette.accent }}
                                aria-hidden="true"
                              />
                              <span className="font-display text-sm font-bold text-[#1A1C22] dark:text-[#F3EEE5] truncate">
                                {movie.title}
                              </span>
                            </div>
                            <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] truncate">
                              {[
                                movie.languages.slice(0, 2).join(', '),
                                movie.genres.slice(0, 2).join(' · '),
                                movie.durationText,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-transform ${
                              active ? 'text-[#FF6B61] translate-x-0.5' : 'text-[#727786]'
                            }`}
                          >
                            <span className="hidden sm:inline">Showtimes</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer Action */}
            <div className="px-4 sm:px-5 py-3 bg-[#FAF9F6] dark:bg-[#15171C] border-t border-[#E2DFD7] dark:border-[#2E3440] flex items-center justify-between gap-3">
              <span className="text-xs text-[#727786] dark:text-[#858B96]">
                Press <kbd className="font-mono px-1.5 py-0.5 rounded bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-[10px]">⌘K</kbd> anytime to search
              </span>
              <button
                type="button"
                data-testid="cinematic-search-explore-all"
                onClick={() => {
                  if (query.trim()) setRecentSearches(saveRecentSearch(query));
                  const q = query.trim();
                  setQuery('');
                  onClose();
                  onExploreSearch(q);
                }}
                className="text-xs font-semibold text-[#FF6B61] hover:underline inline-flex items-center gap-1"
              >
                <span>Open full Discover</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
