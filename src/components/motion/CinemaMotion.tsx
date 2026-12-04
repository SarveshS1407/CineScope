import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  CINEMA_MOTION_CONFIG,
  computeMagneticOffset,
  resolveMotionDeviceTier,
  type CinemaRouteContext,
  type GenieScrollVariant,
  type MotionDeviceTier,
} from '../../utils/cinemaMotionEngine';

export const CINEMA_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/* ============================================================================
   1. CENTRALIZED MOTION SETTINGS CONTEXT
   ============================================================================ */

interface CinemaMotionSettings {
  reducedMotion: boolean;
  deviceTier: MotionDeviceTier;
  finePointer: boolean;
  config: typeof CINEMA_MOTION_CONFIG;
}

const CinemaMotionContext = createContext<CinemaMotionSettings>({
  reducedMotion: false,
  deviceTier: 'standard',
  finePointer: false,
  config: CINEMA_MOTION_CONFIG,
});

export const MotionConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const reducedMotion = Boolean(useReducedMotion());
  const [finePointer, setFinePointer] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setFinePointer(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const deviceTier = useMemo<MotionDeviceTier>(() => {
    if (typeof navigator === 'undefined') return reducedMotion ? 'low' : 'standard';
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
      deviceMemory?: number;
    };
    return resolveMotionDeviceTier({
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemory: nav.deviceMemory,
      saveData: nav.connection?.saveData,
      reducedMotion,
    });
  }, [reducedMotion]);

  const value = useMemo<CinemaMotionSettings>(
    () => ({
      reducedMotion,
      deviceTier,
      finePointer,
      config: CINEMA_MOTION_CONFIG,
    }),
    [reducedMotion, deviceTier, finePointer],
  );

  return <CinemaMotionContext.Provider value={value}>{children}</CinemaMotionContext.Provider>;
};

export function useCinemaMotionSettings(): CinemaMotionSettings {
  return useContext(CinemaMotionContext);
}

/* ============================================================================
   2. MAGNETIC BUTTON (Physical momentum + tactile press + spring release)
   ============================================================================ */

export interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  maxPull?: number;
  pullRadius?: number;
  children: React.ReactNode;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  maxPull = 7,
  pullRadius = 88,
  className = '',
  style,
  onMouseMove,
  onMouseLeave,
  children,
  disabled,
  ...rest
}) => {
  const { reducedMotion, finePointer } = useCinemaMotionSettings();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const canMagnetize = finePointer && !reducedMotion && !disabled;

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (canMagnetize && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const pull = computeMagneticOffset({
        dx: e.clientX - cx,
        dy: e.clientY - cy,
        radius: Math.max(pullRadius, rect.width * 0.7),
        maxPull,
        reducedMotion,
      });
      setOffset({ x: pull.x, y: pull.y });
    }
    onMouseMove?.(e);
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (offset.x !== 0 || offset.y !== 0) {
      setOffset({ x: 0, y: 0 });
    }
    onMouseLeave?.(e);
  };

  return (
    <button
      ref={btnRef}
      disabled={disabled}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={className}
      style={{
        ...style,
        transform:
          canMagnetize && (offset.x !== 0 || offset.y !== 0)
            ? `translate3d(${offset.x}px, ${offset.y}px, 0)`
            : style?.transform,
        transition:
          canMagnetize && (offset.x !== 0 || offset.y !== 0)
            ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease, border-color 180ms ease, box-shadow 220ms ease'
            : 'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 180ms ease, border-color 180ms ease, box-shadow 220ms ease',
      }}
      {...rest}
    >
      {children}
    </button>
  );
};

/* ============================================================================
   3. GENIE SCROLL SECTION (Scroll-linked fluid fold/unfold/expand without jitter)
   ============================================================================ */

interface GenieScrollSectionProps {
  children: React.ReactNode;
  className?: string;
  variant?: GenieScrollVariant;
  testId?: string;
}

export const GenieScrollSection: React.FC<GenieScrollSectionProps> = ({
  children,
  className = '',
  variant = 'unfold',
  testId,
}) => {
  const { reducedMotion, deviceTier } = useCinemaMotionSettings();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: CINEMA_MOTION_CONFIG.springs.genie.stiffness,
    damping: CINEMA_MOTION_CONFIG.springs.genie.damping,
    mass: CINEMA_MOTION_CONFIG.springs.genie.mass,
  });

  const maxY = variant === 'stage' ? 14 : variant === 'rail' ? 12 : 18;
  const minScale = variant === 'stage' ? 0.98 : 0.972;

  const y = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [maxY, 0, 0, -maxY * 0.55]);
  const scaleX = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [minScale, 1, 1, 0.986]);
  const scaleY = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [0.978, 1, 1, 0.99]);
  const opacity = useTransform(smoothProgress, [0, 0.12, 0.88, 1], [0.82, 1, 1, 0.9]);

  if (reducedMotion || deviceTier === 'low') {
    return (
      <div ref={containerRef} data-testid={testId} data-genie-scroll="reduced" className={className}>
        {children}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      data-genie-scroll={variant}
      className={className}
      style={{ perspective: '1200px' }}
    >
      <motion.div
        style={{
          y,
          scaleX,
          scaleY,
          opacity,
          transformOrigin: 'center top',
          willChange: 'transform, opacity',
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/* ============================================================================
   4. 3D PERSPECTIVE FLYTHROUGH / APERTURE ROUTE TRANSITION
   ============================================================================ */

interface CinematicPageFlythroughProps {
  routeKey: string;
  routeContext: CinemaRouteContext;
  children: React.ReactNode;
}

export const CinematicPageFlythrough: React.FC<CinematicPageFlythroughProps> = ({
  routeKey,
  routeContext,
  children,
}) => {
  const { reducedMotion } = useCinemaMotionSettings();

  // Tailor subtle depth direction per destination so navigation feels physically spatial:
  // Opening a movie or booking zooms gently forward through depth; tabs glide cleanly.
  const isDeepEntry = routeContext === 'movie' || routeContext === 'booking' || routeContext === 'cinemas';

  if (reducedMotion) {
    return (
      <div key={routeKey} data-testid="cinema-flythrough-stage" data-route-context={routeContext}>
        {children}
      </div>
    );
  }

  return (
    <div
      data-testid="cinema-flythrough-stage"
      data-route-context={routeContext}
      style={{ perspective: '1400px' }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={routeKey}
          initial={
            isDeepEntry
              ? { opacity: 0, scale: 0.972, y: 14, rotateX: 2.2 }
              : { opacity: 0, scale: 0.99, y: 10, rotateX: 0 }
          }
          animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0 }}
          exit={
            isDeepEntry
              ? { opacity: 0, scale: 1.015, y: -8 }
              : { opacity: 0, y: -6 }
          }
          transition={{
            duration: CINEMA_MOTION_CONFIG.durations.transitionMs / 1000,
            ease: CINEMA_EASE,
          }}
          style={{ transformOrigin: 'center 24%' }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
   5. PRESERVED EXISTING MOTION PRIMITIVES (ScrollReveal, FilmCardFlipReveal, AnimatedCounter)
   ============================================================================ */

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  delay = 0,
  y = 22,
}) => {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduced ? { opacity: 1 } : { opacity: 0, y }}
      whileInView={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : delay, ease: CINEMA_EASE }}
    >
      {children}
    </motion.div>
  );
};

interface FilmCardFlipRevealProps {
  children: React.ReactNode;
  index: number;
  className?: string;
}

/**
 * Staggered 3D card flip-reveal as the section enters the viewport.
 * Triggers once per card and falls back cleanly when prefers-reduced-motion is active.
 */
export const FilmCardFlipReveal: React.FC<FilmCardFlipRevealProps> = ({
  children,
  index,
  className = '',
}) => {
  const reduced = useReducedMotion();
  const cappedDelay = Math.min(index, 7) * 0.065;

  return (
    <div style={{ perspective: '1100px' }} className={className}>
      <motion.div
        initial={
          reduced
            ? { opacity: 1 }
            : {
                opacity: 0,
                rotateY: -18,
                y: 22,
                scale: 0.96,
              }
        }
        whileInView={
          reduced
            ? { opacity: 1 }
            : {
                opacity: 1,
                rotateY: 0,
                y: 0,
                scale: 1,
              }
        }
        viewport={{ once: true, amount: 0.1 }}
        transition={{
          duration: reduced ? 0 : 0.48,
          delay: reduced ? 0 : cappedDelay,
          ease: CINEMA_EASE,
        }}
        style={{ transformStyle: 'preserve-3d' }}
        className="h-full"
      >
        {children}
      </motion.div>
    </div>
  );
};

interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  suffix = '',
  prefix = '',
  durationMs = 680,
  className = '',
}) => {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const [display, setDisplay] = useState<number>(reduced ? value : 0);
  const prevValueRef = useRef<number>(reduced ? value : 0);

  useEffect(() => {
    if (reduced || !inView) {
      if (reduced) {
        setDisplay(value);
        prevValueRef.current = value;
      }
      return;
    }
    const startVal = prevValueRef.current;
    if (value === startVal) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (value - startVal) * eased);
      setDisplay(next);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        prevValueRef.current = value;
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, inView, reduced, durationMs]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString('en-IN')}
      {suffix}
    </span>
  );
};
