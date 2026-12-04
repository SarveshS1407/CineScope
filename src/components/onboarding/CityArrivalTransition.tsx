import React, { useCallback, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { CityName } from '../../domain/types';
import { getCityLandmark } from '../../data/cityLandmarks';
import { CineScopeLogo } from '../common/CineScopeLogo';
import { CityLandmarkArtwork, CityLandmarkSvgFilters } from './CityLandmarkArtwork';

interface CityArrivalTransitionProps {
  city: CityName;
  onComplete: () => void;
}

export const CityArrivalTransition: React.FC<CityArrivalTransitionProps> = ({
  city,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const info = getCityLandmark(city);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    const durationMs = prefersReducedMotion ? 180 : 920;
    const timer = window.setTimeout(() => finishOnce(), durationMs);
    return () => window.clearTimeout(timer);
  }, [prefersReducedMotion, finishOnce]);

  return (
    <motion.div
      data-testid="cinescope-city-arrival"
      data-arrival-city={city}
      role="status"
      aria-live="polite"
      onClick={finishOnce}
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.12 : 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 bg-[#0B0C10] text-[#F5F1E9] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none px-6"
    >
      <CityLandmarkSvgFilters />

      {/* Gently expanding verified architectural landmark backdrop */}
      <motion.div
        aria-hidden="true"
        initial={prefersReducedMotion ? { scale: 1, opacity: 0.75 } : { scale: 1, opacity: 0.45 }}
        animate={prefersReducedMotion ? { scale: 1, opacity: 0.75 } : { scale: 1.07, opacity: 0.8 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.95, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-0"
      >
        <CityLandmarkArtwork
          info={info}
          active
          reducedMotion={Boolean(prefersReducedMotion)}
          variant="arrival"
        />
      </motion.div>

      {/* Centered Editorial Arrival Reveal */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0.1 : 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center text-center max-w-lg"
      >
        <CineScopeLogo size="sm" variant="horizontal" tone="dark" />

        <h1
          className="mt-6 text-4xl sm:text-6xl font-semibold tracking-[0.06em] uppercase text-[#F5F1E9]"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          {info.city}
        </h1>

        <p className="mt-3 text-sm sm:text-base text-[#D2D6DE]">
          Your next cinematic experience awaits.
        </p>
      </motion.div>
    </motion.div>
  );
};
