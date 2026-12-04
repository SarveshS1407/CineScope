import * as THREE from 'three';
import type { AuditoriumSpec } from '../../domain/types';
import {
  computeScreenContentFit,
  type VisualAssetRecord,
} from '../../engine/visualVariationEngine';

const textureCache = new Map<string, THREE.CanvasTexture>();

function drawFilmGrain(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number) {
  ctx.save();
  ctx.fillStyle = `rgba(255,248,236,${alpha})`;
  for (let i = 0; i < 650; i++) {
    const x = ((i * 733) % 997) / 997 * w;
    const y = ((i * 419 + 137) % 991) / 991 * h;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.restore();
}

/**
 * Lazily renders and caches original, art-directed procedural projection textures
 * for all 11 visual screen appearances. Switching variants swaps only the texture
 * map on the existing screen material (~1ms, zero geometry rebuild).
 */
export function getOrCreateVisualVariantTexture(
  asset: VisualAssetRecord,
  spec: AuditoriumSpec,
  movieTitle: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const cacheKey = `${asset.id}::${spec.id}::${movieTitle}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  const w = 1024;
  const h = Math.max(384, Math.min(640, Math.round(w / (spec.screenWidth / spec.screenHeight))));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte obsidian masking surround
  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, w, h);

  const fit = computeScreenContentFit(w, h, asset.visualParams.contentAspectRatio);
  const { drawX, drawY, drawW, drawH } = fit;

  ctx.save();
  ctx.beginPath();
  ctx.rect(drawX, drawY, drawW, drawH);
  ctx.clip();

  const [c0, c1, c2] = asset.visualParams.palette;

  switch (asset.id) {
    case 'neutral_cinema': {
      const grad = ctx.createRadialGradient(
        drawX + drawW * 0.5,
        drawY + drawH * 0.48,
        drawW * 0.05,
        drawX + drawW * 0.5,
        drawY + drawH * 0.5,
        drawW * 0.72,
      );
      grad.addColorStop(0, '#dbd3c6');
      grad.addColorStop(0.68, '#b5ac9d');
      grad.addColorStop(1, '#6f695e');
      ctx.fillStyle = grad;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      // Subtle perforated acoustic weave
      ctx.strokeStyle = 'rgba(20,18,16,0.06)';
      ctx.lineWidth = 1;
      for (let x = drawX; x < drawX + drawW; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, drawY);
        ctx.lineTo(x, drawY + drawH);
        ctx.stroke();
      }
      break;
    }

    case 'soft_cinematic_gradient': {
      const grad = ctx.createLinearGradient(drawX, drawY, drawX + drawW, drawY + drawH);
      grad.addColorStop(0, c0);
      grad.addColorStop(0.52, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      const glow = ctx.createRadialGradient(
        drawX + drawW * 0.68,
        drawY + drawH * 0.36,
        10,
        drawX + drawW * 0.68,
        drawY + drawH * 0.36,
        drawW * 0.45,
      );
      glow.addColorStop(0, 'rgba(241,233,220,0.42)');
      glow.addColorStop(1, 'rgba(241,233,220,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      break;
    }

    case 'subtle_film_test': {
      ctx.fillStyle = '#18181a';
      ctx.fillRect(drawX, drawY, drawW, drawH);
      // 11-step greyscale luminance wedge
      const stepCount = 11;
      const barY = drawY + drawH * 0.36;
      const barH = drawH * 0.28;
      const stepW = (drawW * 0.76) / stepCount;
      const startX = drawX + drawW * 0.12;
      for (let i = 0; i < stepCount; i++) {
        const v = Math.round((i / (stepCount - 1)) * 225 + 15);
        ctx.fillStyle = `rgb(${v},${Math.round(v * 0.98)},${Math.round(v * 0.94)})`;
        ctx.fillRect(startX + i * stepW, barY, stepW - 2, barH);
      }
      ctx.strokeStyle = 'rgba(198,163,106,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(drawX + 24, drawY + 20, drawW - 48, drawH - 40);
      ctx.fillStyle = '#e0c99d';
      ctx.font = '600 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CINESCOPE 35MM TONAL & FRAMING TEST · 2.39:1', w / 2, drawY + drawH * 0.24);
      break;
    }

    case 'pro_calibration_pattern': {
      ctx.fillStyle = '#0e1015';
      ctx.fillRect(drawX, drawY, drawW, drawH);
      // Precision grid
      ctx.strokeStyle = 'rgba(198,163,106,0.22)';
      ctx.lineWidth = 1;
      for (let x = drawX; x <= drawX + drawW; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, drawY);
        ctx.lineTo(x, drawY + drawH);
        ctx.stroke();
      }
      for (let y = drawY; y <= drawY + drawH; y += 48) {
        ctx.beginPath();
        ctx.moveTo(drawX, y);
        ctx.lineTo(drawX + drawW, y);
        ctx.stroke();
      }
      // Concentric optical alignment rings
      const cx = drawX + drawW / 2;
      const cy = drawY + drawH / 2;
      ctx.strokeStyle = '#c6a36a';
      ctx.lineWidth = 2;
      for (const r of [drawH * 0.16, drawH * 0.3, drawH * 0.44]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(drawX + 20, cy);
      ctx.lineTo(drawX + drawW - 20, cy);
      ctx.moveTo(cx, drawY + 20);
      ctx.lineTo(cx, drawY + drawH - 20);
      ctx.stroke();

      ctx.fillStyle = '#f1e9dc';
      ctx.font = '600 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${spec.name.toUpperCase()} · ${spec.screenWidth.toFixed(1)}m × ${spec.screenHeight.toFixed(1)}m`,
        cx,
        drawY + 42,
      );
      break;
    }

    case 'abstract_cinematic_landscape': {
      const sky = ctx.createLinearGradient(0, drawY, 0, drawY + drawH);
      sky.addColorStop(0, '#10192b');
      sky.addColorStop(0.55, '#6a3632');
      sky.addColorStop(0.82, '#d6a469');
      sky.addColorStop(1, '#1b1619');
      ctx.fillStyle = sky;
      ctx.fillRect(drawX, drawY, drawW, drawH);

      // Sun disc
      const sunGrad = ctx.createRadialGradient(
        drawX + drawW * 0.52,
        drawY + drawH * 0.62,
        6,
        drawX + drawW * 0.52,
        drawY + drawH * 0.62,
        drawH * 0.32,
      );
      sunGrad.addColorStop(0, 'rgba(255,244,218,0.92)');
      sunGrad.addColorStop(0.45, 'rgba(232,175,104,0.45)');
      sunGrad.addColorStop(1, 'rgba(232,175,104,0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(drawX, drawY, drawW, drawH);

      // Distant coastal mountain ridges
      const drawRidge = (color: string, yBase: number, amp: number, freq: number) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(drawX, drawY + drawH);
        for (let x = drawX; x <= drawX + drawW; x += 16) {
          const t = (x - drawX) / drawW;
          const y =
            drawY +
            drawH * yBase -
            Math.sin(t * Math.PI * freq) * amp -
            Math.cos(t * Math.PI * (freq * 1.9)) * (amp * 0.45);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(drawX + drawW, drawY + drawH);
        ctx.closePath();
        ctx.fill();
      };
      drawRidge('#331f24', 0.72, drawH * 0.14, 2.3);
      drawRidge('#1c1317', 0.82, drawH * 0.1, 3.1);
      drawRidge('#0c090b', 0.9, drawH * 0.06, 4.0);
      break;
    }

    case 'film_colour_composition': {
      const grad = ctx.createLinearGradient(drawX, drawY, drawX + drawW, drawY + drawH * 0.8);
      grad.addColorStop(0, '#0a1f28');
      grad.addColorStop(0.45, '#194750');
      grad.addColorStop(0.75, '#8c5a37');
      grad.addColorStop(1, '#e0b06e');
      ctx.fillStyle = grad;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      // Anamorphic horizontal bokeh flare
      const flare = ctx.createLinearGradient(drawX, 0, drawX + drawW, 0);
      flare.addColorStop(0, 'rgba(255,220,168,0)');
      flare.addColorStop(0.5, 'rgba(255,220,168,0.42)');
      flare.addColorStop(1, 'rgba(255,220,168,0)');
      ctx.fillStyle = flare;
      ctx.fillRect(drawX, drawY + drawH * 0.47, drawW, 12);
      break;
    }

    case 'dark_cinematic_scene': {
      const grad = ctx.createRadialGradient(
        drawX + drawW * 0.62,
        drawY + drawH * 0.34,
        14,
        drawX + drawW * 0.5,
        drawY + drawH * 0.5,
        drawW * 0.65,
      );
      grad.addColorStop(0, '#3c342b');
      grad.addColorStop(0.42, '#161b28');
      grad.addColorStop(1, '#08090d');
      ctx.fillStyle = grad;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      // Soft diagonal rain shafts
      ctx.strokeStyle = 'rgba(224,201,157,0.12)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 75; i++) {
        const rx = drawX + ((i * 97) % drawW);
        const ry = drawY + ((i * 53) % drawH);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 14, ry + 48);
        ctx.stroke();
      }
      break;
    }

    case 'warm_cinematic_scene': {
      const grad = ctx.createLinearGradient(drawX, drawY, drawX + drawW, drawY + drawH);
      grad.addColorStop(0, '#291313');
      grad.addColorStop(0.5, '#7c3228');
      grad.addColorStop(1, '#e8c488');
      ctx.fillStyle = grad;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      // Art Deco sunbeam fan rays
      const cx = drawX + drawW * 0.5;
      const cy = drawY + drawH * 0.92;
      ctx.strokeStyle = 'rgba(241,233,220,0.16)';
      ctx.lineWidth = 2;
      for (let a = -1.35; a <= 1.35; a += 0.15) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.sin(a) * drawW * 0.75, cy - Math.cos(a) * drawH * 1.15);
        ctx.stroke();
      }
      break;
    }

    case 'high_contrast_demo': {
      const bg = ctx.createLinearGradient(drawX, drawY, drawX + drawW, drawY + drawH);
      bg.addColorStop(0, '#070709');
      bg.addColorStop(0.55, '#191716');
      bg.addColorStop(1, '#08080a');
      ctx.fillStyle = bg;
      ctx.fillRect(drawX, drawY, drawW, drawH);

      // Luminous architectural light shaft for crisp contrast evaluation
      ctx.fillStyle = '#efe7da';
      ctx.beginPath();
      ctx.moveTo(drawX + drawW * 0.34, drawY);
      ctx.lineTo(drawX + drawW * 0.62, drawY);
      ctx.lineTo(drawX + drawW * 0.48, drawY + drawH);
      ctx.lineTo(drawX + drawW * 0.24, drawY + drawH);
      ctx.closePath();
      ctx.fill();

      const rim = ctx.createRadialGradient(
        drawX + drawW * 0.45,
        drawY + drawH * 0.5,
        10,
        drawX + drawW * 0.45,
        drawY + drawH * 0.5,
        drawW * 0.38,
      );
      rim.addColorStop(0, 'rgba(198,163,106,0.34)');
      rim.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rim;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      break;
    }

    case 'wide_format_test': {
      const grad = ctx.createLinearGradient(drawX, drawY, drawX + drawW, drawY + drawH);
      grad.addColorStop(0, '#160d12');
      grad.addColorStop(0.5, '#591e29');
      grad.addColorStop(1, '#261813');
      ctx.fillStyle = grad;
      ctx.fillRect(drawX, drawY, drawW, drawH);
      ctx.strokeStyle = 'rgba(224,201,157,0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(drawX + 18, drawY + 14, drawW - 36, drawH - 28);
      ctx.fillStyle = '#f1e9dc';
      ctx.font = '600 22px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('2.39:1 SCOPE PRESENTATION FRAME', w / 2, drawY + drawH * 0.52);
      break;
    }

    case 'premium_large_format_demo':
    default: {
      const grad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.42,
        24,
        w * 0.5,
        h * 0.5,
        drawW * 0.65,
      );
      grad.addColorStop(0, '#2a4a73');
      grad.addColorStop(0.55, '#121d30');
      grad.addColorStop(1, '#070a12');
      ctx.fillStyle = grad;
      ctx.fillRect(drawX, drawY, drawW, drawH);

      // Subtle horizon arc
      ctx.strokeStyle = 'rgba(224,201,157,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.5, drawY + drawH * 1.45, drawW * 0.72, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();

      ctx.fillStyle = '#f1e9dc';
      ctx.font = '600 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(movieTitle, w / 2, drawY + drawH * 0.48);
      ctx.fillStyle = '#e0c99d';
      ctx.font = '500 13px monospace';
      ctx.fillText(
        `${spec.format.toUpperCase()} VISUAL PREVIEW · ${spec.screenWidth.toFixed(1)}m × ${spec.screenHeight.toFixed(1)}m`,
        w / 2,
        drawY + drawH * 0.58,
      );
      break;
    }
  }

  // Subtle title watermark on non-calibration scenes
  if (
    asset.category !== 'CALIBRATION_TEST' &&
    asset.id !== 'neutral_cinema' &&
    asset.id !== 'premium_large_format_demo'
  ) {
    ctx.fillStyle = 'rgba(241,233,220,0.86)';
    ctx.font = '600 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(movieTitle, w / 2, drawY + drawH * 0.5);
    ctx.fillStyle = 'rgba(224,201,157,0.72)';
    ctx.font = '500 12px monospace';
    ctx.fillText(
      `VISUAL PREVIEW: ${asset.name.toUpperCase()}`,
      w / 2,
      drawY + drawH * 0.5 + 24,
    );
  }

  // Soft edge vignette + natural matte projection grain
  const vignette = ctx.createRadialGradient(w / 2, h / 2, drawW * 0.25, w / 2, h / 2, drawW * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(drawX, drawY, drawW, drawH);
  drawFilmGrain(ctx, w, h, 0.035);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;

  textureCache.set(cacheKey, texture);
  return texture;
}
