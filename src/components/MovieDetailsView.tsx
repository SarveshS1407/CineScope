import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Film,
  Heart,
  Image as ImageIcon,
  Play,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import type { Cinema, Movie, Show } from '../domain/types';
import { formatDuration } from '../domain/bookingMath';
import { SHOW_DATES } from '../data/catalog';
import { PosterImage } from './common/CineScopeLogo';
import { CinemaSectionIntro } from './common/CinemaSectionIntro';

interface MovieDetailsViewProps {
  movie: Movie;
  cinemas: Cinema[];
  shows: Show[];
  isFavourite: boolean;
  onToggleFavourite: () => void;
  onBack: () => void;
  onBookTickets: () => void;
  onSelectCinema: (cinemaId: string) => void;
}

export const MovieDetailsView: React.FC<MovieDetailsViewProps> = ({
  movie,
  cinemas,
  shows,
  isFavourite,
  onToggleFavourite,
  onBack,
  onBookTickets,
  onSelectCinema,
}) => {
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [activePromoAsset, setActivePromoAsset] = useState<{
    label: string;
    src: string;
    aspect: 'poster' | 'backdrop';
  } | null>(null);

  const movieShows = useMemo(
    () => shows.filter((s) => s.movieId === movie.id),
    [shows, movie.id],
  );

  const playingCinemas = useMemo(() => {
    const cinemaIds = new Set(movieShows.map((s) => s.cinemaId));
    return cinemas.filter((c) => cinemaIds.has(c.id));
  }, [cinemas, movieShows]);

  const promoAssets = useMemo(() => {
    const items: Array<{ label: string; caption: string; src: string; aspect: 'poster' | 'backdrop' }> = [];
    if (movie.backdrop) {
      items.push({
        label: 'Widescreen Frame',
        caption: `${movie.title} — Theatrical key frame`,
        src: movie.backdrop,
        aspect: 'backdrop',
      });
    }
    if (movie.poster) {
      items.push({
        label: 'Official Theatrical Poster',
        caption: `${movie.title} — Collector key art`,
        src: movie.poster,
        aspect: 'poster',
      });
    }
    return items;
  }, [movie.backdrop, movie.poster, movie.title]);

  return (
    <div className="space-y-9 pb-16 cinema-frame-enter">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="cinema-btn min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/40 text-sm font-medium text-zinc-800 dark:text-[#F1E9DC] inline-flex items-center gap-2 hover:border-[#C6A36A]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back
        </button>

        <button
          type="button"
          onClick={onToggleFavourite}
          className="cinema-btn min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/40 text-sm font-medium text-zinc-800 dark:text-[#F1E9DC] inline-flex items-center gap-2 hover:border-[#C6A36A]"
        >
          <Heart
            className={`w-4 h-4 ${isFavourite ? 'fill-[#922E3A] text-[#922E3A]' : ''}`}
            aria-hidden="true"
          />
          {isFavourite ? 'Saved' : 'Save'}
        </button>
      </div>

      {/* Hero Backdrop + Poster Split with Spotlight & Subtle Film Grain */}
      <section className="relative rounded-3xl overflow-hidden bg-[#0B0A09] border border-[#826747]/40 cinema-spotlight cinema-film-grain">
        <PosterImage
          src={movie.backdrop}
          alt={`${movie.title} backdrop`}
          title={movie.title}
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0A09] via-[#0B0A09]/82 to-[#0B0A09]/45 pointer-events-none" />

        <div className="relative z-10 p-6 sm:p-10 flex flex-col md:flex-row gap-8 items-start md:items-end">
          <button
            type="button"
            onClick={() =>
              movie.poster &&
              setActivePromoAsset({ label: 'Official Theatrical Poster', src: movie.poster, aspect: 'poster' })
            }
            aria-label={`Inspect theatrical poster for ${movie.title}`}
            className="w-40 sm:w-52 aspect-[3/4] rounded-2xl overflow-hidden border border-[#C6A36A]/40 shrink-0 shadow-2xl group relative bg-[#151413]"
          >
            <PosterImage
              src={movie.poster}
              alt={movie.title}
              title={movie.title}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
            <div className="cinema-poster-sheen absolute inset-0 pointer-events-none" aria-hidden="true" />
          </button>

          <div className="flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#E0C99D]/90 tabular-nums">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#C6A36A]">
                <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                {movie.rating.toFixed(1)}/10 ({movie.votesCount})
              </span>
              <span aria-hidden="true">·</span>
              <span>{movie.certification}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                {formatDuration(movie.durationMinutes)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                {movie.releaseDate}
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#F1E9DC] leading-[1.06]">
                {movie.title}
              </h1>
              <p className="text-sm text-[#E0C99D]/85 italic">{movie.tagline}</p>
            </div>

            <div className="text-xs text-[#F1E9DC]/75 space-y-1">
              {movie.director && (
                <p>
                  <span className="text-[#E0C99D] font-medium">Director:</span> {movie.director}
                </p>
              )}
              <p>
                <span className="text-[#E0C99D] font-medium">Genres:</span> {movie.genres.join(' · ')}
              </p>
              <p>
                <span className="text-[#E0C99D] font-medium">Languages:</span>{' '}
                {movie.languages.join(', ')}
              </p>
              <p>
                <span className="text-[#E0C99D] font-medium">Formats:</span>{' '}
                {movie.formats.join(' / ')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {movie.status === 'NOW_SHOWING' ? (
                <button
                  type="button"
                  onClick={onBookTickets}
                  className="cinema-btn min-h-[48px] px-7 rounded-xl bg-[#922E3A] hover:bg-[#A83745] border border-[#C6A36A]/45 text-[#F1E9DC] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Ticket className="w-4 h-4 text-[#E0C99D]" aria-hidden="true" />
                  Book Tickets
                </button>
              ) : (
                <span className="min-h-[48px] px-5 rounded-xl bg-[#211E1A] border border-[#826747]/40 text-[#E0C99D] text-sm font-medium inline-flex items-center">
                  Releasing {movie.releaseDate}
                </span>
              )}

              <button
                type="button"
                onClick={() => setTrailerOpen(true)}
                className="cinema-btn min-h-[48px] px-5 rounded-xl bg-[#211E1A]/90 hover:bg-[#2E2922] border border-[#C6A36A]/35 text-[#F1E9DC] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current text-[#C6A36A]" aria-hidden="true" />
                Watch First Look ({movie.trailerDuration})
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Body + Cinema Availability Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-9">
          {/* Step Into the Story */}
          <section className="space-y-3">
            <CinemaSectionIntro
              marqueeLabel="THE STORY BEYOND THE SCREEN"
              headline="Step Into the Story."
            />
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-[70ch]">
              {movie.description}
            </p>
          </section>

          {/* A Glimpse Behind the Frame — Promotional Materials */}
          {promoAssets.length > 0 && (
            <section className="space-y-4">
              <CinemaSectionIntro
                marqueeLabel="POSTERS, FRAMES & FIRST LOOKS"
                headline="A Glimpse Behind the Frame."
                subtitle="Explore the visual world of this film."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {promoAssets.map((asset) => (
                  <button
                    key={asset.label}
                    type="button"
                    onClick={() => setActivePromoAsset(asset)}
                    className="cinema-poster-card group text-left rounded-2xl overflow-hidden bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/35 hover:border-[#C6A36A]"
                  >
                    <div className="relative aspect-[16/10] bg-[#0B0A09] overflow-hidden">
                      <PosterImage
                        src={asset.src}
                        alt={asset.caption}
                        title={movie.title}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                      />
                      <div className="cinema-poster-sheen absolute inset-0 pointer-events-none" aria-hidden="true" />
                    </div>
                    <div className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-[#F1E9DC]">
                          {asset.label}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {asset.caption}
                        </div>
                      </div>
                      <ImageIcon className="w-4 h-4 text-[#C6A36A] shrink-0" aria-hidden="true" />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Behind Every Great Film — Cast & Crew */}
          <section className="space-y-5">
            <CinemaSectionIntro
              marqueeLabel="CAST & FILMMAKERS"
              headline="Behind Every Great Film."
            />

            <div className="space-y-3">
              <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-[#C6A36A]">
                Cast
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {movie.cast.map((member) => (
                  <div
                    key={member.name}
                    className="p-3.5 rounded-xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/25"
                  >
                    <div className="text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC]">
                      {member.name}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      as {member.role}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-[#C6A36A]">
                Crew
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {movie.crew.map((member) => (
                  <div
                    key={member.name}
                    className="p-3.5 rounded-xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/25"
                  >
                    <div className="text-sm font-semibold text-zinc-900 dark:text-[#F1E9DC]">
                      {member.name}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {member.department}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Cinema & Date Availability Sidebar */}
        <aside className="space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 space-y-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#9C7A42] dark:text-[#C6A36A]">
                Pick a Show
              </div>
              <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F1E9DC] mt-0.5">
                Find Your Perfect Show
              </h2>
            </div>

            {movie.status === 'COMING_SOON' ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Advance bookings open ahead of theatrical release ({movie.releaseDate}). Save this film to keep it in your watchlist.
              </p>
            ) : (
              <>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {SHOW_DATES.slice(0, 3).map((d) => (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={onBookTickets}
                      className="cinema-btn px-3 py-2 rounded-lg bg-zinc-100 dark:bg-[#211E1A] hover:bg-[#922E3A] hover:text-[#F1E9DC] text-center shrink-0 border border-transparent dark:border-[#826747]/30"
                    >
                      <div className="text-[11px] font-medium">{d.dayShort}</div>
                      <div className="text-xs font-mono font-semibold tabular-nums">{d.dateNum}</div>
                    </button>
                  ))}
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-[#826747]/20">
                  {playingCinemas.map((c) => {
                    const count = movieShows.filter((s) => s.cinemaId === c.id).length;
                    return (
                      <div key={c.id} className="py-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCinema(c.id)}
                          className="text-left min-w-0 hover:text-[#922E3A] dark:hover:text-[#C6A36A] transition-colors"
                        >
                          <div className="text-sm font-medium text-zinc-900 dark:text-[#F1E9DC] truncate">
                            {c.name}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">
                            {c.city} · {count} show{count === 1 ? '' : 's'}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={onBookTickets}
                          className="text-xs font-semibold text-[#922E3A] dark:text-[#C6A36A] hover:underline shrink-0"
                        >
                          Select
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* First Look & Trailer Modal */}
      {trailerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`First look for ${movie.title}`}
        >
          <div className="w-full max-w-2xl rounded-2xl overflow-hidden bg-[#151413] border border-[#C6A36A]/40 cinema-modal-enter">
            <div className="px-5 py-3.5 border-b border-[#826747]/30 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#C6A36A]">
                  A Glimpse Behind the Frame
                </div>
                <h3 className="font-display text-base font-semibold text-[#F1E9DC]">
                  {movie.title} — First Look
                </h3>
                <p className="text-xs text-[#E0C99D]/75">{movie.trailerCaption}</p>
              </div>
              <button
                type="button"
                onClick={() => setTrailerOpen(false)}
                aria-label="Close first look"
                className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-white/10 flex items-center justify-center text-[#F1E9DC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative aspect-video bg-[#0B0A09] flex flex-col items-center justify-center overflow-hidden cinema-film-grain">
              <PosterImage
                src={movie.backdrop}
                alt={movie.title}
                title={movie.title}
                className="absolute inset-0 w-full h-full object-cover opacity-50"
              />
              <div className="relative z-10 text-center p-6 max-w-md space-y-3 bg-[#0B0A09]/80 rounded-2xl border border-[#C6A36A]/35 backdrop-blur-sm">
                <div className="inline-flex items-center gap-1.5 font-mono text-xs text-[#C6A36A]">
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>THEATRICAL PREVIEW · {movie.trailerDuration}</span>
                </div>
                <p className="text-sm text-[#F1E9DC]/90 leading-relaxed">
                  Trailer playback for this title is currently unavailable. Step straight into the auditorium to compare screens and preview your view in 3D.
                </p>
                {movie.status === 'NOW_SHOWING' && (
                  <button
                    type="button"
                    onClick={() => {
                      setTrailerOpen(false);
                      onBookTickets();
                    }}
                    className="cinema-btn min-h-[42px] px-5 rounded-xl bg-[#922E3A] hover:bg-[#A83745] text-[#F1E9DC] text-xs font-semibold"
                  >
                    Choose Your Moment &amp; 3D Seats
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Promotional Artwork Lightbox */}
      {activePromoAsset && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={activePromoAsset.label}
        >
          <div className="w-full max-w-2xl rounded-2xl overflow-hidden bg-[#151413] border border-[#C6A36A]/40 cinema-modal-enter">
            <div className="px-5 py-3.5 border-b border-[#826747]/30 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#C6A36A]">
                  The Art of the Movie
                </div>
                <div className="font-display text-base font-semibold text-[#F1E9DC]">
                  {movie.title} — {activePromoAsset.label}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePromoAsset(null)}
                aria-label="Close artwork lightbox"
                className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/10 flex items-center justify-center text-[#F1E9DC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-[#0B0A09] flex justify-center">
              <PosterImage
                src={activePromoAsset.src}
                alt={`${movie.title} ${activePromoAsset.label}`}
                title={movie.title}
                className="max-h-[72vh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
