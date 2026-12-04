import React from 'react';
import type { DistrictMovie } from '../server/districtMcp/types';
import { PosterImage } from './common/CineScopeLogo';
import { CinemaEmptyState } from './interaction/CinemaFeedback';
import { emitCinemaParticleBurst } from './interaction/CinemaCursor';
import { getMovieAccentPalette } from '../utils/moviePalette';

interface FavouritesViewProps {
  savedMovies: DistrictMovie[];
  onToggleFavourite: (movie: DistrictMovie) => void;
  onSelectMovie: (movie: DistrictMovie) => void;
  onBrowseHome: () => void;
}

export const FavouritesView: React.FC<FavouritesViewProps> = ({
  savedMovies,
  onToggleFavourite,
  onSelectMovie,
  onBrowseHome,
}) => {
  return (
    <div className="space-y-6 pb-16 cinema-page-enter" data-testid="favourites-view">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
          Saved Watchlist
        </h1>
        <p className="text-sm text-zinc-600 dark:text-[#B1B4BC]">
          Films you saved for quick showtime access.
        </p>
      </div>

      {savedMovies.length === 0 ? (
        <CinemaEmptyState
          icon="sparkles"
          title="Your Watchlist is ready for your next big-screen pick"
          description="Tap the heart on any film poster to build your personal watchlist and jump straight to live showtimes."
          primaryActionLabel="Browse Now Showing"
          onPrimaryAction={onBrowseHome}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedMovies.map((movie, idx) => {
            const palette = getMovieAccentPalette(movie);
            return (
              <article
                key={movie.districtMovieId}
                style={
                  {
                    '--stagger-delay': `${Math.min(idx * 45, 220)}ms`,
                    '--movie-card-accent': palette.accent,
                  } as React.CSSProperties
                }
                className="cinema-card-hover cinema-stagger-item group rounded-2xl overflow-hidden bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] flex gap-4 p-4"
              >
                <div className="w-24 h-36 rounded-xl overflow-hidden shrink-0 bg-[#ECE9E1] dark:bg-[#1C1F25]">
                  <PosterImage
                    src={movie.posterUrl || ''}
                    alt={movie.title}
                    title={movie.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F3EEE5] line-clamp-2 group-hover:text-[#FF6B61] transition-colors">
                      {movie.title}
                    </h2>
                    {movie.languages.length > 0 && (
                      <p className="text-xs text-zinc-500 dark:text-[#B1B4BC] line-clamp-1">
                        {movie.languages.join(', ')}
                      </p>
                    )}
                    {movie.genres.length > 0 && (
                      <p className="text-xs text-zinc-500 dark:text-[#858B96] line-clamp-1">
                        {movie.genres.join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3">
                    <button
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
                      className="cinema-btn cinema-cta-sweep flex-1 min-h-[38px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold transition-colors"
                    >
                      View Showtimes
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavourite(movie)}
                      aria-label={`Remove ${movie.title} from favourites`}
                      className="cinema-btn min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] hover:border-[#FF6B61]/60 text-xs text-zinc-600 dark:text-[#B1B4BC] hover:text-[#FF6B61] transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
