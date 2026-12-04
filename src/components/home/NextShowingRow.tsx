import React from 'react';
import { ArrowUpRight, Heart } from 'lucide-react';
import type { DistrictMovie } from '../../server/districtMcp/types';
import { getMovieAccentPalette } from '../../utils/moviePalette';
import { computePosterTilt } from '../../utils/cinemaMotionEngine';
import { PosterImage } from '../common/CineScopeLogo';
import { emitCinemaParticleBurst } from '../interaction/CinemaCursor';
import { emitParticleDisintegration } from '../interaction/CinemaDisintegrationCanvas';

interface NextShowingRowProps {
  title?: string;
  subtitle?: string;
  movies: DistrictMovie[];
  localImaxMovieIds: Set<string>;
  favouriteMovieIds: string[];
  onSelectMovie: (movie: DistrictMovie) => void;
  onToggleFavouriteMovie: (movie: DistrictMovie) => void;
  rightSlot?: React.ReactNode;
}

export const NextShowingRow: React.FC<NextShowingRowProps> = ({
  title = 'Now Showing',
  subtitle,
  movies,
  localImaxMovieIds,
  favouriteMovieIds,
  onSelectMovie,
  onToggleFavouriteMovie,
  rightSlot,
}) => {
  const handleOpenMovieWithBurst = (
    e: React.MouseEvent<HTMLElement>,
    movie: DistrictMovie,
    color: string,
  ) => {
    emitCinemaParticleBurst({
      kind: 'ticket',
      color,
      x: e.clientX,
      y: e.clientY,
    });
    const cardEl = e.currentTarget.closest('article') ?? e.currentTarget;
    emitParticleDisintegration({
      element: cardEl,
      colors: [color, '#D9B779', '#71B8A4'],
      count: 20,
    });
    onSelectMovie(movie);
  };

  return (
    <section
      className="space-y-6"
      aria-label={title}
      data-testid="next-showing-section"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[#1A1C22] dark:text-[#F3EEE5]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm text-[#4D515E] dark:text-[#9DA3B2]">{subtitle}</p>
          )}
        </div>
        {rightSlot}
      </div>

      {/* Uniform Gallery-Grade Poster Grid with Tactile 3D Perspective Tilt & Specular Sheen */}
      <div
        data-testid="home-movies-grid"
        data-trail-zone="active"
        className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 sm:gap-x-5 gap-y-8"
      >
        {movies.map((movie, index) => {
          const isFav = favouriteMovieIds.includes(movie.districtMovieId);
          const hasLocalImax = localImaxMovieIds.has(movie.districtMovieId);
          const palette = getMovieAccentPalette(movie);
          const staggerDelay = `${Math.min(index * 36, 220)}ms`;

          const metaLine = [
            movie.languages[0],
            movie.genres.slice(0, 2).join(', '),
          ]
            .filter(Boolean)
            .join(' · ');
          const detailLine = [movie.certification, movie.durationText]
            .filter(Boolean)
            .join(' · ');

          return (
            <article
              key={movie.districtMovieId}
              data-testid={`movie-card-${movie.districtMovieId}`}
              className="cinema-stagger-item group flex flex-col gap-3"
              style={{ animationDelay: staggerDelay }}
            >
              {/* Poster-First Frame with 3D Perspective Tilt, Specular Lighting & Smooth Curtain */}
              <div
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
                  const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
                  const t = computePosterTilt(nx, ny, 4.8);
                  e.currentTarget.style.setProperty('--tilt-x', `${t.rotateX}deg`);
                  e.currentTarget.style.setProperty('--tilt-y', `${t.rotateY}deg`);
                  e.currentTarget.style.setProperty('--glare-x', `${t.glareX}%`);
                  e.currentTarget.style.setProperty('--glare-y', `${t.glareY}%`);
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.setProperty('--tilt-x', '0deg');
                  e.currentTarget.style.setProperty('--tilt-y', '0deg');
                  e.currentTarget.style.setProperty('--glare-x', '50%');
                  e.currentTarget.style.setProperty('--glare-y', '50%');
                }}
                style={{ '--movie-card-accent': palette.accent } as React.CSSProperties}
                className="cinema-poster-tilt relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#ECE9E1] dark:bg-[#181B22] border border-[#E2DFD7] dark:border-white/[0.09] shadow-[0_8px_24px_-16px_rgba(0,0,0,0.48)]"
              >
                <button
                  type="button"
                  onClick={(e) => handleOpenMovieWithBurst(e, movie, palette.accent)}
                  data-cursor-lens="artwork"
                  data-cursor-label="View film"
                  data-cursor-color={palette.accent}
                  className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61]"
                  aria-label={`View showtimes for ${movie.title}`}
                >
                  <PosterImage
                    src={movie.posterUrl || ''}
                    alt={movie.title}
                    title={movie.title}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                  />

                  {/* Pointer-Responsive Specular Cinema Glare */}
                  <span aria-hidden="true" className="cinema-poster-glare" />

                  {/* Smooth Desktop Hover Reveal Drawer */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none hidden sm:flex flex-col justify-end gap-1.5 absolute inset-x-0 bottom-0 p-3.5 pt-16 bg-gradient-to-t from-[#111318]/96 via-[#111318]/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-250"
                  >
                    {movie.genres.length > 0 && (
                      <span className="text-[10px] font-medium text-[#C2C6D1] translate-y-1.5 group-hover:translate-y-0 transition-transform duration-200 line-clamp-1">
                        {movie.genres.slice(0, 2).join(' · ')}
                      </span>
                    )}
                    {(movie.durationText || movie.certification) && (
                      <span className="text-[10px] font-mono text-[#D9B779] tabular-nums translate-y-2 group-hover:translate-y-0 transition-transform duration-250 delay-50">
                        {[movie.certification, movie.durationText].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1 translate-y-2 group-hover:translate-y-0 transition-transform duration-300 delay-75">
                      <span className="text-[11px] font-semibold text-[#F3EEE5]">
                        Book &amp; details
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#FF6B61] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                  </div>
                </button>

                {/* Crisp Format Tag Only When Local IMAX Applies */}
                {hasLocalImax && (
                  <span className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#D9B779] text-[10px] font-mono font-bold text-[#15171C] tracking-wider shadow-sm">
                    IMAX
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onToggleFavouriteMovie(movie)}
                  aria-label={
                    isFav
                      ? `Remove ${movie.title} from watchlist`
                      : `Save ${movie.title} to watchlist`
                  }
                  className={`cinema-btn absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#111318]/78 border border-white/15 backdrop-blur-sm flex items-center justify-center transition-opacity ${
                    isFav
                      ? 'opacity-100 text-[#FF6B61]'
                      : 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 text-[#F3EEE5]'
                  }`}
                >
                  <Heart
                    key={isFav ? 'saved' : 'unsaved'}
                    className={`w-4 h-4 ${isFav ? 'fill-[#FF6B61] cinema-heart-pop' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {/* Clean Editorial Typography Below Poster */}
              <div className="space-y-1 px-0.5">
                <button
                  type="button"
                  onClick={(e) => handleOpenMovieWithBurst(e, movie, palette.accent)}
                  data-cursor-label="View film"
                  data-cursor-color={palette.accent}
                  className="text-left block w-full focus-visible:outline-none focus-visible:underline"
                >
                  <h3 className="text-[15px] font-semibold text-[#1A1C22] dark:text-[#F3EEE5] line-clamp-1 leading-snug transition-colors group-hover:text-[#FF6B61]">
                    {movie.title}
                  </h3>
                </button>

                {metaLine && (
                  <p className="text-xs text-[#4D515E] dark:text-[#9DA3B2] line-clamp-1">
                    {metaLine}
                  </p>
                )}

                {detailLine && (
                  <p className="text-[11px] text-[#727786] dark:text-[#787F90] font-mono tabular-nums line-clamp-1">
                    {detailLine}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
