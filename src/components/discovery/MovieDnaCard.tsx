import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Info, Sparkles } from 'lucide-react';
import type { DistrictMovie } from '../../server/districtMcp/types';
import type { TmdbEnrichmentResult } from '../../server/tmdbEnrichment';
import {
  compareMovieDNA,
  computeMovieDNA,
  findSimilarMoviesByDNA,
  type MovieDnaAttribute,
  type MovieDnaProfile,
} from '../../engine/movieIntelligence';

type MovieDnaKey = MovieDnaAttribute['key'];
import { PosterImage } from '../common/CineScopeLogo';
import { FloatingCinemaMotifs } from '../interaction/FloatingCinemaMotifs';
import { AnimatedCounter } from '../motion/CinemaMotion';

interface MovieDnaCardProps {
  movie: DistrictMovie;
  tmdb?: TmdbEnrichmentResult | null;
  compareCandidates?: DistrictMovie[];
  onSelectSimilarMovie?: (movie: DistrictMovie) => void;
  allowComparison?: boolean;
}

const DIMENSION_COLORS: Record<MovieDnaKey, string> = {
  emotionalIntensity: '#E28A84',
  suspense: '#8295D8',
  pacing: '#71B8A4',
  narrativeComplexity: '#65B995',
  visualSpectacle: '#D9B779',
  comedy: '#E5B36B',
  actionIntensity: '#FF6B61',
  atmosphere: '#8295D8',
};

function buildRadarPolygon(
  scores: Array<number | null>,
  cx: number,
  cy: number,
  radius: number,
): string {
  const n = scores.length;
  return scores
    .map((score, i) => {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      const numeric = typeof score === 'number' ? score : 0;
      const r = (Math.max(4, Math.min(100, numeric)) / 100) * radius;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function confidenceLabel(confidence: MovieDnaProfile['confidence']): string {
  switch (confidence) {
    case 'HIGH':
      return 'High confidence';
    case 'MODERATE':
      return 'Moderate confidence';
    case 'LOW':
      return 'Limited metadata';
    case 'INSUFFICIENT':
      return 'Insufficient metadata';
  }
}

export const MovieDnaCard: React.FC<MovieDnaCardProps> = ({
  movie,
  tmdb,
  compareCandidates = [],
  onSelectSimilarMovie,
  allowComparison = true,
}) => {
  const reduced = useReducedMotion();
  const [compareMovieId, setCompareMovieId] = useState<string>('');
  const [selectedDimKey, setSelectedDimKey] = useState<MovieDnaKey | null>(null);

  const primaryProfile: MovieDnaProfile = useMemo(
    () => computeMovieDNA(movie, tmdb),
    [movie, tmdb],
  );

  const otherMovies = useMemo(
    () => compareCandidates.filter((c) => c.districtMovieId !== movie.districtMovieId),
    [compareCandidates, movie.districtMovieId],
  );

  const compareTarget = useMemo(
    () => otherMovies.find((m) => m.districtMovieId === compareMovieId) ?? null,
    [otherMovies, compareMovieId],
  );

  const secondaryProfile = useMemo(
    () => (compareTarget ? computeMovieDNA(compareTarget) : null),
    [compareTarget],
  );

  const comparison = useMemo(
    () => (secondaryProfile ? compareMovieDNA(primaryProfile, secondaryProfile) : null),
    [primaryProfile, secondaryProfile],
  );

  const similarMovies = useMemo(
    () =>
      primaryProfile.available && otherMovies.length > 0
        ? findSimilarMoviesByDNA(movie, otherMovies, undefined, 3)
        : [],
    [movie, otherMovies, primaryProfile.available],
  );

  const attrs = primaryProfile.attributes;
  const activeAttr = useMemo(() => {
    if (!primaryProfile.available || attrs.length === 0) return null;
    if (selectedDimKey) {
      const found = attrs.find((a) => a.key === selectedDimKey);
      if (found) return found;
    }
    // Default to highest-scoring dimension
    return [...attrs].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0] ?? attrs[0];
  }, [attrs, selectedDimKey, primaryProfile.available]);

  const activeAttrColor = activeAttr ? DIMENSION_COLORS[activeAttr.key] : '#FF6B61';
  const activeCmpAttr =
    activeAttr && secondaryProfile
      ? secondaryProfile.attributes.find((a) => a.key === activeAttr.key) ?? null
      : null;

  const cx = 148;
  const cy = 148;
  const maxR = 96;
  const primaryPoints = primaryProfile.available
    ? buildRadarPolygon(
        attrs.map((a) => a.score),
        cx,
        cy,
        maxR,
      )
    : null;
  const secondaryPoints =
    secondaryProfile && secondaryProfile.available
      ? buildRadarPolygon(
          secondaryProfile.attributes.map((a) => a.score),
          cx,
          cy,
          maxR,
        )
      : null;

  const verifiedFactsList = [
    primaryProfile.verifiedFacts.genres.length > 0
      ? primaryProfile.verifiedFacts.genres.join(', ')
      : null,
    primaryProfile.verifiedFacts.languages.length > 0
      ? primaryProfile.verifiedFacts.languages.join(', ')
      : null,
    primaryProfile.verifiedFacts.durationText,
    primaryProfile.verifiedFacts.certification,
    primaryProfile.verifiedFacts.tmdbRating !== null
      ? `TMDB ${primaryProfile.verifiedFacts.tmdbRating.toFixed(1)}/10`
      : null,
    primaryProfile.verifiedFacts.imaxVerified ? 'IMAX verified' : null,
  ].filter(Boolean);

  return (
    <section
      data-testid="movie-dna-card"
      className="relative overflow-hidden rounded-[26px] bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 sm:p-7 space-y-6 shadow-[0_14px_40px_-28px_rgba(0,0,0,0.45)]"
    >
      {/* Coral-Champagne-Teal Signature DNA Top Bar */}
      <span
        aria-hidden="true"
        className="absolute top-0 left-0 right-0 h-1.5"
        style={{
          background: 'linear-gradient(90deg, #FF6B61 0%, #D9B779 50%, #71B8A4 100%)',
        }}
      />

      {/* Subtle Ambient DNA Tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75 dark:opacity-30"
        style={{
          background:
            'radial-gradient(circle at 8% 12%, rgba(255, 107, 97, 0.14) 0%, transparent 45%), radial-gradient(circle at 92% 88%, rgba(113, 184, 164, 0.14) 0%, transparent 45%)',
        }}
      />

      <FloatingCinemaMotifs variant="dna" accentColor="#D9B779" secondaryColor="#71B8A4" />

      {/* Header with Movie Poster Thumbnail + Confidence Indicator */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 pt-1">
        <div className="flex items-start gap-4 max-w-2xl">
          {movie.posterUrl && (
            <div className="hidden sm:block w-14 aspect-[2/3] rounded-xl overflow-hidden bg-[#ECE9E1] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] shrink-0 shadow-sm">
              <PosterImage
                src={movie.posterUrl}
                alt={movie.title}
                title={movie.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C9382F] dark:text-[#D9B779]">
              <Sparkles className="w-3.5 h-3.5 text-[#FF6B61]" aria-hidden="true" />
              <span>Movie DNA · Film Personality Profile</span>
            </div>
            <h3 className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-[#1A1C22] dark:text-[#F3EEE5]">
              {movie.title}
            </h3>
            <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
              {primaryProfile.summary}
            </p>
          </div>
        </div>

        <span className="px-3 py-1 rounded-xl bg-[#D9B779]/14 dark:bg-[#D9B779]/15 border border-[#D9B779]/35 text-xs font-mono font-semibold text-[#8C6726] dark:text-[#D9B779]">
          {confidenceLabel(primaryProfile.confidence)}
        </span>
      </div>

      {/* Verified Facts Separation Bar */}
      {verifiedFactsList.length > 0 && (
        <div className="relative z-10 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs pb-4 border-b border-[#E2DFD7] dark:border-[#333946]">
          <span className="font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">Verified facts:</span>
          <span className="text-[#4D515E] dark:text-[#B1B4BC]">
            {verifiedFactsList.join(' · ')}
          </span>
        </div>
      )}

      {/* Honest Insufficient-Data State */}
      {!primaryProfile.available ? (
        <div
          data-testid="movie-dna-unavailable"
          className="relative z-10 rounded-2xl p-5 bg-[#F7F6F2] dark:bg-[#212636] border border-[#E8E8E5] dark:border-[#2B3144] space-y-1.5"
        >
          <p className="text-sm font-semibold text-[#17181C] dark:text-[#F6F7FA]">
            Movie DNA profile not yet available
          </p>
          <p className="text-xs text-[#5E6272] dark:text-[#A3A8BA] leading-relaxed">
            This listing does not yet include verified genre or synopsis metadata, so CineScope does
            not fabricate personality scores.
          </p>
        </div>
      ) : (
        <>
          {/* Interactive Comparison Bar */}
          {allowComparison && otherMovies.length > 0 && (
            <div className="relative z-10 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#5E6272] dark:text-[#A3A8BA]">
                Compare DNA with:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {otherMovies.slice(0, 5).map((cand) => {
                  const active = cand.districtMovieId === compareMovieId;
                  return (
                    <button
                      key={cand.districtMovieId}
                      type="button"
                      data-cursor-label="Compare"
                      data-cursor-color="#42C7B7"
                      onClick={() => setCompareMovieId(active ? '' : cand.districtMovieId)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                        active
                          ? 'bg-[#157A6E] border-[#157A6E] text-white shadow-sm'
                          : 'bg-[#F7F6F2] dark:bg-[#212636] border-[#E8E8E5] dark:border-[#2B3144] text-[#434756] dark:text-[#C5CADB] hover:border-[#42C7B7]'
                      }`}
                    >
                      {cand.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Interactive Radar + Active Dimension Inspector */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-8 items-start">
            <div className="mx-auto w-full max-w-[310px] space-y-4">
              <svg
                viewBox="0 0 296 296"
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label={`Movie DNA 8-axis radar profile for ${movie.title}`}
              >
                {[25, 50, 75, 100].map((level) => (
                  <polygon
                    key={level}
                    points={buildRadarPolygon(
                      attrs.map(() => level),
                      cx,
                      cy,
                      maxR,
                    )}
                    fill="none"
                    stroke="currentColor"
                    className="text-[#E8E8E5] dark:text-[#2B3144]"
                    strokeWidth="1"
                  />
                ))}

                {attrs.map((attr, i) => {
                  const angle = (Math.PI * 2 * i) / attrs.length - Math.PI / 2;
                  const x2 = cx + Math.cos(angle) * maxR;
                  const y2 = cy + Math.sin(angle) * maxR;
                  const lx = cx + Math.cos(angle) * (maxR + 24);
                  const ly = cy + Math.sin(angle) * (maxR + 24);
                  const isSelected = activeAttr?.key === attr.key;
                  const dimColor = DIMENSION_COLORS[attr.key];

                  return (
                    <g
                      key={attr.key}
                      onMouseEnter={() => setSelectedDimKey(attr.key)}
                      onClick={() => setSelectedDimKey(attr.key)}
                      className="cursor-pointer"
                    >
                      <line
                        x1={cx}
                        y1={cy}
                        x2={x2}
                        y2={y2}
                        stroke={isSelected ? dimColor : 'currentColor'}
                        className={isSelected ? '' : 'text-[#E8E8E5] dark:text-[#2B3144]'}
                        strokeWidth={isSelected ? '2' : '1'}
                      />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill={isSelected ? dimColor : undefined}
                        className={`text-[9.5px] font-mono transition-colors ${
                          isSelected
                            ? 'font-bold'
                            : 'fill-[#5E6272] dark:fill-[#A3A8BA] hover:fill-[#17181C] dark:hover:fill-[#F3EEE5]'
                        }`}
                      >
                        {attr.shortLabel}
                      </text>
                    </g>
                  );
                })}

                {secondaryPoints && (
                  <motion.polygon
                    key={`sec-${compareMovieId}`}
                    points={secondaryPoints}
                    initial={reduced ? undefined : { opacity: 0, scale: 0.88 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: `${cx}px ${cy}px` }}
                    fill="rgba(113, 184, 164, 0.24)"
                    stroke="#71B8A4"
                    strokeWidth="2"
                  />
                )}

                {primaryPoints && (
                  <motion.polygon
                    key={`pri-${movie.districtMovieId}`}
                    points={primaryPoints}
                    initial={reduced ? undefined : { opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: `${cx}px ${cy}px` }}
                    fill="rgba(255, 107, 97, 0.22)"
                    stroke="#FF6B61"
                    strokeWidth="2.2"
                  />
                )}

                {/* Interactive Score Vertices */}
                {attrs.map((attr, i) => {
                  const angle = (Math.PI * 2 * i) / attrs.length - Math.PI / 2;
                  const r = (Math.max(4, Math.min(100, attr.score ?? 0)) / 100) * maxR;
                  const px = cx + Math.cos(angle) * r;
                  const py = cy + Math.sin(angle) * r;
                  const isSelected = activeAttr?.key === attr.key;
                  const dimColor = DIMENSION_COLORS[attr.key];
                  return (
                    <g
                      key={`pt-${attr.key}`}
                      onMouseEnter={() => setSelectedDimKey(attr.key)}
                      onClick={() => setSelectedDimKey(attr.key)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          cx={px}
                          cy={py}
                          r={10}
                          fill={dimColor}
                          opacity={0.22}
                        />
                      )}
                      <circle
                        cx={px}
                        cy={py}
                        r={isSelected ? 5.8 : 3.8}
                        fill={isSelected ? dimColor : '#FF6B61'}
                        stroke="#F3EEE5"
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Selected Dimension Live Insight Card */}
              {activeAttr && (
                <div
                  data-testid="movie-dna-active-dimension"
                  className="p-3.5 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-bold inline-flex items-center gap-1.5"
                      style={{ color: activeAttrColor }}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: activeAttrColor }}
                        aria-hidden="true"
                      />
                      <span>{activeAttr.label}</span>
                    </span>
                    <span className="font-mono text-xs font-bold text-[#17181C] dark:text-[#F6F7FA] tabular-nums">
                      {activeAttr.score !== null ? (
                        <AnimatedCounter value={activeAttr.score} suffix="/100" />
                      ) : (
                        '—/100'
                      )}{' '}
                      · {activeAttr.bandLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#434756] dark:text-[#C5CADB] leading-relaxed">
                    {activeAttr.evidence}
                  </p>
                  {activeCmpAttr && compareTarget && (
                    <p className="text-[11px] font-medium text-[#157A6E] dark:text-[#71B8A4]">
                      {compareTarget.title}: {activeCmpAttr.score ?? '—'}/100 ({activeCmpAttr.bandLabel})
                    </p>
                  )}
                </div>
              )}

              {comparison && compareTarget && (
                <div className="p-3.5 rounded-2xl bg-[#71B8A4]/12 border border-[#71B8A4]/35 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#17181C] dark:text-[#F6F7FA] truncate">
                      vs <strong>{compareTarget.title}</strong>
                    </span>
                    <span className="font-mono font-bold text-[#1E6E5B] dark:text-[#71B8A4] tabular-nums shrink-0">
                      {comparison.comparable && comparison.similarityPercent !== null ? (
                        <AnimatedCounter
                          value={comparison.similarityPercent}
                          prefix={comparison.isApproximate ? '~' : ''}
                          suffix="% match"
                        />
                      ) : (
                        'N/A'
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#434756] dark:text-[#C5CADB] leading-snug">
                    {comparison.explanation}
                  </p>
                </div>
              )}
            </div>

            {/* Interactive Clickable 8-Dimension Breakdown */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-medium text-[#5E6272] dark:text-[#A3A8BA]">
                Hover or click any dimension to inspect its axis &amp; evidence:
              </p>
              {attrs.map((attr, idx) => {
                const cmpAttr = secondaryProfile?.attributes.find((a) => a.key === attr.key);
                const scoreVal = attr.score ?? 0;
                const cmpVal = cmpAttr?.score ?? null;
                const isSelected = activeAttr?.key === attr.key;
                const dimColor = DIMENSION_COLORS[attr.key];

                return (
                  <button
                    key={attr.key}
                    type="button"
                    onMouseEnter={() => setSelectedDimKey(attr.key)}
                    onClick={() => setSelectedDimKey(attr.key)}
                    data-testid={`dna-dimension-${attr.key}`}
                    aria-pressed={isSelected}
                    className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-all space-y-1.5 ${
                      isSelected
                        ? 'bg-[#F6F4EF] dark:bg-[#1C1F25] border-[#D9B779]/60 shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-[#F6F4EF]/70 dark:hover:bg-[#1C1F25]/70'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                        <span className="font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                          {attr.label}
                        </span>
                        <span
                          className="text-[11px] font-medium"
                          style={{ color: dimColor }}
                        >
                          {attr.bandLabel}
                        </span>
                      </div>
                      <div className="font-mono text-xs tabular-nums shrink-0 flex items-center gap-1.5">
                        <span className="text-[#1A1C22] dark:text-[#F3EEE5] font-bold">
                          {attr.score !== null ? attr.score : '—'}
                        </span>
                        {cmpVal !== null && (
                          <span className="text-[#1E6E5B] dark:text-[#71B8A4] font-semibold">
                            / {cmpVal}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-[#ECE9E1] dark:bg-[#2A2F38] overflow-hidden relative">
                      <motion.div
                        key={`bar-${movie.districtMovieId}-${attr.key}`}
                        initial={reduced ? false : { scaleX: 0 }}
                        animate={{ scaleX: scoreVal / 100 }}
                        transition={{
                          duration: reduced ? 0.01 : 0.44,
                          delay: reduced ? 0 : idx * 0.035,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="h-full w-full rounded-full origin-left"
                        style={{
                          backgroundColor: dimColor,
                        }}
                      />
                      {cmpVal !== null && (
                        <motion.div
                          initial={reduced ? false : { opacity: 0 }}
                          animate={{ opacity: 1, left: `calc(${cmpVal}% - 3px)` }}
                          transition={{ duration: 0.3 }}
                          className="absolute top-0 bottom-0 w-1.5 rounded-full bg-[#71B8A4] ring-1 ring-white"
                        />
                      )}
                    </div>

                    <p className="text-[11px] text-[#4D515E] dark:text-[#B1B4BC] line-clamp-1">
                      {attr.evidence}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Similar Live Films by Calibrated DNA */}
          {similarMovies.length > 0 && onSelectSimilarMovie && (
            <div className="relative z-10 pt-5 border-t border-[#E2DFD7] dark:border-[#333946] space-y-3">
              <p className="text-xs font-semibold text-[#4D515E] dark:text-[#B1B4BC]">
                Similar films playing now
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {similarMovies.map((sim) => (
                  <button
                    key={sim.movie.districtMovieId}
                    type="button"
                    onClick={() => onSelectSimilarMovie(sim.movie)}
                    data-cursor-label="View film"
                    data-cursor-color="#D9B779"
                    style={{ '--movie-card-accent': '#D9B779' } as React.CSSProperties}
                    className="cinema-card-hover group p-3.5 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#D9B779]/60 text-left space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1A1C22] dark:text-[#F3EEE5] truncate group-hover:text-[#FF6B61] transition-colors">
                        {sim.movie.title}
                      </span>
                      <span className="text-xs font-mono font-bold text-[#D9B779] tabular-nums shrink-0 inline-flex items-center gap-0.5">
                        {sim.isApproximate ? '~' : ''}
                        {sim.similarityPercent}%
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] line-clamp-2 leading-snug">
                      {sim.explanation}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Honest Methodology Disclosure */}
      <p className="relative z-10 text-xs text-[#727786] dark:text-[#858B96] flex items-start gap-2 pt-1">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#D9B779]" aria-hidden="true" />
        <span>{primaryProfile.disclosureNote}</span>
      </p>
    </section>
  );
};
