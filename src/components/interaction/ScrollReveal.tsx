import React, { useEffect, useRef, useState } from 'react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  testId?: string;
}

/**
 * Lightweight IntersectionObserver entrance reveal.
 * Triggers once per section with short non-blocking delays and respects `prefers-reduced-motion`.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  delayMs = 0,
  testId,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return false;
  });

  useEffect(() => {
    if (revealed) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '0px 0px -28px 0px', threshold: 0.04 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [revealed]);

  return (
    <div
      ref={ref}
      data-testid={testId}
      data-revealed={revealed ? 'true' : 'false'}
      style={delayMs > 0 ? { transitionDelay: `${Math.min(delayMs, 240)}ms` } : undefined}
      className={`cinema-scroll-reveal ${className}`}
    >
      {children}
    </div>
  );
};

/**
 * Subtle compositor-only parallax hook for hero & movie detail artwork containers.
 * Clamped to a tiny range (+/- maxShiftPx) so headlines & text remain 100% readable.
 * Automatically disabled on reduced-motion or narrow touch screens.
 */
export function useSubtleParallax(maxShiftPx = 12): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (window.innerWidth < 768) return;

    let ticking = false;

    const update = () => {
      ticking = false;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewH = window.innerHeight || 900;
      if (rect.bottom < 0 || rect.top > viewH) return;
      const progress = (rect.top + rect.height * 0.5 - viewH * 0.5) / viewH;
      const shift = Math.max(-maxShiftPx, Math.min(maxShiftPx, -progress * maxShiftPx * 1.4));
      el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0) scale(1.03)`;
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, [maxShiftPx]);

  return ref;
}

interface ScrollProgressBarProps {
  accentColor?: string;
  secondaryColor?: string;
  testId?: string;
}

/**
 * Hairline scroll-progress indicator for long home, discovery & movie detail views.
 * Uses GPU `scaleX` via rAF-throttled passive scroll listener (zero React state thrashing).
 */
export const ScrollProgressBar: React.FC<ScrollProgressBarProps> = ({
  accentColor = 'var(--cs-session-accent, #FF6B61)',
  secondaryColor = '#D9B779',
  testId = 'movie-scroll-progress',
}) => {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let ticking = false;

    const update = () => {
      ticking = false;
      const el = barRef.current;
      if (!el) return;
      const scrollable = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = Math.max(0, Math.min(1, window.scrollY / scrollable));
      el.style.transform = `scaleX(${progress.toFixed(4)})`;
      el.dataset.progress = String(Math.round(progress * 100));
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-14 md:top-16 left-0 right-0 z-30 h-[2.5px] bg-transparent"
    >
      <div
        ref={barRef}
        data-testid={testId}
        data-progress="0"
        className="h-full w-full origin-left will-change-transform"
        style={{
          transform: 'scaleX(0)',
          background: `linear-gradient(90deg, ${accentColor} 0%, ${secondaryColor} 100%)`,
        }}
      />
    </div>
  );
};
