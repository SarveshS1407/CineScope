import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Film,
  Heart,
  Play,
} from 'lucide-react';
import type { DistrictMovie } from '../../server/districtMcp/types';
import type { TmdbEnrichmentResult } from '../../server/tmdbEnrichment';
import { fetchTmdbEnrichment } from '../../services/providers';
import { resolveVerifiedHeroArtwork } from '../../utils/movieArtworkValidation';
import {
  getHeroCompositionVariant,
  getMovieAccentPalette,
} from '../../utils/moviePalette';
import { PosterImage } from '../common/CineScopeLogo';
import { emitCinemaParticleBurst } from '../interaction/CinemaCursor';
import { emitParticleDisintegration } from '../interaction/CinemaDisintegrationCanvas';
import { MagneticButton } from '../motion/CinemaMotion';
import { useSubtleParallax } from '../interaction/ScrollReveal';
import { useMovieArtworkAccent } from '../../utils/artworkAccentExtractor';

interface CinemaStageCarouselProps {
  city: string;
  movies: DistrictMovie[];
  localImaxMovieIds: Set<string>;
  favouriteMovieIds: string[];
  onSelectMovie: (movie: DistrictMovie) => void;
  onToggleFavouriteMovie: (movie: DistrictMovie) => void;
}

const AUTOPLAY_MS = 8500;

export const CinemaStageCarousel: React.FC<CinemaStageCarouselProps> = ({
  city,
  movies,
  localImaxMovieIds,
  favouriteMovieIds,
  onSelectMovie,
  onToggleFavouriteMovie,
}) => {
  const reduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [enrichmentByMovieId, setEnrichmentByMovieId] = useState<
    Record<string, TmdbEnrichmentResult | null>
  >({});
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(() => new Set());
  const requestedIdsRef = useRef<Set<string>>(new Set());
  const stageArtworkRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchStartXRef = useRef<number | null>(null);

  const featured = movies.slice(0, 6);
  const count = featured.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const current = featured[safeIndex] ?? null;

  useEffect(() => {
    setActiveIndex(0);
  }, [city, count]);

  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    const targets = [current, featured[(safeIndex + 1) % Math.max(1, count)]].filter(Boolean);

    for (const m of targets) {
      const targetMovieId = m.districtMovieId;
      if (requestedIdsRef.current.has(targetMovieId)) continue;
      requestedIdsRef.current.add(targetMovieId);

      fetchTmdbEnrichment({
        movieId: targetMovieId,
        title: m.title,
        year: m.releaseDate,
        languages: m.languages,
      })
        .then((res) => {
          if (cancelled) return;
          // Strict movie-ID association guard: never attach enrichment from another movie
          const verified =
            res.matched && (!res.movieId || res.movieId === targetMovieId) ? res : null;
          setEnrichmentByMovieId((prev) => ({
            ...prev,
            [targetMovieId]: verified,
          }));
        })
        .catch(() => {
          if (cancelled) return;
          setEnrichmentByMovieId((prev) => ({ ...prev, [targetMovieId]: null }));
        });
    }

    return () => {
      cancelled = true;
    };
  }, [current?.districtMovieId, safeIndex, count]);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (count <= 1) return;
      if (stageArtworkRef.current) {
        emitParticleDisintegration({
          element: stageArtworkRef.current,
          colors: ['#FF6B61', '#D9B779', '#71B8A4'],
          count: 18,
        });
      }
      setActiveIndex((nextIndex + count) % count);
    },
    [count],
  );

  const goNext = useCallback(() => {
    goTo(safeIndex + 1);
  }, [goTo, safeIndex]);
  const goPrev = useCallback(() => {
    goTo(safeIndex - 1);
  }, [goTo, safeIndex]);

  const parallaxArtRef = useSubtleParallax(10);

  useEffect(() => {
    if (count <= 1 || paused || reduced) return;
    const timer = window.setInterval(goNext, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, reduced, goNext]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  };

  const handleStagePointerMove = (e: React.MouseEvent<HTMLElement>) => {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({ x: nx, y: ny });
  };

  const handleStagePointerLeave = () => {
    setPaused(false);
    setTilt({ x: 0, y: 0 });
  };

  if (!current) return null;

  const palette = getMovieAccentPalette(current);
  const composition = getHeroCompositionVariant(safeIndex);
  const isFav = favouriteMovieIds.includes(current.districtMovieId);
  const hasLocalImax = localImaxMovieIds.has(current.districtMovieId);

  const currentEnrichment = enrichmentByMovieId[current.districtMovieId] ?? null;
  const heroArt = resolveVerifiedHeroArtwork({
    movie: current,
    enrichment: currentEnrichment,
    failedUrls: failedImageUrls,
  });

  // Dynamic local accent derived safely from active movie artwork with deterministic fallback
  const localArtAccent = useMovieArtworkAccent(
    heroArt.posterUrl || heroArt.imageUrl,
    palette.accent,
  );

  const tmdbRating =
    currentEnrichment?.matched && typeof currentEnrichment.rating === 'number'
      ? currentEnrichment.rating
      : null;
  const tagline = currentEnrichment?.matched ? currentEnrichment.tagline : null;
  const hasTrailer = Boolean(
    currentEnrichment?.matched &&
      (currentEnrichment.trailerUrl ||
        (currentEnrichment.videos && currentEnrichment.videos.length > 0)),
  );

  const markUrlFailed = (url: string | null) => {
    if (!url) return;
    setFailedImageUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  const metaParts: string[] = [];
  if (current.certification) metaParts.push(current.certification);
  if (current.durationText) metaParts.push(current.durationText);
  if (current.languages.length > 0) metaParts.push(current.languages.slice(0, 2).join(', '));
  if (current.genres.length > 0) metaParts.push(current.genres.slice(0, 3).join(' · '));

  const artworkOffsetX = reduced ? 0 : tilt.x * 8;
  const artworkOffsetY = reduced ? 0 : tilt.y * 6;

  return (
    <section
      data-testid="cinema-stage-carousel"
      data-trail-zone="active"
      data-composition={composition}
      data-hero-movie-id={current.districtMovieId}
      data-hero-art-status={heroArt.verificationStatus}
      data-hero-art-treatment={heroArt.treatment}
      aria-label={`Featured films playing in ${city}`}
      aria-roledescription="carousel"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseMove={handleStagePointerMove}
      onMouseLeave={handleStagePointerLeave}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const startX = touchStartXRef.current;
        const endX = e.changedTouches[0]?.clientX ?? null;
        if (startX !== null && endX !== null) {
          const delta = endX - startX;
          if (Math.abs(delta) > 42) {
            emitCinemaParticleBurst({
              kind: delta < 0 ? 'filmstrip' : 'clapper',
              color: localArtAccent.accent,
              x: endX,
              y: e.changedTouches[0]?.clientY ?? 260,
            });
            if (delta < 0) goNext();
            else goPrev();
          }
        }
        touchStartXRef.current = null;
      }}
      className="relative overflow-hidden rounded-[24px] bg-white dark:bg-[#181B22] border border-[#E2DFD7] dark:border-white/[0.09] shadow-[0_18px_46px_-28px_rgba(21,23,28,0.2)] dark:shadow-[0_28px_64px_-28px_rgba(0,0,0,0.78)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61] transition-[border-color,box-shadow] duration-500"
    >
      {/* Subtle Top Inner Specular Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />

      {/* Soft Movie-Derived Ambient Tint Wash (subtle, preserves Cinema Midnight legibility) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-65 dark:hidden transition-all duration-500"
        style={{
          background: `radial-gradient(circle at 84% 20%, ${palette.softBg} 0%, transparent 52%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden dark:block opacity-70 transition-all duration-500"
        style={{
          background: `radial-gradient(circle at 82% 24%, ${localArtAccent.softSurface} 0%, transparent 52%)`,
        }}
      />

      {/* Editorial Hero Composition */}
      <div className="relative z-10 px-5 sm:px-8 lg:px-10 pt-6 sm:pt-7 pb-5 sm:pb-6 flex flex-col justify-between gap-6">
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center ${
            composition === 'framed-gallery' ? 'lg:[direction:ltr]' : ''
          }`}
        >
          {/* Editorial Copy Column */}
          <div
            className={`lg:col-span-6 space-y-4 ${
              composition === 'framed-gallery' ? 'lg:order-2' : 'lg:order-1'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`stage-copy-${current.districtMovieId}`}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: reduced ? 0.08 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3.5"
              >
                {/* Clean Editorial Eyebrow (zero decorative dots) */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#727786] dark:text-[#D9B779]">
                    Now Spotlighted · {city}
                  </span>

                  {hasLocalImax && (
                    <>
                      <span className="text-[#858B96]" aria-hidden="true">·</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#D9B779] text-[#15171C] font-mono text-[10px] font-bold tracking-wider">
                        IMAX
                      </span>
                    </>
                  )}

                  {typeof tmdbRating === 'number' && tmdbRating > 0 && (
                    <>
                      <span className="text-[#858B96]" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] font-semibold text-[#1A1C22] dark:text-[#D9B779] tabular-nums">
                        TMDB {tmdbRating.toFixed(1)}/10
                      </span>
                    </>
                  )}
                </div>

                {/* Bold Contemporary Editorial Display Title */}
                <h2
                  data-testid="stage-active-title"
                  className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold text-[#1A1C22] dark:text-[#F3EEE5] leading-[1.05] tracking-[-0.03em]"
                >
                  {current.title}
                </h2>

                {tagline && (
                  <p
                    className="text-xs sm:text-sm font-medium italic"
                    style={{ color: palette.accentText }}
                  >
                    <span className="dark:text-[#D9B779]">“{tagline}”</span>
                  </p>
                )}

                {/* Unboxed Metadata Line */}
                {metaParts.length > 0 && (
                  <p className="text-xs sm:text-sm font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    {metaParts.join(' · ')}
                  </p>
                )}

                {current.description && (
                  <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC] line-clamp-2 max-w-xl leading-relaxed">
                    {current.description}
                  </p>
                )}

                {/* Primary + Secondary CTAs */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                  <MagneticButton
                    type="button"
                    maxPull={7}
                    data-testid="stage-view-showtimes-btn"
                    data-cursor-label="Book"
                    data-cursor-color="#FF6B61"
                    onClick={(e) => {
                      emitCinemaParticleBurst({
                        kind: 'ticket',
                        color: '#FF6B61',
                        x: e.clientX,
                        y: e.clientY,
                      });
                      emitParticleDisintegration({
                        element: stageArtworkRef.current ?? e.currentTarget,
                        colors: [localArtAccent.accent, '#D9B779', '#FF6B61'],
                        count: 22,
                      });
                      onSelectMovie(current);
                    }}
                    className="cinema-btn cinema-cta-sweep min-h-[44px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
                  >
                    <span>Book tickets</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </MagneticButton>

                  <button
                    type="button"
                    data-cursor-label={hasTrailer ? 'Watch trailer' : 'View film'}
                    data-cursor-color={localArtAccent.accent}
                    onClick={() => onSelectMovie(current)}
                    className="group cinema-btn min-h-[44px] px-4 rounded-xl bg-[#F6F4EF] dark:bg-[#2A2F38] border border-[#E2DFD7] dark:border-[#3A4150] hover:border-[#D9B779]/65 text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-2"
                  >
                    {hasTrailer ? (
                      <Play className="w-3.5 h-3.5 fill-current text-[#D9B779] cinema-icon-react" aria-hidden="true" />
                    ) : (
                      <Film className="w-3.5 h-3.5 text-[#D9B779] cinema-icon-react" aria-hidden="true" />
                    )}
                    <span>{hasTrailer ? 'Trailer & details' : 'Film details'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavouriteMovie(current)}
                    aria-label={
                      isFav
                        ? `Remove ${current.title} from watchlist`
                        : `Save ${current.title} to watchlist`
                    }
                    className="group cinema-btn min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#FF6B61]/60 text-sm font-medium text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5"
                  >
                    <Heart
                      className={`w-4 h-4 cinema-icon-react ${
                        isFav ? 'fill-[#FF6B61] text-[#FF6B61]' : 'text-[#727786] dark:text-[#B1B4BC]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{isFav ? 'Saved' : 'Watchlist'}</span>
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Dynamic Interactive Artwork Stage */}
          <div
            className={`lg:col-span-6 ${
              composition === 'framed-gallery' ? 'lg:order-1' : 'lg:order-2'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                ref={stageArtworkRef}
                key={`stage-art-${current.districtMovieId}`}
                initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
                transition={{ duration: reduced ? 0.08 : 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="relative"
              >
                {/* Subtle Local Movie-Artwork Editorial Frame Mat */}
                <div
                  aria-hidden="true"
                  className="hidden sm:block absolute -inset-2 rounded-[22px] opacity-80 dark:opacity-50 transition-transform duration-300 ease-out"
                  style={{
                    background:
                      composition === 'editorial-duo'
                        ? `linear-gradient(135deg, ${localArtAccent.accent}66 0%, rgba(217,183,121,0.38) 100%)`
                        : `linear-gradient(135deg, ${localArtAccent.softSurface} 0%, rgba(217,183,121,0.16) 100%)`,
                    transform: `translate3d(${artworkOffsetX * 0.4}px, ${artworkOffsetY * 0.4}px, 0)`,
                  }}
                />

                {/* Main Widescreen Artwork Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    emitParticleDisintegration({
                      element: e.currentTarget,
                      colors: [localArtAccent.accent, '#D9B779', palette.secondary],
                      count: 22,
                    });
                    onSelectMovie(current);
                  }}
                  data-cursor-lens="artwork"
                  data-cursor-label="View film"
                  data-cursor-color={localArtAccent.accent}
                  aria-label={`Open ${current.title} details and showtimes`}
                  className="group relative block w-full aspect-[16/10] sm:aspect-[16/9] rounded-[18px] overflow-hidden bg-[#1C1F25] border border-black/10 dark:border-white/15 shadow-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61]"
                  style={{
                    transform: `translate3d(${artworkOffsetX}px, ${artworkOffsetY}px, 0)`,
                    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    borderColor: localArtAccent.borderGlow,
                  }}
                >
                  <div ref={parallaxArtRef} className="w-full h-full will-change-transform">
                  {heroArt.treatment === 'landscape' && heroArt.imageUrl ? (
                    <img
                      key={`hero-landscape-${current.districtMovieId}-${heroArt.imageUrl}`}
                      src={heroArt.imageUrl}
                      alt={current.title}
                      referrerPolicy="no-referrer"
                      onError={() => markUrlFailed(heroArt.imageUrl)}
                      className={`w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.04] ${
                        reduced ? '' : 'cinema-ken-burns'
                      }`}
                    />
                  ) : heroArt.treatment === 'poster-adapted' && heroArt.imageUrl ? (
                    /* Same-movie poster-adapted composition: blurred ambient layer + crisp unstretched poster */
                    <div
                      key={`hero-poster-adapted-${current.districtMovieId}-${heroArt.imageUrl}`}
                      className="relative w-full h-full overflow-hidden flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, #17181C 0%, ${palette.accent}33 100%)`,
                      }}
                    >
                      <img
                        src={heroArt.imageUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        onError={() => markUrlFailed(heroArt.imageUrl)}
                        className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-xl opacity-45"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#15171C]/78 via-[#15171C]/25 to-[#15171C]/45"
                      />
                      <div className="relative z-10 h-[86%] aspect-[2/3] rounded-xl overflow-hidden border border-white/25 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.75)] transition-transform duration-500 ease-out group-hover:scale-[1.03]">
                        <PosterImage
                          src={heroArt.imageUrl}
                          alt={current.title}
                          title={current.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  ) : (
                    /* Neutral CineScope branded fallback (never substitutes another movie's artwork) */
                    <div
                      key={`hero-neutral-${current.districtMovieId}`}
                      className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center"
                      style={{
                        background: `linear-gradient(135deg, #15171C 0%, #242831 55%, ${palette.accent}55 100%)`,
                      }}
                    >
                      <Film className="w-9 h-9 text-white/75" aria-hidden="true" />
                      <span className="font-display text-xl font-bold text-[#F3EEE5] line-clamp-2 max-w-xs">
                        {current.title}
                      </span>
                    </div>
                  )}
                  </div>

                  {/* Subtle Bottom Legibility Scrim */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111318]/82 via-[#111318]/10 to-transparent"
                  />

                  {/* Clean Bottom Bar Inside Artwork — Zero Overlapping Floating Poster Collision */}
                  <div className="pointer-events-none absolute bottom-3.5 left-4 right-4 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#D5D1C8]/90 truncate">
                      {current.languages.slice(0, 2).join(' · ') || 'Now Playing'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111318]/82 border border-white/15 text-[11px] font-semibold text-[#F3EEE5] group-hover:translate-x-0.5 transition-transform shrink-0">
                      <span>Explore film</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Interactive Carousel Strip & Controls */}
        {count > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3.5 border-t border-[#E2DFD7] dark:border-[#333946]">
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
              role="tablist"
              aria-label="Featured movies"
            >
              {featured.map((m, idx) => {
                const active = idx === safeIndex;
                const itemPalette = getMovieAccentPalette(m);
                return (
                  <button
                    key={m.districtMovieId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Feature ${m.title}`}
                    data-testid={`stage-dot-${idx}`}
                    onClick={(e) => {
                      if (!active) {
                        emitCinemaParticleBurst({
                          kind: 'star',
                          color: itemPalette.accent,
                          x: e.clientX,
                          y: e.clientY,
                        });
                      }
                      goTo(idx);
                    }}
                    className={`relative h-2 rounded-full overflow-hidden transition-all duration-300 ${
                      active
                        ? 'w-11 bg-[#D4D6DC]/60 dark:bg-[#3A4150]'
                        : 'w-2.5 bg-[#D4D6DC] dark:bg-[#3A4150] hover:bg-[#858B96]'
                    }`}
                  >
                    {active && (
                      <span
                        key={`progress-${safeIndex}-${paused ? 'paused' : 'run'}`}
                        aria-hidden="true"
                        className={`block h-full w-full rounded-full ${
                          !paused && !reduced ? 'cinema-progress-fill' : ''
                        }`}
                        style={
                          {
                            backgroundColor: itemPalette.accent,
                            '--progress-dur': `${AUTOPLAY_MS}ms`,
                          } as React.CSSProperties
                        }
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <span
                data-testid="stage-reel-counter"
                className="font-mono text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC] tabular-nums mr-1"
              >
                0{safeIndex + 1} / 0{count}
              </span>
              <button
                type="button"
                data-testid="stage-prev-btn"
                onClick={(e) => {
                  emitCinemaParticleBurst({ kind: 'clapper', color: localArtAccent.accent, x: e.clientX, y: e.clientY });
                  goPrev();
                }}
                aria-label="Previous featured movie"
                className="cinema-btn w-9 h-9 rounded-xl bg-[#F6F4EF] dark:bg-[#2A2F38] border border-[#E2DFD7] dark:border-[#3A4150] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#D9B779]/65 flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="stage-next-btn"
                onClick={(e) => {
                  emitCinemaParticleBurst({ kind: 'filmstrip', color: localArtAccent.accent, x: e.clientX, y: e.clientY });
                  goNext();
                }}
                aria-label="Next featured movie"
                className="cinema-btn w-9 h-9 rounded-xl bg-[#F6F4EF] dark:bg-[#2A2F38] border border-[#E2DFD7] dark:border-[#3A4150] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#D9B779]/65 flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
