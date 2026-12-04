import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Languages, Sparkles } from 'lucide-react';
import type { DistrictMovie } from '../../server/districtMcp/types';
import type { TmdbEnrichmentResult } from '../../server/tmdbEnrichment';
import { fetchTmdbEnrichment } from '../../services/providers';
import {
  classifyMoviesForIndustry,
  getAvailableIndustries,
  type ClassifiedIndustryMovie,
  type IndustryId,
} from '../../engine/industryClassification';
import { getMovieAccentPalette } from '../../utils/moviePalette';
import { computePosterTilt } from '../../utils/cinemaMotionEngine';
import { PosterImage } from '../common/CineScopeLogo';
import { emitCinemaParticleBurst } from '../interaction/CinemaCursor';
import { emitParticleDisintegration } from '../interaction/CinemaDisintegrationCanvas';

interface CinemaCollectionRailProps {
  city: string;
  movies: DistrictMovie[];
  onSelectMovie: (movie: DistrictMovie) => void;
}

interface HorizontalPosterCarouselProps {
  testId: string;
  ariaLabel: string;
  items: ClassifiedIndustryMovie[];
  accent: string;
  badgeMode: 'original' | 'dubbed' | 'all' | 'unverified';
  showOriginalLanguageInMeta: boolean;
  onSelectMovie: (movie: DistrictMovie) => void;
}

/**
 * Reusable smooth horizontal poster reel with independent arrow controls and scroll progress bar.
 * Maintains identical poster proportions across desktop, tablet, and mobile viewports.
 */
const HorizontalPosterCarousel: React.FC<HorizontalPosterCarouselProps> = ({
  testId,
  ariaLabel,
  items,
  accent,
  badgeMode,
  showOriginalLanguageInMeta,
  onSelectMovie,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const syncScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(maxScroll - el.scrollLeft > 8);
    setScrollProgress(maxScroll > 0 ? Math.min(1, el.scrollLeft / maxScroll) : 1);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ left: 0, behavior: 'auto' });
    syncScrollState();
  }, [items.length, testId, syncScrollState]);

  useEffect(() => {
    syncScrollState();
    window.addEventListener('resize', syncScrollState, { passive: true });
    return () => window.removeEventListener('resize', syncScrollState);
  }, [syncScrollState]);

  const scrollByCards = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <div className="space-y-2.5" data-testid={testId}>
      <div className="relative group/carousel">
        {/* Desktop Floating Edge Arrows (smoothly fade in when scrollable) */}
        {canScrollLeft && (
          <button
            type="button"
            data-testid={`${testId}-prev`}
            onClick={() => scrollByCards(-1)}
            aria-label={`Scroll ${ariaLabel} left`}
            className="hidden sm:flex absolute left-1.5 top-[38%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[#111319]/92 border border-white/18 text-[#F5F1E9] hover:border-[#D9B779] hover:text-[#D9B779] shadow-lg items-center justify-center transition-all"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {canScrollRight && (
          <button
            type="button"
            data-testid={`${testId}-next`}
            onClick={() => scrollByCards(1)}
            aria-label={`Scroll ${ariaLabel} right`}
            className="hidden sm:flex absolute right-1.5 top-[38%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[#111319]/92 border border-white/18 text-[#F5F1E9] hover:border-[#D9B779] hover:text-[#D9B779] shadow-lg items-center justify-center transition-all"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {/* Horizontal Poster Track */}
        <div
          ref={scrollerRef}
          onScroll={syncScrollState}
          role="list"
          aria-label={ariaLabel}
          className="flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-none pb-2 pt-1 -mx-1 px-1 scroll-smooth"
        >
          {items.map((entry) => {
            const { movie, classification, originalLanguage, dubbedIntoLanguages } = entry;
            const palette = getMovieAccentPalette(movie);
            const showOriginalBadge =
              badgeMode === 'original' && classification === 'ORIGINAL';
            const showDubbedBadge =
              badgeMode === 'dubbed' && classification === 'DUBBED';

            // Build clean metadata line preserving original language & genre
            const genreLabel = movie.genres[0] ?? null;
            let metaLine = '';
            if (showDubbedBadge) {
              const parts: string[] = [];
              if (originalLanguage) parts.push(`Original: ${originalLanguage}`);
              if (genreLabel) parts.push(genreLabel);
              metaLine = parts.join(' · ');
            } else if (showOriginalLanguageInMeta && originalLanguage) {
              metaLine = [originalLanguage, genreLabel].filter(Boolean).join(' · ');
            } else if (badgeMode === 'unverified') {
              metaLine = [movie.languages[0], genreLabel].filter(Boolean).join(' · ');
            } else {
              metaLine = [originalLanguage ?? movie.languages[0], genreLabel]
                .filter(Boolean)
                .join(' · ');
            }

            return (
              <article
                key={`${testId}-${movie.districtMovieId}`}
                role="listitem"
                data-testid={`industry-movie-card-${movie.districtMovieId}`}
                data-movie-classification={classification}
                data-original-language={originalLanguage ?? 'unknown'}
                className="group w-[154px] sm:w-[174px] shrink-0 snap-start flex flex-col gap-2"
              >
                <div
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
                    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
                    const t = computePosterTilt(nx, ny, 4.2);
                    e.currentTarget.style.setProperty('--tilt-x', `${t.rotateX}deg`);
                    e.currentTarget.style.setProperty('--tilt-y', `${t.rotateY}deg`);
                    e.currentTarget.style.setProperty('--glare-x', `${t.glareX}%`);
                    e.currentTarget.style.setProperty('--glare-y', `${t.glareY}%`);
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.setProperty('--tilt-x', '0deg');
                    e.currentTarget.style.setProperty('--tilt-y', '0deg');
                  }}
                  style={{ '--movie-card-accent': palette.accent } as React.CSSProperties}
                  className="cinema-poster-tilt relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#ECE9E1] dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.09] shadow-sm"
                >
                  <button
                    type="button"
                    data-cursor-lens="artwork"
                    data-cursor-label="View film"
                    data-cursor-color={palette.accent}
                    aria-label={`Open ${movie.title} showtimes`}
                    onClick={(e) => {
                      emitCinemaParticleBurst({
                        kind: 'filmstrip',
                        color: palette.accent,
                        x: e.clientX,
                        y: e.clientY,
                      });
                      emitParticleDisintegration({
                        element: e.currentTarget,
                        colors: [palette.accent, '#D9B779', palette.secondary],
                        count: 18,
                      });
                      onSelectMovie(movie);
                    }}
                    className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9B779]"
                  >
                    <PosterImage
                      src={movie.posterUrl || ''}
                      alt={movie.title}
                      title={movie.title}
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                    />
                    <span aria-hidden="true" className="cinema-poster-glare" />

                    {/* Subtle top scrim for crisp badge legibility without obscuring artwork */}
                    {(showOriginalBadge || showDubbedBadge) && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#0B0C10]/65 via-[#0B0C10]/20 to-transparent"
                      />
                    )}
                  </button>

                  {/* Subtle, Visible ORIGINAL Indicator */}
                  {showOriginalBadge && (
                    <span
                      data-testid={`original-badge-${movie.districtMovieId}`}
                      className="pointer-events-none absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-[#111319]/86 border border-white/22 text-[9.5px] font-mono font-semibold uppercase tracking-[0.14em] text-[#F5F1E9] shadow-sm"
                    >
                      ORIGINAL
                    </span>
                  )}

                  {/* Noticeable, Refined Champagne-Gold / Amber DUBBED Badge */}
                  {showDubbedBadge && (
                    <span
                      data-testid={`dubbed-badge-${movie.districtMovieId}`}
                      className="pointer-events-none absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#E5C16C] to-[#C89B3C] border border-[#F5E2AC]/60 text-[9.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-[#111318] shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                    >
                      DUBBED
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 px-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    className="text-left w-full flex items-center justify-between gap-1 group-hover:text-[#D9B779] transition-colors"
                  >
                    <span className="text-xs sm:text-[13px] font-semibold text-[#1A1C22] dark:text-[#F3EEE5] group-hover:text-[#D9B779] truncate">
                      {movie.title}
                    </span>
                    <ArrowUpRight
                      className="w-3 h-3 shrink-0 opacity-0 group-hover:opacity-100 text-[#D9B779] transition-opacity"
                      aria-hidden="true"
                    />
                  </button>
                  {metaLine && (
                    <p
                      data-testid={`industry-movie-meta-${movie.districtMovieId}`}
                      className="text-[11px] text-[#5E6370] dark:text-[#9DA3B2] truncate"
                    >
                      {metaLine}
                    </p>
                  )}
                  {showDubbedBadge && dubbedIntoLanguages.length > 0 && (
                    <p className="text-[10.5px] font-medium text-[#9A7125] dark:text-[#D9B779]/90 truncate">
                      Dubbed in {dubbedIntoLanguages.join(' / ')}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Compact Mobile/Inline Scroll Controls & Subtle Progress Track (only when scrollable) */}
      {(canScrollLeft || canScrollRight) && (
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="h-1 flex-1 rounded-full bg-[#E2DFD7]/70 dark:bg-[#2A2F38] overflow-hidden"
          >
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-out"
              style={{
                width: `${Math.max(18, Math.round(scrollProgress * 100))}%`,
                background: `linear-gradient(90deg, ${accent} 0%, #D9B779 100%)`,
              }}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollByCards(-1)}
              disabled={!canScrollLeft}
              aria-label={`Scroll ${ariaLabel} left`}
              className="cinema-btn w-8 h-8 rounded-lg bg-white dark:bg-[#212530] border border-[#E2DFD7] dark:border-white/[0.1] text-[#1A1C22] dark:text-[#F3EEE5] disabled:opacity-30 hover:border-[#D9B779]/65 flex items-center justify-center"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollByCards(1)}
              disabled={!canScrollRight}
              aria-label={`Scroll ${ariaLabel} right`}
              className="cinema-btn w-8 h-8 rounded-lg bg-white dark:bg-[#212530] border border-[#E2DFD7] dark:border-white/[0.1] text-[#1A1C22] dark:text-[#F3EEE5] disabled:opacity-30 hover:border-[#D9B779]/65 flex items-center justify-center"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Explore by Cinema Industry
 * Strictly separates verified original-language productions from officially dubbed releases
 * using live District theatrical language availability + verified TMDB original_language metadata.
 * Never fabricates dubbed classifications when original-language metadata is unavailable.
 */
export const CinemaCollectionRail: React.FC<CinemaCollectionRailProps> = ({
  city,
  movies,
  onSelectMovie,
}) => {
  const [activeBucketId, setActiveBucketId] = useState<IndustryId>('all_trending');
  const [enrichmentByMovieId, setEnrichmentByMovieId] = useState<
    Record<string, TmdbEnrichmentResult | null>
  >({});
  const [verifyingLanguages, setVerifyingLanguages] = useState(false);
  const requestedIdsRef = useRef<Set<string>>(new Set());

  // Fetch verified original_language metadata from TMDB for loaded live District movies
  // Strictly supplementary: TMDB identifies original production language, while District
  // remains the sole authority for live theatrical availability & localized audio versions.
  useEffect(() => {
    if (movies.length === 0) return;
    const toFetch = movies.filter(
      (m) =>
        m.districtMovieId &&
        !m.originalLanguage &&
        !requestedIdsRef.current.has(m.districtMovieId),
    );
    if (toFetch.length === 0) return;

    let cancelled = false;
    setVerifyingLanguages(true);

    for (const m of toFetch) {
      requestedIdsRef.current.add(m.districtMovieId);
    }

    // Batch fetch up to 4 concurrent enrichment calls to stay responsive and polite
    const runQueue = async () => {
      const concurrency = 4;
      let cursor = 0;

      const worker = async () => {
        while (cursor < toFetch.length && !cancelled) {
          const movie = toFetch[cursor++];
          try {
            const res = await fetchTmdbEnrichment({
              movieId: movie.districtMovieId,
              title: movie.title,
              year: movie.releaseDate,
              languages: movie.languages,
            });
            if (cancelled) return;
            const verified =
              res.matched && (!res.movieId || res.movieId === movie.districtMovieId)
                ? res
                : null;
            setEnrichmentByMovieId((prev) => ({
              ...prev,
              [movie.districtMovieId]: verified,
            }));
          } catch {
            if (cancelled) return;
            setEnrichmentByMovieId((prev) => ({
              ...prev,
              [movie.districtMovieId]: null,
            }));
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, toFetch.length) }, worker));
      if (!cancelled) {
        setVerifyingLanguages(false);
      }
    };

    void runQueue();
    return () => {
      cancelled = true;
    };
  }, [movies]);

  const availableIndustries = useMemo(
    () => getAvailableIndustries(movies, enrichmentByMovieId),
    [movies, enrichmentByMovieId],
  );

  // If city switches and previously chosen tab no longer has live films, fall back cleanly
  const resolvedIndustry =
    availableIndustries.find((b) => b.id === activeBucketId) ?? availableIndustries[0];

  const classified = useMemo(() => {
    if (!resolvedIndustry) return null;
    return classifyMoviesForIndustry(movies, resolvedIndustry.id, enrichmentByMovieId);
  }, [movies, resolvedIndustry, enrichmentByMovieId]);

  if (movies.length < 2 || !resolvedIndustry || !classified) return null;

  const isAllTab = resolvedIndustry.id === 'all_trending';
  const hasOriginals = classified.original.length > 0;
  const hasDubbed = classified.dubbed.length > 0;
  const hasUnverified = classified.unverified.length > 0;

  return (
    <section
      data-testid="cinema-collection-rail"
      data-trail-zone="active"
      aria-label={`Explore by Cinema Industry in ${city}`}
      className="space-y-5"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#9A7125] dark:text-[#D9B779]">
            Curated Cinema Reels · {city}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.025em] text-[#1A1C22] dark:text-[#F3EEE5]">
            Explore by Cinema Industry
          </h2>
        </div>

        {!isAllTab && verifyingLanguages && (
          <span
            data-testid="industry-verifying-status"
            className="text-xs font-medium text-[#5E6370] dark:text-[#9DA3B2] inline-flex items-center gap-1.5"
          >
            <Languages className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
            <span>Verifying original languages…</span>
          </span>
        )}
      </div>

      {/* Industry Filter Tabs */}
      {availableIndustries.length > 1 && (
        <div
          role="tablist"
          aria-label="Filter cinema collection by industry"
          className="flex items-center gap-2 overflow-x-auto md:flex-wrap md:overflow-visible scrollbar-none pb-0.5"
        >
          {availableIndustries.map((bucket) => {
            const active = bucket.id === resolvedIndustry.id;
            return (
              <button
                key={bucket.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`collection-tab-${bucket.id}`}
                onClick={() => setActiveBucketId(bucket.id)}
                className={`cinema-btn min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#1A1C22] dark:bg-[#F3EEE5] text-white dark:text-[#15171C] border-transparent shadow-sm'
                    : 'bg-white dark:bg-[#1E222B] border-[#E2DFD7] dark:border-white/[0.09] text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] hover:border-[#D9B779]/65'
                }`}
              >
                {bucket.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Mode 1: All Playing (unified reel) */}
      {isAllTab ? (
        <HorizontalPosterCarousel
          testId="industry-all-carousel"
          ariaLabel={`All films playing in ${city}`}
          items={classified.original}
          accent={resolvedIndustry.accent}
          badgeMode="all"
          showOriginalLanguageInMeta
          onSelectMovie={onSelectMovie}
        />
      ) : (
        /* Mode 2: Specific Industry — Strictly Separated Original vs. Dubbed Sections */
        <div className="space-y-6" data-testid={`industry-sections-${resolvedIndustry.id}`}>
          {/* SECTION A: ORIGINAL-LANGUAGE MOVIES (Always First) */}
          <div className="space-y-3" data-testid="industry-original-section">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <h3
                  data-testid="industry-original-heading"
                  className="text-sm sm:text-[15px] font-bold tracking-[-0.01em] text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  {resolvedIndustry.originalSectionTitle}
                </h3>
                <span className="font-mono text-[11px] font-medium tabular-nums text-[#727786] dark:text-[#8E95A4]">
                  {classified.original.length}{' '}
                  {classified.original.length === 1 ? 'film' : 'films'}
                </span>
              </div>
              {resolvedIndustry.isCombined && hasOriginals && (
                <span className="text-[11px] text-[#727786] dark:text-[#8E95A4]">
                  Original language preserved per title
                </span>
              )}
            </div>

            {hasOriginals ? (
              <HorizontalPosterCarousel
                testId="industry-original-carousel"
                ariaLabel={resolvedIndustry.originalSectionTitle}
                items={classified.original}
                accent={resolvedIndustry.accent}
                badgeMode="original"
                showOriginalLanguageInMeta
                onSelectMovie={onSelectMovie}
              />
            ) : (
              <div
                data-testid="industry-original-empty"
                className="rounded-2xl px-4 py-3.5 bg-[#F6F4EF] dark:bg-[#181B22] border border-[#E2DFD7] dark:border-white/[0.08] text-xs text-[#4D515E] dark:text-[#9DA3B2]"
              >
                {verifyingLanguages
                  ? `Checking verified original-language metadata for ${resolvedIndustry.shortLabel} listings in ${city}…`
                  : `No verified original-language ${resolvedIndustry.shortLabel} releases are currently scheduled in ${city}.`}
              </div>
            )}
          </div>

          {/* SECTION B: DUBBED MOVIES (Only rendered when verified dubbed titles exist) */}
          {hasDubbed && (
            <div
              className="pt-5 border-t border-[#E2DFD7] dark:border-white/[0.09] space-y-3"
              data-testid="industry-dubbed-section"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Sparkles
                    className="w-3.5 h-3.5 text-[#D9B779] shrink-0"
                    aria-hidden="true"
                  />
                  <h3
                    data-testid="industry-dubbed-heading"
                    className="text-sm sm:text-[15px] font-bold tracking-[-0.01em] text-[#1A1C22] dark:text-[#F3EEE5]"
                  >
                    {resolvedIndustry.dubbedSectionTitle}
                  </h3>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[#9A7125] dark:text-[#D9B779]">
                    {classified.dubbed.length}{' '}
                    {classified.dubbed.length === 1 ? 'film' : 'films'}
                  </span>
                </div>
                <span className="text-[11px] text-[#727786] dark:text-[#8E95A4]">
                  Officially screening in {resolvedIndustry.shortLabel} · Original language noted below
                </span>
              </div>

              <HorizontalPosterCarousel
                testId="industry-dubbed-carousel"
                ariaLabel={resolvedIndustry.dubbedSectionTitle}
                items={classified.dubbed}
                accent="#D9B779"
                badgeMode="dubbed"
                showOriginalLanguageInMeta
                onSelectMovie={onSelectMovie}
              />
            </div>
          )}

          {/* SECTION C: UNVERIFIED METADATA (Never falsely classified as Original or Dubbed) */}
          {hasUnverified && (
            <div
              className="pt-5 border-t border-[#E2DFD7] dark:border-white/[0.09] space-y-3"
              data-testid="industry-unverified-section"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="text-sm font-semibold text-[#4D515E] dark:text-[#C5C9D4]">
                    Also Playing in {resolvedIndustry.shortLabel}
                  </h3>
                  <span className="font-mono text-[11px] tabular-nums text-[#727786] dark:text-[#8E95A4]">
                    {classified.unverified.length}
                  </span>
                </div>
                <span className="text-[11px] text-[#727786] dark:text-[#8E95A4]">
                  {verifyingLanguages
                    ? 'Confirming original production language…'
                    : 'Original production language unverified'}
                </span>
              </div>

              <HorizontalPosterCarousel
                testId="industry-unverified-carousel"
                ariaLabel={`Other films playing in ${resolvedIndustry.shortLabel}`}
                items={classified.unverified}
                accent="#8E95A4"
                badgeMode="unverified"
                showOriginalLanguageInMeta={false}
                onSelectMovie={onSelectMovie}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
};
