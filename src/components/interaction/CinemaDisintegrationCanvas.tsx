import React, { useEffect, useRef } from 'react';
import {
  CINEMA_MOTION_CONFIG,
  generateDisintegrationParticles,
  generateReformationParticles,
  type CanvasCinemaParticle,
  type RectBounds,
} from '../../utils/cinemaMotionEngine';
import { useCinemaMotionSettings } from '../motion/CinemaMotion';

export interface ParticleEffectDetail {
  mode: 'disintegrate' | 'reform';
  rect: RectBounds;
  colors?: readonly string[];
  count?: number;
}

const PARTICLE_EFFECT_EVENT = 'cinescope:particle-effect';

function fallbackViewportRect(): RectBounds {
  if (typeof window === 'undefined') return { x: 200, y: 180, width: 320, height: 220 };
  const w = Math.min(480, window.innerWidth * 0.55);
  const h = Math.min(300, window.innerHeight * 0.36);
  return {
    x: (window.innerWidth - w) * 0.5,
    y: (window.innerHeight - h) * 0.38,
    width: w,
    height: h,
  };
}

/**
 * Emit a GPU-friendly particle disintegration burst from an element's bounds
 * (used when opening a movie card, changing hero slides, or entering an auditorium).
 */
export function emitParticleDisintegration(opts?: {
  element?: HTMLElement | null;
  rect?: RectBounds;
  colors?: readonly string[];
  count?: number;
}): void {
  if (typeof window === 'undefined') return;
  const domRect = opts?.element?.getBoundingClientRect();
  const rect: RectBounds = opts?.rect
    ? opts.rect
    : domRect && domRect.width > 0 && domRect.height > 0
      ? { x: domRect.left, y: domRect.top, width: domRect.width, height: domRect.height }
      : fallbackViewportRect();

  try {
    window.dispatchEvent(
      new CustomEvent<ParticleEffectDetail>(PARTICLE_EFFECT_EVENT, {
        detail: {
          mode: 'disintegrate',
          rect,
          colors: opts?.colors,
          count: opts?.count,
        },
      }),
    );
  } catch {
    // ignore in restricted environments
  }
}

/**
 * Emit a GPU-friendly particle reformation convergence onto target bounds
 * (used when tickets materialize, hero slides settle, or empty-state icons reform).
 */
export function emitParticleReformation(opts?: {
  element?: HTMLElement | null;
  rect?: RectBounds;
  colors?: readonly string[];
  count?: number;
}): void {
  if (typeof window === 'undefined') return;
  const domRect = opts?.element?.getBoundingClientRect();
  const rect: RectBounds = opts?.rect
    ? opts.rect
    : domRect && domRect.width > 0 && domRect.height > 0
      ? { x: domRect.left, y: domRect.top, width: domRect.width, height: domRect.height }
      : fallbackViewportRect();

  try {
    window.dispatchEvent(
      new CustomEvent<ParticleEffectDetail>(PARTICLE_EFFECT_EVENT, {
        detail: {
          mode: 'reform',
          rect,
          colors: opts?.colors,
          count: opts?.count,
        },
      }),
    );
  } catch {
    // ignore in restricted environments
  }
}

interface ActiveCanvasParticle extends CanvasCinemaParticle {
  bornAt: number;
  startX: number;
  startY: number;
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  p: ActiveCanvasParticle,
  px: number,
  py: number,
  scale: number,
  alpha: number,
  rotDeg: number,
): void {
  if (alpha <= 0.01 || scale <= 0.05) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(px, py);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  const s = p.size;
  ctx.fillStyle = p.color;
  ctx.strokeStyle = p.color;

  switch (p.shape) {
    case 'frame': {
      // Miniature cinema film frame with subtle sprocket notches
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(-s, -s * 0.72, s * 2, s * 1.44, 1.8);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.25;
      ctx.fill();
      break;
    }
    case 'ticket': {
      // Crisp cinema ticket fragment
      ctx.beginPath();
      ctx.roundRect(-s * 1.15, -s * 0.65, s * 2.3, s * 1.3, 1.5);
      ctx.fill();
      break;
    }
    case 'star': {
      // 4-point cinema lens glint
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.35);
      ctx.quadraticCurveTo(0, 0, s * 1.35, 0);
      ctx.quadraticCurveTo(0, 0, 0, s * 1.35);
      ctx.quadraticCurveTo(0, 0, -s * 1.35, 0);
      ctx.quadraticCurveTo(0, 0, 0, -s * 1.35);
      ctx.fill();
      break;
    }
    case 'spark': {
      // Elongated warm projector spark
      ctx.beginPath();
      ctx.roundRect(-s * 1.2, -s * 0.32, s * 2.4, s * 0.64, s * 0.32);
      ctx.fill();
      break;
    }
    case 'dot':
    default: {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.68, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

/**
 * Single global on-demand Canvas 2D renderer for Particle Disintegration & Reformation.
 * Runs its requestAnimationFrame loop ONLY while particles are alive (0% idle CPU),
 * caps particle counts strictly by device tier, and disables completely under reduced-motion.
 */
export const CinemaDisintegrationCanvas: React.FC = () => {
  const { reducedMotion, deviceTier } = useCinemaMotionSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (reducedMotion || deviceTier === 'low' || typeof window === 'undefined') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maxParticles = CINEMA_MOTION_CONFIG.particleCapsByTier[deviceTier].canvasMax;
    let particles: ActiveCanvasParticle[] = [];
    let rafId = 0;
    let seedCounter = 1;

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();

    const tick = (now: number) => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      const alive: ActiveCanvasParticle[] = [];
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const elapsed = now - p.bornAt - p.delayMs;
        if (elapsed < 0) {
          alive.push(p);
          continue;
        }
        const t = elapsed / p.lifeMs;
        if (t >= 1) continue;

        if (p.mode === 'disintegrate') {
          // Ease-out cubic dispersion with gentle upward buoyancy
          const ease = 1 - Math.pow(1 - t, 3);
          const px = p.startX + (p.targetX - p.startX) * ease;
          const py = p.startY + (p.targetY - p.startY) * ease - Math.sin(t * Math.PI) * 10;
          const alpha = t < 0.14 ? (t / 0.14) * 0.9 : (1 - t) * 0.9;
          const scale = 1 - t * 0.45;
          const rot = p.rotation + (p.vr * elapsed) / 1000;
          drawShape(ctx, p, px, py, scale, alpha, rot);
        } else {
          // Reformation: smooth inward convergence that snaps softly into the forming element
          const ease = 1 - Math.pow(1 - t, 3.2);
          const px = p.startX + (p.targetX - p.startX) * ease;
          const py = p.startY + (p.targetY - p.startY) * ease;
          const alpha = t < 0.2 ? (t / 0.2) * 0.92 : t > 0.8 ? ((1 - t) / 0.2) * 0.92 : 0.92;
          const scale = 0.72 + Math.sin(t * Math.PI) * 0.45;
          const rot = p.rotation * (1 - ease);
          drawShape(ctx, p, px, py, scale, alpha, rot);
        }

        alive.push(p);
      }

      particles = alive;
      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    const onEffect = (ev: Event) => {
      const detail = (ev as CustomEvent<ParticleEffectDetail>).detail;
      if (!detail || !detail.rect) return;
      const now = performance.now();
      const colors = detail.colors ?? ['#FF6B61', '#D9B779', '#71B8A4'];
      const generated =
        detail.mode === 'reform'
          ? generateReformationParticles({
              targetRect: detail.rect,
              colors,
              tier: deviceTier,
              reducedMotion: false,
              seed: seedCounter++,
              count: detail.count,
            })
          : generateDisintegrationParticles({
              rect: detail.rect,
              colors,
              tier: deviceTier,
              reducedMotion: false,
              seed: seedCounter++,
              count: detail.count,
            });

      if (generated.length === 0) return;

      const nextBatch: ActiveCanvasParticle[] = generated.map((g) => ({
        ...g,
        bornAt: now,
        startX: g.x,
        startY: g.y,
      }));

      particles = particles.concat(nextBatch).slice(-maxParticles);

      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener('resize', syncSize, { passive: true });
    window.addEventListener(PARTICLE_EFFECT_EVENT, onEffect as EventListener);

    return () => {
      window.removeEventListener('resize', syncSize);
      window.removeEventListener(PARTICLE_EFFECT_EVENT, onEffect as EventListener);
      if (rafId) window.cancelAnimationFrame(rafId);
      particles = [];
    };
  }, [reducedMotion, deviceTier]);

  if (reducedMotion || deviceTier === 'low') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="cinema-disintegration-canvas"
      className="pointer-events-none fixed inset-0 z-[64]"
    />
  );
};
