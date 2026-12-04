import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Brain,
  Coffee,
  Compass,
  Flame,
  Heart,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';
import type { DistrictMovie } from '../../server/districtMcp/types';
import {
  MOOD_CATALOG,
  matchMoviesToMood,
  type IntensityPreference,
  type MoodId,
  type RuntimePreference,
} from '../../engine/movieIntelligence';
import { getMovieAccentPalette } from '../../utils/moviePalette';
import { PosterImage } from '../common/CineScopeLogo';
import { emitCinemaParticleBurst } from '../interaction/CinemaCursor';
import { emitParticleDisintegration } from '../interaction/CinemaDisintegrationCanvas';
import { CinemaEmptyState } from '../interaction/CinemaFeedback';

interface MoodMatchSectionProps {
  city: string;
  movies: DistrictMovie[];
  onSelectMovie: (movie: DistrictMovie) => void;
  compact?: boolean;
}

const MOOD_ICONS: Record<MoodId, React.FC<{ className?: string }>> = {
  feel_good: Sun,
  laugh: Smile,
  get_emotional: Heart,
  thrill_me: Zap,
  escape_reality: Compass,
  think_deeply: Brain,
  something_intense: Flame,
  relax: Coffee,
  romantic: Sparkles,
  surprise_me: Shuffle,
};

interface MoodTheme {
  accent: string;
  onAccent: string;
  tint: string;
  ink: string;
}

const MOOD_THEMES: Record<MoodId, MoodTheme> = {
  feel_good: {
    accent: '#E5B36B',
    onAccent: '#15171C',
    tint: 'rgba(229, 179, 107, 0.16)',
    ink: '#966118',
  },
  laugh: {
    accent: '#FF6B61',
    onAccent: '#FFFFFF',
    tint: 'rgba(255, 107, 97, 0.15)',
    ink: '#C9382F',
  },
  get_emotional: {
    accent: '#D9B779',
    onAccent: '#15171C',
    tint: 'rgba(217, 183, 121, 0.16)',
    ink: '#8C6726',
  },
  thrill_me: {
    accent: '#FF6B61',
    onAccent: '#FFFFFF',
    tint: 'rgba(255, 107, 97, 0.15)',
    ink: '#C9382F',
  },
  escape_reality: {
    accent: '#8295D8',
    onAccent: '#15171C',
    tint: 'rgba(130, 149, 216, 0.16)',
    ink: '#3E4F94',
  },
  think_deeply: {
    accent: '#71B8A4',
    onAccent: '#15171C',
    tint: 'rgba(113, 184, 164, 0.16)',
    ink: '#1E6E5B',
  },
  something_intense: {
    accent: '#E87878',
    onAccent: '#15171C',
    tint: 'rgba(232, 120, 120, 0.15)',
    ink: '#B83232',
  },
  relax: {
    accent: '#65B995',
    onAccent: '#15171C',
    tint: 'rgba(101, 185, 149, 0.16)',
    ink: '#1E7150',
  },
  romantic: {
    accent: '#E28A84',
    onAccent: '#15171C',
    tint: 'rgba(226, 138, 132, 0.16)',
    ink: '#A4423C',
  },
  surprise_me: {
    accent: '#D9B779',
    onAccent: '#15171C',
    tint: 'rgba(217, 183, 121, 0.18)',
    ink: '#8C6726',
  },
};

export const MoodMatchSection: React.FC<MoodMatchSectionProps> = ({
  city,
  movies,
  onSelectMovie,
  compact = false,
}) => {
  const reduced = useReducedMotion();
  const [selectedMood, setSelectedMood] = useState<MoodId>('thrill_me');
  const userPickedMoodRef = useRef(false);
  const [surpriseOffset, setSurpriseOffset] = useState<number>(0);
  const [showRefinements, setShowRefinements] = useState<boolean>(!compact);
  const [languagePref, setLanguagePref] = useState<string>('All');
  const [runtimePref, setRuntimePref] = useState<RuntimePreference>('any');
  const [intensityPref, setIntensityPref] = useState<IntensityPreference>('any');

  useEffect(() => {
    if (userPickedMoodRef.current || movies.length === 0) return;
    const currentCount = matchMoviesToMood(movies, selectedMood).length;
    if (currentCount > 0) return;
    const firstWithMatches = MOOD_CATALOG.find(
      (m) => m.id !== 'surprise_me' && matchMoviesToMood(movies, m.id).length > 0,
    );
    if (firstWithMatches) {
      setSelectedMood(firstWithMatches.id);
    }
  }, [movies, selectedMood]);

  const availableLanguages = useMemo(() => {
    const langs = new Set<string>();
    for (const m of movies) {
      for (const l of m.languages ?? []) {
        if (l.trim()) langs.add(l.trim());
      }
    }
    return ['All', ...Array.from(langs).sort()];
  }, [movies]);

  const hasActiveRefinements =
    languagePref !== 'All' || runtimePref !== 'any' || intensityPref !== 'any';

  const matches = useMemo(() => {
    return matchMoviesToMood(movies, selectedMood, undefined, surpriseOffset, {
      language: languagePref,
      runtime: runtimePref,
      intensity: intensityPref,
    });
  }, [movies, selectedMood, surpriseOffset, languagePref, runtimePref, intensityPref]);

  const activeMoodDef = MOOD_CATALOG.find((m) => m.id === selectedMood) ?? MOOD_CATALOG[0];
  const activeTheme = MOOD_THEMES[selectedMood] ?? MOOD_THEMES.thrill_me;

  const resetRefinements = () => {
    setLanguagePref('All');
    setRuntimePref('any');
    setIntensityPref('any');
  };

  return (
    <section
      data-testid="moodmatch-section"
      aria-label="MoodMatch movie discovery"
      className="relative overflow-hidden rounded-[24px] bg-white dark:bg-[#181B22] border border-[#E2DFD7] dark:border-white/[0.09] p-5 sm:p-7 space-y-6 shadow-[0_16px_42px_-28px_rgba(0,0,0,0.48)]"
    >
      {/* Subtle Top Inner Specular Hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />

      {/* Subtle Ambient Mood Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-65 dark:opacity-30 transition-all duration-500"
        style={{
          background: `radial-gradient(circle at 92% 10%, ${activeTheme.tint} 0%, transparent 46%)`,
        }}
      />

      {/* Editorial Header (zero decorative dots) */}
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#727786] dark:text-[#D9B779]">
            MoodMatch · Interactive Discovery
          </p>
          <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[#1A1C22] dark:text-[#F3EEE5]">
            What are you in the mood for?
          </h2>
          <p className="text-sm text-[#4D515E] dark:text-[#9DA3B2]">
            Pick a vibe to match verified genres, story cues, and Movie DNA playing in {city}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedMood === 'surprise_me' && movies.length > 1 && (
            <button
              type="button"
              onClick={() => setSurpriseOffset((s) => s + 1)}
              className="cinema-btn min-h-[38px] px-3.5 rounded-xl bg-[#D9B779] text-[#15171C] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Shuffle picks</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRefinements((v) => !v)}
            aria-expanded={showRefinements}
            className={`cinema-btn min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
              showRefinements || hasActiveRefinements
                ? 'bg-[#FF6B61] border-transparent text-white'
                : 'bg-[#F6F4EF] dark:bg-[#2A2F38] border-[#E2DFD7] dark:border-[#3A4150] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#D9B779]/65'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refine{hasActiveRefinements ? ' · Active' : ''}</span>
          </button>
        </div>
      </div>

      {/* 10 Colourful Playful-Yet-Sophisticated Mood Tiles */}
      <div
        className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5"
        role="radiogroup"
        aria-label="Choose your movie mood"
      >
        {MOOD_CATALOG.map((mood) => {
          const Icon = MOOD_ICONS[mood.id];
          const theme = MOOD_THEMES[mood.id] ?? MOOD_THEMES.thrill_me;
          const active = mood.id === selectedMood;

          return (
            <motion.button
              key={mood.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`mood-card-${mood.id}`}
              data-cursor-label="Explore"
              data-cursor-color={theme.accent}
              whileTap={reduced ? undefined : { scale: 0.96 }}
              onClick={(e) => {
                userPickedMoodRef.current = true;
                setSelectedMood(mood.id);
                emitCinemaParticleBurst({
                  kind: 'star',
                  color: theme.accent,
                  x: e.clientX,
                  y: e.clientY,
                });
                if (mood.id === 'surprise_me') {
                  setSurpriseOffset((s) => s + 1);
                }
              }}
              style={
                active
                  ? {
                      backgroundColor: theme.accent,
                      color: theme.onAccent,
                      boxShadow: `0 12px 26px -14px ${theme.accent}`,
                    }
                  : ({ '--movie-card-accent': theme.accent } as React.CSSProperties)
              }
              className={`cinema-card-hover relative group rounded-2xl px-3.5 py-3 text-left border transition-colors ${
                active
                  ? 'border-transparent shadow-md'
                  : 'bg-[#F6F4EF] dark:bg-[#1C1F25] border-[#E2DFD7] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5] hover:bg-white dark:hover:bg-[#2A2F38]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mood-active-ring"
                  aria-hidden="true"
                  transition={
                    reduced
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 420, damping: 32 }
                  }
                  className="pointer-events-none absolute -inset-[2px] rounded-[18px] border-2"
                  style={{ borderColor: `${theme.accent}99` }}
                />
              )}
              <div className="relative z-10 flex items-center gap-2">
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 ${
                    active ? 'scale-110 -rotate-3' : 'group-hover:scale-110 group-hover:-rotate-3'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor:
                            theme.onAccent === '#FFFFFF'
                              ? 'rgba(255,255,255,0.22)'
                              : 'rgba(21,23,28,0.14)',
                          color: theme.onAccent,
                        }
                      : {
                          backgroundColor: theme.tint,
                          color: theme.accent,
                        }
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="text-sm font-semibold truncate">{mood.label}</span>
              </div>
              <p
                className={`relative z-10 mt-1.5 text-xs line-clamp-1 ${
                  active
                    ? theme.onAccent === '#FFFFFF'
                      ? 'text-white/85'
                      : 'text-[#15171C]/80'
                    : 'text-[#4D515E] dark:text-[#B1B4BC]'
                }`}
              >
                {mood.tagline}
              </p>
            </motion.button>
          );
        })}
      </div>

      {/* Optional Lightweight Refinements */}
      {showRefinements && (
        <div
          data-testid="moodmatch-refinements"
          className="relative z-10 rounded-2xl p-4 bg-[#F7F6F2] dark:bg-[#212636] border border-[#E8E8E5] dark:border-[#2B3144] flex flex-wrap items-center gap-x-6 gap-y-3"
        >
          {availableLanguages.length > 2 && (
            <label className="flex items-center gap-2 text-xs font-medium text-[#555A68] dark:text-[#B1B4BC]">
              <span>Language</span>
              <select
                value={languagePref}
                onChange={(e) => setLanguagePref(e.target.value)}
                aria-label="Filter mood matches by language"
                className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
              >
                {availableLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 text-xs font-medium text-[#555A68] dark:text-[#B1B4BC]">
            <span>Runtime</span>
            <select
              value={runtimePref}
              onChange={(e) => setRuntimePref(e.target.value as RuntimePreference)}
              aria-label="Filter mood matches by runtime"
              className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
            >
              <option value="any">Any length</option>
              <option value="short">Under 2 hours</option>
              <option value="standard">Standard (1h 50m – 2h 35m)</option>
              <option value="epic">Epic (2h 30m+)</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs font-medium text-[#555A68] dark:text-[#B1B4BC]">
            <span>Intensity</span>
            <select
              value={intensityPref}
              onChange={(e) => setIntensityPref(e.target.value as IntensityPreference)}
              aria-label="Filter mood matches by intensity"
              className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
            >
              <option value="any">Any intensity</option>
              <option value="light">Light</option>
              <option value="balanced">Balanced</option>
              <option value="intense">Intense</option>
            </select>
          </label>

          {hasActiveRefinements && (
            <button
              type="button"
              onClick={resetRefinements}
              className="ml-auto text-xs font-semibold text-[#FF6B61] hover:underline inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      )}

      {/* Ranked, Grounded Recommendations */}
      <div className="relative z-10 space-y-3.5" data-testid="moodmatch-results">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#555A68] dark:text-[#B1B4BC]">
            <span
              className="px-2.5 py-0.5 rounded-lg font-semibold"
              style={{
                backgroundColor: activeTheme.accent,
                color: activeTheme.onAccent,
              }}
            >
              {activeMoodDef.label}
            </span>
            <span>in {city}</span>
          </div>
          <span className="font-mono font-medium tabular-nums text-[#555A68] dark:text-[#B1B4BC]">
            {matches.length} {matches.length === 1 ? 'match' : 'matches'}
          </span>
        </div>

        {movies.length === 0 ? (
          <p className="text-sm text-[#555A68] dark:text-[#B1B4BC] py-4">
            Live movies for {city} will appear here once listings load.
          </p>
        ) : matches.length === 0 ? (
          <CinemaEmptyState
            icon="sparkles"
            title={`No close matches for “${activeMoodDef.label}” in ${city} right now.`}
            description="MoodMatch excludes conflicting genres rather than forcing unrelated picks."
            primaryActionLabel="Try Surprise Me"
            onPrimaryAction={() => setSelectedMood('surprise_me')}
            secondaryActionLabel={hasActiveRefinements ? 'Clear filters' : undefined}
            onSecondaryAction={hasActiveRefinements ? resetRefinements : undefined}
          />
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`mood-grid-${selectedMood}-${surpriseOffset}-${languagePref}-${runtimePref}-${intensityPref}`}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduced ? 0.05 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-2 -mx-1 px-1 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-4"
            >
              {matches
                .slice(0, compact ? 3 : 6)
                .map(({ movie, matchScore, explanation, confidence, matchStrength }, idx) => {
                  const moviePalette = getMovieAccentPalette(movie);
                  return (
                    <button
                      key={movie.districtMovieId}
                      type="button"
                      onClick={(e) => {
                        emitCinemaParticleBurst({
                          kind: 'ticket',
                          color: moviePalette.accent,
                          x: e.clientX,
                          y: e.clientY,
                        });
                        emitParticleDisintegration({
                          element: e.currentTarget,
                          colors: [moviePalette.accent, activeTheme.accent, '#D9B779'],
                          count: 18,
                        });
                        onSelectMovie(movie);
                      }}
                      data-testid={`mood-match-movie-${movie.districtMovieId}`}
                      data-cursor-lens="artwork"
                      data-cursor-label="View film"
                      data-cursor-color={moviePalette.accent}
                      style={
                        {
                          '--stagger-delay': `${idx * 55}ms`,
                          '--movie-card-accent': moviePalette.accent,
                        } as React.CSSProperties
                      }
                      className="cinema-card-hover cinema-stagger-item group relative overflow-hidden rounded-2xl p-3.5 bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] hover:bg-white dark:hover:bg-[#2A2F38] text-left flex gap-3.5 items-start min-w-[272px] max-w-[300px] snap-start shrink-0 sm:min-w-0 sm:max-w-none"
                    >
                    <div className="w-[72px] aspect-[2/3] rounded-xl overflow-hidden bg-[#ECE9E1] dark:bg-[#242831] shrink-0 shadow-sm">
                      <PosterImage
                        src={movie.posterUrl || ''}
                        alt={movie.title}
                        title={movie.title}
                        className="w-full h-full object-cover transition-transform duration-400 group-hover:scale-[1.05]"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#1A1C22] dark:text-[#F3EEE5] line-clamp-1 group-hover:text-[#FF6B61] transition-colors">
                          {movie.title}
                        </h3>
                        <span
                          className="shrink-0 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums"
                          style={{
                            backgroundColor: activeTheme.accent,
                            color: activeTheme.onAccent,
                          }}
                        >
                          {matchScore !== null ? `${matchScore}%` : 'Pick'}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC] truncate">
                        {[
                          movie.languages[0],
                          movie.genres.slice(0, 2).join(', '),
                          movie.durationText,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Now Showing'}
                      </p>

                      <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] line-clamp-2 leading-relaxed">
                        {explanation}
                      </p>

                      <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#727786] dark:text-[#858B96]">
                        <span>
                          {matchStrength === 'EXPLORATORY'
                            ? 'Curated city pick'
                            : confidence === 'HIGH'
                              ? 'High-confidence match'
                              : 'Genre-based match'}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 opacity-60 text-[#D9B779] group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                      </div>
                    </div>
                  </button>
                  );
                })}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </section>
  );
};
