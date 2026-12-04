import React, { useEffect, useRef } from 'react';

interface CinemaParticleTrailProps {
  /** Accent palette colors used to tint occasional cinema particles */
  colors?: readonly string[];
  /** Disable trail completely during sensitive booking routes */
  disabled?: boolean;
}

const PARTICLE_SVGS = [
  // Tiny Film Reel
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="6.6" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="17.4" r="1.2" fill="currentColor" stroke="none"/><circle cx="6.6" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="17.4" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>`,
  // Clapperboard
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-9Z"/><path d="M4 10 19.2 5.4l1 3.2L5 13.2"/><path d="M8.5 8.6 10.5 11.2M13.5 7.1 15.5 9.7"/></svg>`,
  // Movie Ticket Stub
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4V7.5Z"/><path d="M14.5 6.5v11" stroke-dasharray="2 2.2"/></svg>`,
  // Cinema 4-Point Sparkle Star
  `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5 14.3 9.7 21.5 12 14.3 14.3 12 21.5 9.7 14.3 2.5 12 9.7 9.7 12 2.5Z"/></svg>`,
  // Film Frame Perforation
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M7.5 5.5v13M16.5 5.5v13M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4"/></svg>`,
  // Camera Aperture
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M14.3 8 20 17.8M9.7 8h10.8M7.4 12l5.4-9.3M9.7 16 4 6.2M14.3 16H3.5M16.6 12l-5.4 9.3"/></svg>`,
  // Popcorn Silhouette
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 10.5h11l-1.5 9.5h-8l-1.5-9.5Z"/><path d="M7.5 10.5a2.6 2.6 0 0 1 2.2-3.9 2.8 2.8 0 0 1 4.6 0 2.6 2.6 0 0 1 2.2 3.9"/><path d="M10.5 10.5v9.5M13.5 10.5v9.5"/></svg>`,
] as const;

const EXCLUDED_SELECTOR =
  'input, textarea, select, form, [role="dialog"], [data-testid="seat-map-2d"], [data-testid="seat-quantity-modal"], [data-testid="seat-booking-page"], [data-no-cinema-trail="true"]';

const BOOSTED_ZONE_SELECTOR =
  '[data-cinema-trail-zone="active"], [data-testid="cinema-stage-carousel"], [data-testid="home-movies-grid"], [data-testid="moodmatch-section"], [data-testid="movie-dna-card"], [data-testid="cinematic-landing-page"]';

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<{ charging: boolean; level: number }>;
}

/**
 * Lightweight, DOM-pooled cinematic particle trail for Desktop cursor movement
 * and Mobile touch / scroll interactions.
 * - Zero 60Hz React state updates (manipulates an isolated pointer-events:none overlay directly).
 * - Strictly caps active particles (<= 10 desktop, <= 4 mobile) and auto-cleans every node.
 * - Automatically disables over forms, dialogs, seat maps, reduced motion, or low-battery mode.
 */
export const CinemaParticleTrail: React.FC<CinemaParticleTrailProps> = ({
  colors = ['#526BFF', '#FF655B', '#42C7B7', '#FF9A3D'],
  disabled = false,
}) => {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const colorsRef = useRef<readonly string[]>(colors);
  colorsRef.current = colors;

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return;
    const container = layerRef.current;
    if (!container) return;

    const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionQuery?.matches ?? false;
    let lowBattery = false;
    let activeCount = 0;
    let particleIndex = 0;

    // Detect low-end devices & battery-saving conditions gracefully
    const lowCoreDevice =
      typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 2;

    const navWithBattery = navigator as NavigatorWithBattery;
    navWithBattery.getBattery?.()
      .then((battery) => {
        if (!battery.charging && battery.level <= 0.2) {
          lowBattery = true;
        }
      })
      .catch(() => {
        // Battery API unavailable or denied — proceed normally
      });

    const onReducedMotionChange = () => {
      reducedMotion = reducedMotionQuery?.matches ?? false;
      if (reducedMotion && container) {
        container.innerHTML = '';
        activeCount = 0;
      }
    };
    reducedMotionQuery?.addEventListener?.('change', onReducedMotionChange);

    const spawnParticle = (
      x: number,
      y: number,
      opts: { isTouch?: boolean; colorOverride?: string | null },
    ) => {
      if (reducedMotion || lowBattery) return;
      const maxParticles = opts.isTouch ? (lowCoreDevice ? 2 : 4) : lowCoreDevice ? 5 : 10;
      if (activeCount >= maxParticles) return;

      const palette = colorsRef.current.length > 0 ? colorsRef.current : ['#526BFF', '#FF655B'];
      const color =
        opts.colorOverride || palette[particleIndex % palette.length];
      const svgMarkup = PARTICLE_SVGS[particleIndex % PARTICLE_SVGS.length];
      particleIndex += 1;

      const size = opts.isTouch
        ? 13 + (particleIndex % 4) * 2
        : 13 + (particleIndex % 5) * 2.2;
      const driftX = ((particleIndex % 5) - 2) * (opts.isTouch ? 8 : 11);
      const driftY = opts.isTouch ? -18 - (particleIndex % 3) * 6 : -14 - (particleIndex % 4) * 6;
      const rotStart = ((particleIndex % 7) - 3) * 8;
      const rotEnd = rotStart + (particleIndex % 2 === 0 ? 28 : -28);
      const durationMs = opts.isTouch ? 680 : 780;

      const el = document.createElement('span');
      el.className = 'cinema-trail-particle';
      el.setAttribute('aria-hidden', 'true');
      el.style.left = `${Math.round(x - size / 2)}px`;
      el.style.top = `${Math.round(y - size / 2)}px`;
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.color = color;
      el.style.setProperty('--trail-dx', `${driftX}px`);
      el.style.setProperty('--trail-dy', `${driftY}px`);
      el.style.setProperty('--trail-rot-start', `${rotStart}deg`);
      el.style.setProperty('--trail-rot-end', `${rotEnd}deg`);
      el.style.setProperty('--trail-duration', `${durationMs}ms`);
      el.innerHTML = svgMarkup;

      activeCount += 1;
      container.appendChild(el);

      const cleanup = () => {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
        activeCount = Math.max(0, activeCount - 1);
      };

      const timer = window.setTimeout(cleanup, durationMs + 60);
      el.addEventListener(
        'animationend',
        () => {
          window.clearTimeout(timer);
          cleanup();
        },
        { once: true },
      );
    };

    // Desktop Mouse Trail State
    let lastMouseX = -999;
    let lastMouseY = -999;
    let lastMouseTime = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reducedMotion || lowBattery) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.(EXCLUDED_SELECTOR)) return;

      // Avoid text-heavy paragraphs & body copy unless inside a boosted visual zone
      const inBoostedZone = Boolean(target?.closest?.(BOOSTED_ZONE_SELECTOR));
      if (!inBoostedZone && target?.closest?.('p, article > div > p')) return;

      const now = performance.now();
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      const dist = Math.hypot(dx, dy);

      const minDist = inBoostedZone ? 74 : 138;
      const minInterval = inBoostedZone ? 170 : 340;
      if (dist < minDist || now - lastMouseTime < minInterval) return;

      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      lastMouseTime = now;

      const hostColor =
        (target?.closest?.('[data-cursor-color]') as HTMLElement | null)?.getAttribute(
          'data-cursor-color',
        ) ?? null;

      spawnParticle(e.clientX, e.clientY, {
        isTouch: false,
        colorOverride: hostColor,
      });
    };

    // Mobile Touch & Scroll Trail State (strictly passive, never blocks scroll or gestures)
    let lastTouchTime = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || reducedMotion || lowBattery) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.(EXCLUDED_SELECTOR)) return;

      const now = performance.now();
      if (now - lastTouchTime < 440) return;
      lastTouchTime = now;

      const hostColor =
        (target?.closest?.('[data-cursor-color]') as HTMLElement | null)?.getAttribute(
          'data-cursor-color',
        ) ?? null;

      spawnParticle(e.clientX, e.clientY, {
        isTouch: true,
        colorOverride: hostColor,
      });
    };

    let lastScrollY = window.scrollY;
    let lastScrollSpawn = 0;
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;

    const onScroll = () => {
      if (!isCoarsePointer || reducedMotion || lowBattery) return;
      const now = performance.now();
      const delta = Math.abs(window.scrollY - lastScrollY);
      if (delta < 280 || now - lastScrollSpawn < 900) return;

      lastScrollY = window.scrollY;
      lastScrollSpawn = now;

      // Spawn a subtle edge particle near the outer margin so it never obscures content
      const edgeX = particleIndex % 2 === 0 ? 20 : Math.max(24, window.innerWidth - 22);
      const edgeY = Math.round(window.innerHeight * 0.42 + (particleIndex % 3) * 34);
      spawnParticle(edgeX, edgeY, { isTouch: true });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll);
      reducedMotionQuery?.removeEventListener?.('change', onReducedMotionChange);
      if (container) container.innerHTML = '';
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      data-testid="cinema-particle-layer"
      className="pointer-events-none fixed inset-0 z-[65] overflow-hidden"
    />
  );
};
