import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { IconicFilmTile } from '../../server/cinemaCollage';
import { resolveStartupProgressPercent } from '../../utils/onboardingFlow';
import { CineScopeLogo } from '../common/CineScopeLogo';
import { ClassicFilmArtwork, SPLASH_CLASSIC_ARTWORK } from './ClassicFilmArtwork';

interface CinematicSplashProps {
  mode: 'first_time' | 'returning';
  tiles: IconicFilmTile[];
  ready: boolean;
  authResolved?: boolean;
  collageLoaded?: boolean;
  onComplete: () => void;
}

const AMBIENT_PARTICLES = [
  { left: '22%', top: '34%', size: 3, delay: 0, dur: 4.6 },
  { left: '76%', top: '28%', size: 2.5, delay: 0.7, dur: 5.2 },
  { left: '34%', top: '68%', size: 2.5, delay: 1.1, dur: 4.9 },
  { left: '68%', top: '66%', size: 3, delay: 0.4, dur: 5.5 },
  { left: '52%', top: '22%', size: 2, delay: 1.5, dur: 4.3 },
  { left: '44%', top: '76%', size: 2, delay: 0.9, dur: 5.0 },
];

interface CollageSlot {
  /** Desktop positioning (percentage/edge-based for asymmetric organic composition) */
  desktopClass: string;
  /** Mobile visibility & positioning */
  mobileClass: string;
  /** Whether to render widescreen backdrop still instead of vertical poster */
  useBackdrop?: boolean;
  rotate: number;
  driftY: number;
  delay: number;
  zIndex: number;
}

/**
 * Hand-composed asymmetric cinema wall slots (NOT a rigid grid).
 * Leaves an editorial spotlight breathing zone in the center for the CineScope mark
 * while showcasing iconic Hollywood, Bollywood, and Kollywood classics clearly around it.
 */
const SPLASH_SLOTS: CollageSlot[] = [
  // Top-left tall poster
  {
    desktopClass: 'lg:left-[3%] lg:top-[5%] lg:w-[13.5%] lg:aspect-[2/3]',
    mobileClass: 'left-[-4%] top-[3%] w-[30%] aspect-[2/3]',
    rotate: -4,
    driftY: -6,
    delay: 0.04,
    zIndex: 2,
  },
  // Top-center-left widescreen cinema still
  {
    desktopClass: 'lg:left-[18.5%] lg:top-[3%] lg:w-[21%] lg:aspect-[16/9]',
    mobileClass: 'left-[28%] top-[2%] w-[44%] aspect-[16/10]',
    useBackdrop: true,
    rotate: 2,
    driftY: 5,
    delay: 0.08,
    zIndex: 1,
  },
  // Top-center-right classic poster
  {
    desktopClass: 'lg:right-[22%] lg:top-[4%] lg:w-[13%] lg:aspect-[2/3]',
    mobileClass: 'right-[-3%] top-[4%] w-[29%] aspect-[2/3]',
    rotate: 3.5,
    driftY: -5,
    delay: 0.1,
    zIndex: 2,
  },
  // Top-right wide still
  {
    desktopClass: 'lg:right-[2%] lg:top-[6%] lg:w-[18.5%] lg:aspect-[16/10]',
    mobileClass: 'hidden lg:block',
    useBackdrop: true,
    rotate: -2.5,
    driftY: 6,
    delay: 0.12,
    zIndex: 1,
  },
  // Mid-left wide still
  {
    desktopClass: 'lg:left-[1.5%] lg:top-[41%] lg:w-[18%] lg:aspect-[16/10]',
    mobileClass: 'left-[-8%] top-[24%] w-[28%] aspect-[2/3]',
    useBackdrop: true,
    rotate: 2.5,
    driftY: -4,
    delay: 0.14,
    zIndex: 2,
  },
  // Mid-left inner poster (depth layer)
  {
    desktopClass: 'lg:left-[18%] lg:top-[32%] lg:w-[11.5%] lg:aspect-[2/3]',
    mobileClass: 'hidden lg:block',
    rotate: -3,
    driftY: 6,
    delay: 0.16,
    zIndex: 1,
  },
  // Mid-right inner poster (depth layer)
  {
    desktopClass: 'lg:right-[17%] lg:top-[34%] lg:w-[11.5%] lg:aspect-[2/3]',
    mobileClass: 'right-[-8%] top-[25%] w-[28%] aspect-[2/3]',
    rotate: 3,
    driftY: -5,
    delay: 0.18,
    zIndex: 2,
  },
  // Mid-right outer tall poster
  {
    desktopClass: 'lg:right-[2.5%] lg:top-[37%] lg:w-[13%] lg:aspect-[2/3]',
    mobileClass: 'hidden lg:block',
    rotate: -3.5,
    driftY: 5,
    delay: 0.2,
    zIndex: 2,
  },
  // Bottom-left poster
  {
    desktopClass: 'lg:left-[4%] lg:bottom-[4%] lg:w-[13%] lg:aspect-[2/3]',
    mobileClass: 'left-[-4%] bottom-[3%] w-[31%] aspect-[2/3]',
    rotate: -3,
    driftY: 6,
    delay: 0.22,
    zIndex: 2,
  },
  // Bottom-center-left widescreen still
  {
    desktopClass: 'lg:left-[19%] lg:bottom-[3%] lg:w-[21%] lg:aspect-[16/9]',
    mobileClass: 'left-[29%] bottom-[2%] w-[43%] aspect-[16/10]',
    useBackdrop: true,
    rotate: -1.8,
    driftY: -4,
    delay: 0.24,
    zIndex: 1,
  },
  // Bottom-center-right wide still
  {
    desktopClass: 'lg:right-[21%] lg:bottom-[4%] lg:w-[19.5%] lg:aspect-[16/9]',
    mobileClass: 'right-[-4%] bottom-[4%] w-[30%] aspect-[2/3]',
    useBackdrop: true,
    rotate: 2.2,
    driftY: 5,
    delay: 0.26,
    zIndex: 2,
  },
  // Bottom-right poster
  {
    desktopClass: 'lg:right-[3%] lg:bottom-[4%] lg:w-[13.5%] lg:aspect-[2/3]',
    mobileClass: 'hidden lg:block',
    rotate: 4,
    driftY: -6,
    delay: 0.28,
    zIndex: 2,
  },
];

export const CinematicSplash: React.FC<CinematicSplashProps> = ({
  mode,
  tiles,
  ready,
  authResolved = false,
  collageLoaded = false,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const onCompleteRef = React.useRef(onComplete);
  onCompleteRef.current = onComplete;
  const completedRef = React.useRef(false);

  const triggerComplete = React.useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  // Short, purposeful timing — never resets mid-splash when auth resolves
  useEffect(() => {
    completedRef.current = false;
    setMinTimeElapsed(false);

    const minMs =
      mode === 'returning'
        ? prefersReducedMotion
          ? 140
          : 520
        : prefersReducedMotion
          ? 350
          : 1250;

    const minTimer = window.setTimeout(() => setMinTimeElapsed(true), minMs);
    // Safety ceiling so splash never waits indefinitely if a network request is slow
    const maxTimer = window.setTimeout(() => triggerComplete(), mode === 'returning' ? 900 : 2100);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, [mode, prefersReducedMotion, triggerComplete]);

  useEffect(() => {
    if (minTimeElapsed && ready) {
      triggerComplete();
    }
  }, [minTimeElapsed, ready, triggerComplete]);

  const validTiles = tiles.filter((t) => !failedImages[t.id]);
  const ambientBackdrop = validTiles[1]?.backdropUrl || validTiles[0]?.backdropUrl || '';
  // Report only the two startup prerequisites this screen can observe. Poster
  // imagery is decorative and does not delay entry into the app.
  const completedStartupTasks = Number(authResolved) + Number(collageLoaded);
  const progressPercent = resolveStartupProgressPercent(authResolved, collageLoaded);

  return (
    <motion.div
      key={`splash-${mode}`}
      data-testid="cinescope-splash"
      data-splash-mode={mode}
      data-collage-set="splash"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.02 }}
      transition={{ duration: prefersReducedMotion ? 0.12 : 0.48, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 bg-[#0B0C10] text-[#F5F1E9] flex flex-col items-center justify-center overflow-hidden select-none px-6"
    >
      {/* Subtle atmospheric wide still underlayer */}
      {ambientBackdrop && (
        <img
          src={ambientBackdrop}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20 scale-105 blur-[2px]"
        />
      )}

      {/* Artistic All-Time Iconic Cinema Collage (Hollywood · Bollywood · Kollywood) */}
      <div
        aria-hidden="true"
        data-testid="splash-collage-layer"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {SPLASH_SLOTS.map((slot, idx) => {
          const tile = validTiles.length ? validTiles[idx % validTiles.length] : undefined;
          const fallback = SPLASH_CLASSIC_ARTWORK[idx % SPLASH_CLASSIC_ARTWORK.length];
          return (
            <motion.div
              key={`${tile?.id ?? fallback.title}-${idx}`}
              data-collage-film={tile?.title ?? fallback.title}
              data-collage-industry={tile?.industry ?? fallback.industry}
              initial={
                prefersReducedMotion
                  ? { opacity: 0.88, rotate: slot.rotate }
                  : { opacity: 0, scale: 0.94, y: slot.driftY * -1.4, rotate: slot.rotate }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 0.88, rotate: slot.rotate }
                  : { opacity: 0.92, scale: 1, y: slot.driftY, rotate: slot.rotate }
              }
              transition={{
                duration: prefersReducedMotion ? 0 : 1.1,
                delay: prefersReducedMotion ? 0 : slot.delay,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ zIndex: slot.zIndex }}
              className={`absolute rounded-2xl overflow-hidden border border-white/18 bg-[#17191E] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)] ${slot.mobileClass} ${slot.desktopClass}`}
            >
              {tile ? (
                <>
                  <img
                    src={slot.useBackdrop ? tile.backdropUrl : tile.posterUrl}
                    alt={tile.year ? `${tile.title} (${tile.year})` : tile.title}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, [tile.id]: true }))}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C10]/25 via-transparent to-white/6" />
                </>
              ) : (
                <ClassicFilmArtwork film={fallback} index={idx} />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Calibrated radial spotlight overlay: crisp dark core behind logo while keeping surrounding classic films vibrant & clearly recognizable */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'radial-gradient(ellipse 56% 48% at 50% 50%, rgba(11,12,16,0.92) 0%, rgba(11,12,16,0.64) 38%, rgba(11,12,16,0.18) 72%, rgba(11,12,16,0.10) 100%)',
        }}
      />

      {/* Subtle warm projector beam highlight behind logo */}
      <motion.div
        aria-hidden="true"
        initial={prefersReducedMotion ? { opacity: 0.55 } : { opacity: 0, scale: 0.85 }}
        animate={{ opacity: 0.65, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(216,181,109,0.18) 0%, rgba(241,107,97,0.08) 28%, transparent 56%)',
        }}
      />

      {/* Subtle ambient projector dust particles */}
      {!prefersReducedMotion && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {AMBIENT_PARTICLES.map((p, idx) => (
            <motion.span
              key={idx}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: [0.12, 0.45, 0.12], y: [-6, -20, -6] }}
              transition={{
                duration: p.dur,
                delay: p.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
              }}
              className="absolute rounded-full bg-[#D8B56D]"
            />
          ))}
        </div>
      )}

      {/* Center Brand Reveal */}
      <div className="relative z-20 flex flex-col items-center text-center max-w-md">
        <CineScopeLogo
          variant="splash"
          size={mode === 'returning' ? 'lg' : 'xl'}
          tone="dark"
          animated={mode === 'first_time'}
          showTagline
        />

        {/* Minimal Cinema 35mm Film-Strip Loading Indicator driven by real initialization progress */}
        <div
          role="progressbar"
          aria-label="Initializing CineScope"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-valuetext={`${completedStartupTasks} of 2 startup checks complete`}
          className="mt-8 w-44 sm:w-52 flex flex-col items-center gap-2"
        >
          <div className="relative w-full h-3.5 rounded-full bg-[#17191E]/90 border border-white/18 overflow-hidden px-1.5 flex items-center">
            {/* Moving 35mm film perforations */}
            <motion.div
              aria-hidden="true"
              initial={{ x: 0 }}
              animate={prefersReducedMotion ? { x: 0 } : { x: [-24, 0] }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.9, repeat: Infinity, ease: 'linear' }
              }
              className="absolute inset-0 flex items-center gap-2.5 opacity-40 px-1"
            >
              {Array.from({ length: 18 }).map((_, idx) => (
                <span key={idx} className="w-2 h-1 rounded-[1px] bg-[#F5F1E9] shrink-0" />
              ))}
            </motion.div>

            {/* Warm champagne-to-coral illuminated film progress fill */}
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: progressPercent / 100 }}
              transition={{
                duration: prefersReducedMotion ? 0.12 : 0.35,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ transformOrigin: 'left center' }}
              className="relative z-10 h-1 w-full rounded-full bg-gradient-to-r from-[#D8B56D] via-[#F16B61] to-[#F5F1E9]"
            />
          </div>
        </div>

        {/* Quiet Skip control inside center breathing zone — never overlaps poster faces */}
        {mode === 'first_time' && (
          <button
            type="button"
            data-testid="splash-skip-btn"
            onClick={triggerComplete}
            className="mt-4 min-h-[40px] px-4 rounded-xl text-[11px] font-medium uppercase tracking-[0.18em] text-[#B5BBC6] hover:text-[#F5F1E9] hover:bg-white/6 transition-colors"
          >
            Skip
          </button>
        )}
      </div>
    </motion.div>
  );
};
