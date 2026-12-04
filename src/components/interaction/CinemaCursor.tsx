import React, { useEffect, useRef, useState } from 'react';
import {
  CINEMA_MOTION_CONFIG,
  computeLiquidCursorState,
  isSensitiveInteractiveElement,
  resolveContextualTrailSymbols,
  resolveParticleSizePx,
  shouldShowCursorSpotlight,
  shouldSpawnParticle,
  shouldSpawnScrollParticle,
  type CinemaParticleKind,
  type CinemaRouteContext,
  type LiquidCursorMode,
  type ParticleOrigin,
  type SessionAccentTheme,
  type TrailZone,
} from '../../utils/cinemaMotionEngine';

export interface CinemaParticleBurstDetail {
  kind: CinemaParticleKind;
  x?: number;
  y?: number;
  color?: string;
  count?: number;
}

const PARTICLE_BURST_EVENT = 'cinescope:particle-burst';

/**
 * Lightweight, zero-overhead helper to trigger a single tasteful cinema particle burst
 * on intentional interactions (movie card tap -> ticket, seat select -> seat/star,
 * carousel swipe -> filmstrip/clapper, mood tap -> star).
 * Safe on SSR, mobile, and reduced-motion (ignored automatically by listener).
 */
export function emitCinemaParticleBurst(detail: CinemaParticleBurstDetail): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<CinemaParticleBurstDetail>(PARTICLE_BURST_EVENT, { detail }),
    );
  } catch {
    // ignore in restricted environments
  }
}

/**
 * Crisp inline SVG markup for all 12 cinema particle icons.
 * Rendered directly into pooled DOM nodes so particle trails NEVER trigger React rerenders.
 */
function buildParticleSvg(kind: CinemaParticleKind, color: string, size: number): string {
  const iconSize = Math.round(size * 0.72);
  const common = `width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case 'reel':
      return `<svg ${common}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="6.8" r="1.25" fill="${color}" stroke="none"/><circle cx="12" cy="17.2" r="1.25" fill="${color}" stroke="none"/><circle cx="6.8" cy="12" r="1.25" fill="${color}" stroke="none"/><circle cx="17.2" cy="12" r="1.25" fill="${color}" stroke="none"/></svg>`;
    case 'ticket':
      return `<svg ${common}><path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" fill="${color}" fill-opacity="0.14"/><line x1="15" y1="6.8" x2="15" y2="17.2" stroke-dasharray="2 2"/></svg>`;
    case 'clapper':
      return `<svg ${common}><rect x="3" y="9.5" width="18" height="10.5" rx="2" fill="${color}" fill-opacity="0.12"/><path d="M3 9.5L19.5 4.8L21 8.6L4.5 13.3"/><line x1="8" y1="8.1" x2="9.5" y2="11.9"/><line x1="13.5" y1="6.5" x2="15" y2="10.3"/></svg>`;
    case 'camera':
      return `<svg ${common}><rect x="3" y="8.5" width="13" height="9.5" rx="2" fill="${color}" fill-opacity="0.12"/><path d="M16 11.5L21 8.5v9l-5-3"/><circle cx="7" cy="5.8" r="2"/><circle cx="12.5" cy="5.8" r="2"/></svg>`;
    case 'popcorn':
      return `<svg ${common}><path d="M6.5 10.5L8 20h8l1.5-9.5H6.5Z" fill="${color}" fill-opacity="0.14"/><path d="M7.5 10.5a2.5 2.5 0 0 1 2.2-3.3A2.7 2.7 0 0 1 14.5 7a2.4 2.4 0 0 1 2 3.5"/><line x1="10.5" y1="10.5" x2="11" y2="20"/><line x1="13.5" y1="10.5" x2="13" y2="20"/></svg>`;
    case 'screen':
      return `<svg ${common}><path d="M3 7.5Q12 5 21 7.5V16.5Q12 14.5 3 16.5Z" fill="${color}" fill-opacity="0.14"/><path d="M8 19.5h8"/></svg>`;
    case 'chair':
      return `<svg ${common}><path d="M6 5h12v4H6Z" fill="${color}" fill-opacity="0.14"/><path d="M7 9v10M17 9v10M7 14h10M7 14l10 5M17 14L7 19"/></svg>`;
    case 'projector':
      return `<svg ${common}><circle cx="7.5" cy="8" r="2.6"/><circle cx="14" cy="8" r="2.2"/><rect x="4" y="11" width="12" height="7" rx="1.8" fill="${color}" fill-opacity="0.14"/><path d="M16 13l5-2.5v8L16 16"/></svg>`;
    case 'seat':
      return `<svg ${common}><path d="M6.5 11V7.5A2.5 2.5 0 0 1 9 5h6a2.5 2.5 0 0 1 2.5 2.5V11" fill="${color}" fill-opacity="0.14"/><path d="M4.5 11.5h15a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16v-3a1.5 1.5 0 0 1 1.5-1.5Z"/><line x1="6.5" y1="17.5" x2="6.5" y2="20"/><line x1="17.5" y1="17.5" x2="17.5" y2="20"/></svg>`;
    case 'filmstrip':
      return `<svg ${common}><rect x="4" y="4" width="16" height="16" rx="2" fill="${color}" fill-opacity="0.12"/><line x1="8" y1="4" x2="8" y2="20"/><line x1="16" y1="4" x2="16" y2="20"/><line x1="4" y1="9" x2="8" y2="9"/><line x1="4" y1="15" x2="8" y2="15"/><line x1="16" y1="9" x2="20" y2="9"/><line x1="16" y1="15" x2="20" y2="15"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`;
    case 'star':
      return `<svg ${common}><path d="M12 3.5L14.4 8.9L20.2 9.5L15.8 13.4L17.1 19.2L12 16.2L6.9 19.2L8.2 13.4L3.8 9.5L9.6 8.9L12 3.5Z" fill="${color}" fill-opacity="0.22"/></svg>`;
    case 'frame':
    default:
      return `<svg ${common}><rect x="3.5" y="5" width="17" height="14" rx="2" fill="${color}" fill-opacity="0.12"/><path d="M8.5 9.5L15.5 12L8.5 14.5Z" fill="${color}"/></svg>`;
  }
}

function resolveZoneFromTarget(target: EventTarget | null): TrailZone {
  if (!(target instanceof HTMLElement)) return 'neutral';
  if (
    target.closest(
      '[data-trail-zone="disabled"], [data-testid="seat-booking-page"], [data-testid="seat-map-2d"], [data-testid="seat-quantity-modal"], [role="dialog"], form, input, textarea, select',
    )
  ) {
    return 'disabled';
  }
  if (isSensitiveInteractiveElement(target.tagName, target.getAttribute('role'))) {
    return 'disabled';
  }
  if (
    target.closest(
      '[data-trail-zone="active"], [data-testid="cinema-stage-carousel"], [data-testid="home-movies-grid"], [data-testid="moodmatch-section"], [data-testid="movie-dna-card"], [data-testid="cinematic-landing-page"], [data-testid="auditorium-explorer-view"], [data-testid="discover-view"]',
    )
  ) {
    return 'active';
  }
  return 'neutral';
}

interface CinemaCursorProps {
  accentTheme?: SessionAccentTheme;
  routeContext?: CinemaRouteContext;
  disabled?: boolean;
}

/**
 * Unified Cinema Interaction Layer (Advanced Motion Engine Edition):
 * 1. Phase 2 — Liquid Cursor Lens: Desktop-only smooth lag-following organic fluid ring/lens
 *    that stretches subtly with velocity, expands into an aperture spotlight lens over movie
 *    posters & hero artwork, and contracts cleanly on press (never hides or breaks system cursor).
 * 2. Phase 3 — Route-Contextual Cinema Cursor Trail: Adapts 12 bespoke SVG cinema motifs
 *    to the active page (Home, Movie Details, Cinemas, Booking, Discover, My Cinema).
 * 3. Phase 19 — Mobile Touch Motion: Tactile tap ripple + restrained touch particle burst
 *    with zero desktop cursor elements mounted on touch devices.
 * 4. Strictly non-blocking (`pointer-events: none`), capped, auto-cleaned, and disabled
 *    over forms, seat maps, modals, reduced-motion, and low-power devices.
 */
export const CinemaCursor: React.FC<CinemaCursorProps> = ({
  accentTheme,
  routeContext = 'home',
  disabled = false,
}) => {
  const [finePointerEnabled, setFinePointerEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const liquidLensRef = useRef<HTMLDivElement | null>(null);
  const followerRef = useRef<HTMLDivElement | null>(null);
  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const particleHostRef = useRef<HTMLDivElement | null>(null);

  const accentColorsRef = useRef<readonly [string, string, string]>(
    accentTheme?.particleColors ?? ['#FF6B61', '#D9B779', '#71B8A4'],
  );
  const primaryAccentRef = useRef<string>(accentTheme?.accent ?? '#FF6B61');
  const routeContextRef = useRef<CinemaRouteContext>(routeContext);

  useEffect(() => {
    if (accentTheme) {
      accentColorsRef.current = accentTheme.particleColors;
      primaryAccentRef.current = accentTheme.accent;
    }
  }, [accentTheme]);

  useEffect(() => {
    routeContextRef.current = routeContext;
  }, [routeContext]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    const sync = () => {
      setReducedMotion(reduced.matches);
      setFinePointerEnabled(finePointer.matches && !reduced.matches);
    };
    sync();

    finePointer.addEventListener?.('change', sync);
    reduced.addEventListener?.('change', sync);
    return () => {
      finePointer.removeEventListener?.('change', sync);
      reduced.removeEventListener?.('change', sync);
    };
  }, []);

  // Desktop Liquid Cursor Lens + Contextual Follower + Soft Cinema Spotlight
  useEffect(() => {
    if (!finePointerEnabled || disabled) return;

    let targetX = -220;
    let targetY = -220;
    let curX = -220;
    let curY = -220;
    let lensX = -220;
    let lensY = -220;
    let prevLensX = -220;
    let prevLensY = -220;
    let spotX = -260;
    let spotY = -260;
    let visible = false;
    let pressed = false;
    let lensMode: LiquidCursorMode = 'default';
    let spotlightActive = false;
    let spotlightBoost = false;
    let activeLabel = '';
    let activeColor = primaryAccentRef.current;
    let lastSpotlightColor = '';
    let rafId = 0;

    const scheduleTick = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(updateDOM);
      }
    };

    const updateDOM = () => {
      rafId = 0;
      curX += (targetX - curX) * 0.28;
      curY += (targetY - curY) * 0.28;
      lensX += (targetX - lensX) * 0.16;
      lensY += (targetY - lensY) * 0.16;
      spotX += (targetX - spotX) * 0.12;
      spotY += (targetY - spotY) * 0.12;

      const vx = lensX - prevLensX;
      const vy = lensY - prevLensY;
      prevLensX = lensX;
      prevLensY = lensY;

      // 1. Liquid Cursor Lens — appears smoothly only over interactive buttons & movie artwork
      // (never clutters open reading space with stacked circles)
      const lensEl = liquidLensRef.current;
      if (lensEl) {
        const showLens = visible && (lensMode === 'artwork' || lensMode === 'interactive');
        const liquid = computeLiquidCursorState({
          vx,
          vy,
          mode: showLens ? lensMode : 'hidden',
          pressed,
          reducedMotion: false,
        });
        const half = liquid.diameterPx * 0.5;
        lensEl.style.width = `${liquid.diameterPx}px`;
        lensEl.style.height = `${liquid.diameterPx}px`;
        lensEl.style.borderRadius = liquid.borderRadius;
        lensEl.style.transform = `translate3d(${(lensX - half).toFixed(1)}px, ${(lensY - half).toFixed(1)}px, 0) rotate(${liquid.angleDeg}deg) scale(${liquid.scaleX}, ${liquid.scaleY})`;
        lensEl.dataset.lensMode = lensMode;
        lensEl.style.opacity = showLens
          ? lensMode === 'artwork'
            ? '0.82'
            : '0.52'
          : '0';

        lensEl.style.borderColor =
          lensMode === 'artwork' ? `${activeColor}B8` : `${activeColor}66`;
        lensEl.style.background =
          lensMode === 'artwork'
            ? `radial-gradient(circle at 38% 34%, rgba(255,255,255,0.16) 0%, ${activeColor}1C 45%, transparent 74%)`
            : 'transparent';
      }

      // 2. Contextual Pill Label Follower (appears cleanly beside cursor only when hovering labeled targets)
      const el = followerRef.current;
      if (el) {
        const hasLabel = activeLabel.length > 0;
        const offsetX = 18;
        const offsetY = 18;

        el.style.transform = `translate3d(${(curX + offsetX).toFixed(1)}px, ${(curY + offsetY).toFixed(1)}px, 0)`;
        el.style.opacity = visible && lensMode !== 'hidden' && hasLabel ? '1' : '0';

        if (hasLabel) {
          el.dataset.mode = 'pill';
          el.style.backgroundColor = activeColor;
          el.style.borderColor = 'rgba(243, 238, 229, 0.24)';
        } else {
          el.dataset.mode = 'hidden';
        }
      }

      // 3. Seamless Atmospheric Light Wash (ultra-wide 1200px exponential multi-stop gradient — zero circular edge)
      const spot = spotlightRef.current;
      if (spot) {
        spot.style.transform = `translate3d(${(spotX - 600).toFixed(1)}px, ${(spotY - 600).toFixed(1)}px, 0)`;
        spot.style.opacity =
          visible && spotlightActive ? (spotlightBoost ? '0.058' : '0.035') : '0';
        if (lastSpotlightColor !== activeColor) {
          lastSpotlightColor = activeColor;
          spot.style.background = `radial-gradient(circle, ${activeColor} 0%, ${activeColor}6E 12%, ${activeColor}36 26%, ${activeColor}14 42%, ${activeColor}05 56%, transparent 70%)`;
        }
      }

      if (labelRef.current && labelRef.current.textContent !== activeLabel) {
        labelRef.current.textContent = activeLabel;
      }

      const settled =
        Math.abs(targetX - curX) < 0.3 &&
        Math.abs(targetY - curY) < 0.3 &&
        Math.abs(targetX - lensX) < 0.3 &&
        Math.abs(targetY - lensY) < 0.3 &&
        Math.abs(targetX - spotX) < 0.3 &&
        Math.abs(targetY - spotY) < 0.3;

      if (!settled) {
        rafId = window.requestAnimationFrame(updateDOM);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') {
        visible = false;
        spotlightActive = false;
        lensMode = 'hidden';
        scheduleTick();
        return;
      }
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;

      const zone = resolveZoneFromTarget(e.target);
      spotlightActive = shouldShowCursorSpotlight({
        finePointer: true,
        disabled: false,
        reducedMotion: false,
        zone,
      });
      spotlightBoost = zone === 'active';

      const target = e.target as HTMLElement | null;
      if (zone === 'disabled') {
        lensMode = 'hidden';
        activeLabel = '';
        scheduleTick();
        return;
      }

      const artworkHost = target?.closest?.(
        '[data-cursor-lens="artwork"], .cinema-poster-tilt, [data-testid="cinema-stage-carousel"] button',
      ) as HTMLElement | null;
      const cursorHost = target?.closest?.('[data-cursor-label]') as HTMLElement | null;

      if (cursorHost) {
        activeLabel = cursorHost.getAttribute('data-cursor-label') || '';
        activeColor = cursorHost.getAttribute('data-cursor-color') || primaryAccentRef.current;
      } else {
        const interactive = target?.closest?.('button, a, [role="button"], [role="tab"]');
        activeLabel = '';
        activeColor = interactive ? '#D9B779' : primaryAccentRef.current;
      }

      if (artworkHost) {
        lensMode = 'artwork';
      } else if (target?.closest?.('button, a, [role="button"], [role="tab"]')) {
        lensMode = 'interactive';
      } else {
        lensMode = 'default';
      }
      scheduleTick();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        pressed = true;
      }
      activeLabel = '';
      scheduleTick();
    };

    const onPointerUp = () => {
      pressed = false;
      scheduleTick();
    };

    const onPointerLeave = () => {
      visible = false;
      pressed = false;
      spotlightActive = false;
      lensMode = 'hidden';
      activeLabel = '';
      scheduleTick();
    };

    const clearLabel = () => {
      activeLabel = '';
      scheduleTick();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('scroll', clearLabel, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    scheduleTick();

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('scroll', clearLabel);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [finePointerEnabled, disabled]);

  // Unified Route-Contextual Desktop Scroll Trail + Cursor Trail + Mobile Touch Ripples & Bursts
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const host = particleHostRef.current;
    if (!host) return;

    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
      deviceMemory?: number;
    };
    const isLowPower =
      Boolean(nav.connection?.saveData) ||
      (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2) ||
      (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2);

    if (isLowPower) return;

    let lastPointerSpawnMs = 0;
    let lastX = 0;
    let lastY = 0;
    let lastScrollY = window.scrollY;
    let lastScrollSpawnMs = 0;
    let seq = 0;
    let scrollSeq = 0;
    let activeCount = 0;
    const timers = new Set<number>();

    const spawnParticle = (opts: {
      x: number;
      y: number;
      origin: ParticleOrigin;
      overrideKind?: CinemaParticleKind;
      overrideColor?: string | null;
      directionY?: number;
    }) => {
      const maxActive =
        opts.origin === 'touch' ? 6 : CINEMA_MOTION_CONFIG.particleCapsByTier.high.trailMax;
      if (activeCount >= maxActive) return;

      const curSeq = opts.origin === 'scroll' ? scrollSeq++ : seq++;
      const contextualList = resolveContextualTrailSymbols(routeContextRef.current);
      const kind =
        opts.overrideKind ?? contextualList[Math.abs(curSeq) % contextualList.length];
      const colors = accentColorsRef.current;
      const color = opts.overrideColor || colors[curSeq % colors.length];
      const badgeSize = resolveParticleSizePx(curSeq, opts.origin);

      const durationMs =
        opts.origin === 'scroll'
          ? 1020 + (curSeq % 3) * 110
          : opts.origin === 'touch'
            ? 740
            : 840 + (curSeq % 3) * 80;

      const driftX =
        opts.origin === 'scroll'
          ? (curSeq % 2 === 0 ? -1 : 1) * (10 + (curSeq % 3) * 6)
          : ((curSeq % 5) - 2) * 10;
      const dirY = opts.directionY ?? -1;
      const driftY =
        opts.origin === 'scroll'
          ? dirY * (38 + (curSeq % 3) * 10)
          : -(22 + (curSeq % 4) * 7);

      const rotStart = ((curSeq % 3) - 1) * 14;
      const rotEnd = rotStart + (curSeq % 2 === 0 ? 22 : -22);

      const clampedX = Math.max(
        badgeSize / 2 + 8,
        Math.min(window.innerWidth - badgeSize / 2 - 8, opts.x),
      );
      const clampedY = Math.max(
        68,
        Math.min(window.innerHeight - badgeSize / 2 - 14, opts.y),
      );

      const node = document.createElement('span');
      node.className = 'cinema-trail-particle cinema-trail-particle-badge';
      node.dataset.particleKind = kind;
      node.dataset.origin = opts.origin;
      node.setAttribute('aria-hidden', 'true');
      node.style.width = `${badgeSize}px`;
      node.style.height = `${badgeSize}px`;
      node.style.left = `${Math.round(clampedX - badgeSize / 2)}px`;
      node.style.top = `${Math.round(clampedY - badgeSize / 2)}px`;
      node.style.setProperty('--p-dx', `${driftX}px`);
      node.style.setProperty('--p-dy', `${driftY}px`);
      node.style.setProperty('--p-dur', `${durationMs}ms`);
      node.style.setProperty('--p-rot-start', `${rotStart}deg`);
      node.style.setProperty('--p-rot-mid', `${Math.round((rotStart + rotEnd) / 2)}deg`);
      node.style.setProperty('--p-rot-end', `${rotEnd}deg`);
      node.style.setProperty('--p-border', `${color}70`);
      node.style.setProperty('--p-glow', `${color}55`);
      node.innerHTML = buildParticleSvg(kind, color, badgeSize);

      host.appendChild(node);
      activeCount += 1;

      const cleanup = () => {
        if (node.parentNode === host) {
          host.removeChild(node);
        }
        activeCount = Math.max(0, activeCount - 1);
      };

      const tid = window.setTimeout(() => {
        timers.delete(tid);
        cleanup();
      }, durationMs + 50);
      timers.add(tid);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (disabled) return;
      const isTouch = e.pointerType !== 'mouse';
      const zone = resolveZoneFromTarget(e.target);
      const now = performance.now();

      const allowed = shouldSpawnParticle({
        nowMs: now,
        lastSpawnMs: lastPointerSpawnMs,
        dx: e.clientX - lastX,
        dy: e.clientY - lastY,
        activeCount,
        maxActive: isTouch ? 6 : 11,
        zone,
        isTouch,
        reducedMotion: false,
        lowPowerMode: false,
      });

      if (!allowed) return;

      lastPointerSpawnMs = now;
      lastX = e.clientX;
      lastY = e.clientY;

      const colorHost = (e.target as HTMLElement | null)?.closest?.('[data-cursor-color]');
      const hostColor = colorHost?.getAttribute('data-cursor-color') || null;
      spawnParticle({
        x: e.clientX + (seq % 2 === 0 ? 12 : -12),
        y: e.clientY - 8,
        origin: isTouch ? 'touch' : 'cursor',
        overrideColor: hostColor,
      });
    };

    const spawnTouchRipple = (x: number, y: number, color: string) => {
      const ripple = document.createElement('span');
      ripple.className = 'cinema-touch-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      ripple.dataset.touchRipple = 'true';
      ripple.style.left = `${Math.round(x)}px`;
      ripple.style.top = `${Math.round(y)}px`;
      ripple.style.setProperty('--r-color', color);
      host.appendChild(ripple);
      const tid = window.setTimeout(() => {
        timers.delete(tid);
        if (ripple.parentNode === host) host.removeChild(ripple);
      }, 450);
      timers.add(tid);
    };

    const onTouchTap = (e: PointerEvent) => {
      if (disabled || e.pointerType !== 'touch') return;
      const targetEl = e.target instanceof Element ? e.target : null;
      if (isSensitiveInteractiveElement(targetEl?.tagName, targetEl?.getAttribute('role'))) {
        return;
      }
      const colorHost = targetEl?.closest?.('[data-cursor-color]');
      const tapColor = colorHost?.getAttribute('data-cursor-color') || primaryAccentRef.current;

      spawnTouchRipple(e.clientX, e.clientY, tapColor);

      const zone = resolveZoneFromTarget(e.target);
      if (zone === 'disabled') return;
      const now = performance.now();
      if (now - lastPointerSpawnMs < 320 || activeCount >= 6) return;
      lastPointerSpawnMs = now;
      lastX = e.clientX;
      lastY = e.clientY;
      spawnParticle({
        x: e.clientX,
        y: e.clientY - 12,
        origin: 'touch',
        overrideColor: tapColor,
      });
    };

    const onScroll = () => {
      if (disabled) return;
      const now = performance.now();
      const scrollDelta = window.scrollY - lastScrollY;
      const inDisabledView = Boolean(
        document.querySelector('[data-testid="seat-booking-page"], [role="dialog"]'),
      );
      const isTouchViewport = !finePointerEnabled && window.innerWidth < 768;

      const allowed = shouldSpawnScrollParticle({
        nowMs: now,
        lastSpawnMs: lastScrollSpawnMs,
        scrollDeltaPx: scrollDelta,
        activeCount,
        maxActive: isTouchViewport ? 5 : 11,
        isTouch: isTouchViewport,
        reducedMotion: false,
        lowPowerMode: false,
        inDisabledView,
      });

      if (!allowed) return;

      lastScrollY = window.scrollY;
      lastScrollSpawnMs = now;

      const onRight = scrollSeq % 2 === 0;
      const viewportW = window.innerWidth;
      const marginInset =
        viewportW >= 1280 ? Math.min(86, Math.max(28, (viewportW - 1152) * 0.42)) : 24;
      const x = onRight ? viewportW - marginInset : marginInset;
      const verticalBands = [0.26, 0.48, 0.68, 0.36, 0.58];
      const y = window.innerHeight * verticalBands[scrollSeq % verticalBands.length];

      spawnParticle({
        x,
        y,
        origin: isTouchViewport ? 'touch' : 'scroll',
        directionY: scrollDelta > 0 ? -1 : 1,
      });
    };

    const onCustomBurst = (ev: Event) => {
      const detail = (ev as CustomEvent<CinemaParticleBurstDetail>).detail;
      if (!detail || !detail.kind) return;
      const x = detail.x ?? window.innerWidth * 0.5;
      const y = detail.y ?? window.innerHeight * 0.45;
      const count = Math.max(1, Math.min(2, detail.count ?? 1));
      for (let i = 0; i < count; i++) {
        spawnParticle({
          x: x + (i === 0 ? 0 : 18),
          y: y - (i === 0 ? 8 : 18),
          origin: 'burst',
          overrideKind: detail.kind,
          overrideColor: detail.color ?? null,
        });
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onTouchTap, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener(PARTICLE_BURST_EVENT, onCustomBurst as EventListener);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onTouchTap);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener(PARTICLE_BURST_EVENT, onCustomBurst as EventListener);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      host.innerHTML = '';
    };
  }, [reducedMotion, disabled, finePointerEnabled]);

  return (
    <>
      {/* Desktop subtle soft accent cursor spotlight (disabled on mobile, forms, seat maps, reduced-motion) */}
      {finePointerEnabled && !disabled && (
        <div
          ref={spotlightRef}
          aria-hidden="true"
          data-testid="cinema-cursor-spotlight"
          className="cinema-cursor-spotlight opacity-0"
        />
      )}

      {/* Desktop Liquid Cursor Reveal Lens (organic morphing fluid aperture ring) */}
      {finePointerEnabled && !disabled && (
        <div
          ref={liquidLensRef}
          aria-hidden="true"
          data-testid="cinema-liquid-cursor"
          data-lens-mode="default"
          className="cinema-liquid-lens opacity-0"
        />
      )}

      {/* Zero-interference cinema particle & touch-ripple layer */}
      {!reducedMotion && (
        <div
          ref={particleHostRef}
          aria-hidden="true"
          data-testid="cinema-particle-layer"
          className="pointer-events-none fixed inset-0 z-[65] overflow-hidden"
        />
      )}

      {/* Desktop contextual pill cursor follower (only shown when hovering labeled actions) */}
      {finePointerEnabled && !disabled && (
        <div
          ref={followerRef}
          aria-hidden="true"
          data-testid="cinema-cursor-follower"
          data-mode="hidden"
          className="pointer-events-none fixed top-0 left-0 z-[70] opacity-0 transition-[width,height,padding,background-color,border-color,opacity] duration-150 ease-out will-change-transform flex items-center justify-center rounded-full border shadow-md [&[data-mode=hidden]]:w-0 [&[data-mode=hidden]]:h-0 [&[data-mode=hidden]]:border-0 [&[data-mode=pill]]:h-7 [&[data-mode=pill]]:px-3 [&[data-mode=pill]]:shadow-lg"
        >
          <span
            ref={labelRef}
            className="text-[11px] font-semibold tracking-tight text-white whitespace-nowrap leading-none"
          />
        </div>
      )}
    </>
  );
};
