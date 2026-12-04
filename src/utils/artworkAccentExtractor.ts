import { useEffect, useState } from 'react';
import {
  constrainArtworkAccentColor,
  type ConstrainedArtworkAccent,
} from './cinemaMotionEngine';

const extractedCache = new Map<string, ConstrainedArtworkAccent | null>();

/**
 * Attempts CORS-safe offscreen 24x24 dominant colour sampling from a movie poster/backdrop.
 * If the remote host blocks CORS pixel reads or image loading fails, cleanly resolves `null`
 * so callers fall back seamlessly to the deterministic `getMovieAccentPalette` colour.
 */
async function sampleArtworkAccent(url: string): Promise<ConstrainedArtworkAccent | null> {
  if (!url || typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (extractedCache.has(url)) return extractedCache.get(url) ?? null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    let settled = false;
    const finish = (val: ConstrainedArtworkAccent | null) => {
      if (settled) return;
      settled = true;
      extractedCache.set(url, val);
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(null), 2600);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const size = 24;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Weighted average favoring vivid mid-tone cinema pixels (ignoring near-black/white borders)
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let wSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (max + min) / 510;
          if (lum < 0.12 || lum > 0.92) continue;
          const sat = max === 0 ? 0 : (max - min) / max;
          const weight = 0.25 + sat * 2.2;
          rSum += r * weight;
          gSum += g * weight;
          bSum += b * weight;
          wSum += weight;
        }

        if (wSum < 1) {
          finish(null);
          return;
        }

        const constrained = constrainArtworkAccentColor(
          rSum / wSum,
          gSum / wSum,
          bSum / wSum,
        );
        finish(constrained);
      } catch {
        // SecurityError from tainted canvas (CORS) -> safely fall back
        finish(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };

    img.src = url;
  });
}

/**
 * React hook returning a contrast-safe local movie accent colour derived from the
 * active movie artwork when CORS permits, gracefully falling back to `fallbackAccent`.
 */
export function useMovieArtworkAccent(
  artworkUrl: string | null | undefined,
  fallbackAccent: string,
): ConstrainedArtworkAccent {
  const fallback: ConstrainedArtworkAccent = {
    accent: fallbackAccent,
    softSurface: `${fallbackAccent}22`,
    borderGlow: `${fallbackAccent}66`,
  };

  const [resolved, setResolved] = useState<ConstrainedArtworkAccent>(fallback);

  useEffect(() => {
    setResolved({
      accent: fallbackAccent,
      softSurface: `${fallbackAccent}22`,
      borderGlow: `${fallbackAccent}66`,
    });

    if (!artworkUrl) return;
    let active = true;
    sampleArtworkAccent(artworkUrl).then((sampled) => {
      if (active && sampled) {
        setResolved(sampled);
      }
    });
    return () => {
      active = false;
    };
  }, [artworkUrl, fallbackAccent]);

  return resolved;
}
