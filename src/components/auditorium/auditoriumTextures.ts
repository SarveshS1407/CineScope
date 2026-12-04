import * as THREE from 'three';
import type { AuditoriumSpec } from '../../domain/types';
import {
  AUDITORIUM_DESIGN_TEMPLATES,
  resolveWebglPosterSrc,
  type AuditoriumDesignTemplate,
} from '../../engine/auditoriumDesignTemplates';

export interface ScreeningScreenMeta {
  cinemaName?: string;
  screenName?: string;
  format?: string;
  language?: string;
  showtime?: string;
  date?: string;
  posterUrl?: string | null;
  designTemplate?: AuditoriumDesignTemplate;
}

/**
 * Tileable plush velvet / quilted upholstery bump map with subtle vertical
 * stitch channels so cinema seats catch soft glancing light cleanly.
 */
export function createVelvetStitchBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Fine woven velvet micro-grain
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hash = ((x * 374761393 + y * 668265263) ^ (x * y * 13)) & 255;
      const weave = ((x + y) % 2 === 0 ? 5 : -5) + ((hash % 24) - 12);
      // Soft vertical channel quilting grooves at x = 64, 128, 192
      const channelDist = Math.min(
        Math.abs((x % 64) - 0),
        Math.abs((x % 64) - 64),
      );
      const seamDip = channelDist < 3 ? -(3 - channelDist) * 14 : 0;
      // Micro stitch dashes along seam edge
      const stitchDot = channelDist === 3 && y % 8 < 4 ? -12 : 0;
      const v = Math.max(0, Math.min(255, 128 + weave + seamDip + stitchDot));
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 6 ? clean : '141218', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Multiplex dark acoustic carpet color + bump texture pair tailored to each auditorium design template.
 */
export function createCarpetTextures(
  maxAnisotropy: number,
  template: AuditoriumDesignTemplate = AUDITORIUM_DESIGN_TEMPLATES[0],
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const [br, bg, bb] = hexToRgbTuple(template.carpetBaseHex);
  const [ar, ag, ab] = hexToRgbTuple(template.carpetAccentHex);

  cCtx.fillStyle = template.carpetBaseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const n = ((x * 19 + y * 31) ^ (x * 7)) & 31;
      let isPattern = false;
      if (template.carpetPattern === 'diamond') {
        const dx = Math.abs((x % 32) - 16);
        const dy = Math.abs((y % 32) - 16);
        isPattern = Math.abs(dx + dy - 14) <= 2;
      } else if (template.carpetPattern === 'linear') {
        isPattern = x % 24 < 4 || (y % 48 < 4 && (x % 48) < 20);
      } else if (template.carpetPattern === 'deco') {
        const mx = x % 32;
        const my = y % 32;
        isPattern =
          my < 4 ||
          Math.abs(mx - 16) === Math.floor(my * 0.5) ||
          (mx % 16 === 0 && my < 16);
      } else {
        isPattern = (x + y) % 32 < 4 || Math.abs((x % 32) - (y % 32)) < 2;
      }

      if (isPattern) {
        cCtx.fillStyle = `rgb(${Math.min(255, ar + (n % 8))}, ${Math.min(255, ag + (n % 6))}, ${Math.min(255, ab + (n % 8))})`;
        bCtx.fillStyle = `rgb(${146 + (n % 16)}, ${146 + (n % 16)}, ${146 + (n % 16)})`;
      } else {
        cCtx.fillStyle = `rgb(${Math.min(255, br + (n % 6))}, ${Math.min(255, bg + (n % 6))}, ${Math.min(255, bb + (n % 6))})`;
        bCtx.fillStyle = `rgb(${112 + (n % 20)}, ${112 + (n % 20)}, ${112 + (n % 20)})`;
      }
      cCtx.fillRect(x, y, 4, 4);
      bCtx.fillRect(x, y, 4, 4);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 8);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Fluted acoustic fabric wall panel texture for cinema side walls tailored to each auditorium design template.
 */
export function createAcousticWallTexture(
  maxAnisotropy: number,
  template: AuditoriumDesignTemplate = AUDITORIUM_DESIGN_TEMPLATES[0],
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = template.wallRibDarkHex;
  cCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, w, h);

  const ribPitch = template.architecturalStyle === 'minimalist' ? 32 : 16;
  for (let x = 0; x < w; x += ribPitch) {
    const grad = cCtx.createLinearGradient(x, 0, x + ribPitch, 0);
    grad.addColorStop(0, template.wallRibDarkHex);
    grad.addColorStop(0.25, template.wallRibLightHex);
    grad.addColorStop(0.75, template.wallRibMidHex);
    grad.addColorStop(1, template.wallRibDarkHex);
    cCtx.fillStyle = grad;
    cCtx.fillRect(x, 0, ribPitch, h);

    const bGrad = bCtx.createLinearGradient(x, 0, x + ribPitch, 0);
    bGrad.addColorStop(0, '#363636');
    bGrad.addColorStop(0.3, '#d4d4d4');
    bGrad.addColorStop(0.7, '#c2c2c2');
    bGrad.addColorStop(1, '#303030');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(x, 0, ribPitch, h);
  }

  // Subtle horizontal architectural panel reveal
  cCtx.fillStyle = 'rgba(0,0,0,0.32)';
  cCtx.fillRect(0, 126, w, 4);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Soft radial ambient-occlusion contact shadow disc for grounding every cinema seat.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.58, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Illuminated emergency EXIT doorway sign texture.
 */
export function createExitSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#071f14';
  ctx.fillRect(0, 0, 160, 56);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 152, 48);
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', 80, 29);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Illuminated row-letter plaque mounted on aisle riser ends.
 */
export function createRowMarkerTexture(
  rowLetter: string,
  accentHex: string = '#D6B56D',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d0d11';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 56, 56);
  ctx.fillStyle = '#F4F1EB';
  ctx.font = '700 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rowLetter, 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['FEATURE PRESENTATION'];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (clipped.length > 3 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped.length < rest.length ? `${clipped}…` : clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Cinematic pre-show theatre projection screen displaying:
 * - Genuine movie poster artwork (via allowlisted `/api/poster-proxy` or local asset) in a crisp theatrical frame
 * - Atmospheric color-matched ambient poster backdrop bleed
 * - Movie title, screening format, language, cinema name, screen label & showtime
 */
export function createCinematicScreenTexture(
  movieTitle: string,
  movieTagline: string | undefined,
  spec: AuditoriumSpec,
  backdropUrl: string | undefined,
  maxAnisotropy: number,
  onTextureUpdated?: (posterLoaded: boolean) => void,
  screeningMeta?: ScreeningScreenMeta,
): THREE.CanvasTexture {
  const W = 1280;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const template = screeningMeta?.designTemplate ?? AUDITORIUM_DESIGN_TEMPLATES[0];
  const accentHex = template.screenAccentHex || '#D6B56D';
  const formatText = (screeningMeta?.format || spec.format || '2D').toUpperCase();
  const languageText = (screeningMeta?.language || '').trim().toUpperCase();
  const cinemaName = (screeningMeta?.cinemaName || movieTagline?.split('·')[0] || spec.name).trim();
  const screenName = (screeningMeta?.screenName || spec.name).trim();
  const showtimeText = [screeningMeta?.showtime, screeningMeta?.date].filter(Boolean).join('  ·  ');

  const drawFrame = (posterImg?: HTMLImageElement) => {
    const hasPoster = Boolean(posterImg && posterImg.naturalWidth > 0 && posterImg.naturalHeight > 0);

    // 1. Deep matte screen velvet base
    ctx.fillStyle = '#070709';
    ctx.fillRect(0, 0, W, H);

    // 2. Projected aspect masking bars
    const barH = /imax/i.test(formatText) ? 20 : 38;
    const activeH = H - barH * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, barH, W, activeH);
    ctx.clip();

    // 3. Atmospheric background canvas (blurred poster ambient color bleed if poster loaded)
    if (hasPoster && posterImg) {
      ctx.save();
      const coverScale = Math.max(W / posterImg.naturalWidth, activeH / posterImg.naturalHeight) * 1.15;
      const bw = posterImg.naturalWidth * coverScale;
      const bh = posterImg.naturalHeight * coverScale;
      ctx.filter = 'blur(26px) saturate(1.18) brightness(0.42)';
      ctx.drawImage(posterImg, (W - bw) / 2, barH + (activeH - bh) / 2, bw, bh);
      ctx.restore();

      // Deep editorial directional scrim so left poster glows and right typography is ultra-legible
      const scrim = ctx.createLinearGradient(0, 0, W, 0);
      scrim.addColorStop(0, 'rgba(11, 11, 12, 0.56)');
      scrim.addColorStop(0.36, 'rgba(11, 11, 12, 0.44)');
      scrim.addColorStop(0.62, 'rgba(11, 11, 12, 0.78)');
      scrim.addColorStop(1, 'rgba(11, 11, 12, 0.92)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, barH, W, activeH);
    } else {
      const bg = ctx.createRadialGradient(W * 0.32, H * 0.48, 30, W * 0.5, H * 0.5, W * 0.68);
      bg.addColorStop(0, '#26232a');
      bg.addColorStop(0.45, '#151519');
      bg.addColorStop(1, '#09090c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, barH, W, activeH);

      const bloom = ctx.createRadialGradient(W * 0.28, H * 0.5, 10, W * 0.28, H * 0.5, 420);
      bloom.addColorStop(0, template.screenGlowRgba);
      bloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, barH, W, activeH);
    }

    // Subtle silver-screen optical horizon sheen
    const sheen = ctx.createLinearGradient(0, H * 0.46, 0, H * 0.56);
    sheen.addColorStop(0, 'rgba(244, 241, 235, 0)');
    sheen.addColorStop(0.5, 'rgba(244, 241, 235, 0.045)');
    sheen.addColorStop(1, 'rgba(244, 241, 235, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, H * 0.46, W, H * 0.1);

    // 4. Genuine Framed Movie Poster on Left Stage (clean 2:3 proportion preserved)
    const posterH = Math.round(activeH * 0.8);
    const posterW = Math.round(posterH * 0.667);
    const posterX = 96;
    const posterY = Math.round(barH + (activeH - posterH) / 2);

    // Soft elevated drop shadow behind framed poster
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#141416';
    ctx.fillRect(posterX - 4, posterY - 4, posterW + 8, posterH + 8);
    ctx.restore();

    if (hasPoster && posterImg) {
      // Preserve natural aspect ratio cleanly inside poster frame (cover-crop without stretching)
      ctx.save();
      ctx.beginPath();
      ctx.rect(posterX, posterY, posterW, posterH);
      ctx.clip();
      const imgAspect = posterImg.naturalWidth / posterImg.naturalHeight;
      const boxAspect = posterW / posterH;
      let drawW = posterW;
      let drawH = posterH;
      let drawX = posterX;
      let drawY = posterY;
      if (imgAspect > boxAspect) {
        drawW = posterH * imgAspect;
        drawX = posterX - (drawW - posterW) / 2;
      } else {
        drawH = posterW / imgAspect;
        drawY = posterY - (drawH - posterH) / 2;
      }
      ctx.drawImage(posterImg, drawX, drawY, drawW, drawH);
      ctx.restore();
    } else {
      // Curated theatrical poster frame placeholder while image streams in
      const pGrad = ctx.createLinearGradient(posterX, posterY, posterX + posterW, posterY + posterH);
      pGrad.addColorStop(0, '#242429');
      pGrad.addColorStop(0.55, '#18151a');
      pGrad.addColorStop(1, '#0d0d10');
      ctx.fillStyle = pGrad;
      ctx.fillRect(posterX, posterY, posterW, posterH);

      // Subtle CineScope C aperture mark inside poster frame
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(posterX + posterW / 2, posterY + posterH * 0.44, 42, 0.68, Math.PI * 2 - 0.68);
      ctx.stroke();

      ctx.fillStyle = '#F4F1EB';
      ctx.font = '700 22px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fallbackLines = wrapCanvasLines(ctx, movieTitle.toUpperCase(), posterW - 36, 3);
      fallbackLines.forEach((line, idx) => {
        ctx.fillText(line, posterX + posterW / 2, posterY + posterH * 0.66 + idx * 28);
      });
    }

    // Crisp champagne-accent outer hairline around the poster frame
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2;
    ctx.strokeRect(posterX - 2, posterY - 2, posterW + 4, posterH + 4);
    ctx.globalAlpha = 1;

    // 5. Right-Side Editorial Screening Info Composition
    const infoX = posterX + posterW + 66;
    const infoMaxW = W - infoX - 84;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // Top eyebrow: NOW PREVIEWING · FORMAT · LANGUAGE
    const eyebrowParts = ['CINESCOPE PREVIEW', formatText, languageText].filter(Boolean);
    ctx.fillStyle = accentHex;
    ctx.font = '600 18px monospace';
    ctx.fillText(eyebrowParts.join('  ·  '), infoX, barH + activeH * 0.21);

    // Thin horizontal gold accent rule
    const ruleGrad = ctx.createLinearGradient(infoX, 0, infoX + 260, 0);
    ruleGrad.addColorStop(0, accentHex);
    ruleGrad.addColorStop(1, 'rgba(214, 181, 109, 0)');
    ctx.fillStyle = ruleGrad;
    ctx.fillRect(infoX, barH + activeH * 0.265, 260, 2);

    // Editorial Movie Title (auto-wrapped up to 2 clean lines)
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#F4F1EB';
    ctx.font = '700 50px Georgia, serif';
    const titleLines = wrapCanvasLines(ctx, movieTitle, infoMaxW, 2);
    const titleBaseY = titleLines.length === 1 ? barH + activeH * 0.41 : barH + activeH * 0.37;
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, infoX, titleBaseY + idx * 60);
    });
    ctx.restore();

    // Cinema Name & Physical Screen
    const metaStartY = titleLines.length === 1 ? barH + activeH * 0.56 : barH + activeH * 0.61;
    ctx.fillStyle = '#E4E0D8';
    ctx.font = '600 24px sans-serif';
    const venueLine =
      cinemaName.toLowerCase().includes(screenName.toLowerCase())
        ? cinemaName
        : `${cinemaName}  ·  ${screenName}`;
    const venueClipped = venueLine.length > 48 ? `${venueLine.slice(0, 47)}…` : venueLine;
    ctx.fillText(venueClipped, infoX, metaStartY);

    // Showtime & Date line
    if (showtimeText) {
      ctx.fillStyle = accentHex;
      ctx.font = '600 21px monospace';
      ctx.fillText(showtimeText, infoX, metaStartY + 42);
    }

    // Auditorium Architecture Style & Optical Footer
    ctx.fillStyle = 'rgba(164, 162, 160, 0.85)';
    ctx.font = '500 15px monospace';
    ctx.fillText(
      `${template.name.toUpperCase()}  ·  ${spec.screenWidth.toFixed(1)}M × ${spec.screenHeight.toFixed(1)}M SCREEN`,
      infoX,
      barH + activeH * 0.84,
    );

    // Subtle projector lens edge vignetting
    const edgeVig = ctx.createLinearGradient(0, 0, W, 0);
    edgeVig.addColorStop(0, 'rgba(0,0,0,0.44)');
    edgeVig.addColorStop(0.06, 'rgba(0,0,0,0)');
    edgeVig.addColorStop(0.94, 'rgba(0,0,0,0)');
    edgeVig.addColorStop(1, 'rgba(0,0,0,0.44)');
    ctx.fillStyle = edgeVig;
    ctx.fillRect(0, barH, W, activeH);

    ctx.restore();

    // Clean matte velvet letterbox borders
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, W, barH);
    ctx.fillRect(0, H - barH, W, barH);
  };

  // Draw instant synchronous pre-show frame on frame 0
  drawFrame();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  // Progressively load & composite genuine movie poster via allowlisted same-origin proxy
  const candidateUrl = screeningMeta?.posterUrl || backdropUrl;
  const resolvedPosterSrc = resolveWebglPosterSrc(candidateUrl);
  if (resolvedPosterSrc) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        drawFrame(img);
        tex.needsUpdate = true;
        onTextureUpdated?.(true);
      }
    };
    img.onerror = () => {
      onTextureUpdated?.(false);
    };
    img.src = resolvedPosterSrc;
  }

  return tex;
}

/**
 * Optional technical optical calibration screen texture (activated on demand for
 * geometry & perspective verification).
 */
export function createCalibrationScreenTexture(
  movieTitle: string,
  spec: AuditoriumSpec,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const W = 1280;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 700);
  grad.addColorStop(0, '#252836');
  grad.addColorStop(0.65, '#151721');
  grad.addColorStop(1, '#0c0d13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Metric calibration grid
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1;
  for (let x = 64; x < W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 64; y < H; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // 1.85:1 outer & 2.39:1 scope inner reference frames
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 36, W - 84, H - 72);

  ctx.strokeStyle = 'rgba(216, 52, 64, 0.78)';
  ctx.setLineDash([14, 9]);
  ctx.strokeRect(42, 92, W - 84, H - 184);
  ctx.setLineDash([]);

  // Center optical reticle
  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 96, H / 2);
  ctx.lineTo(W / 2 + 96, H / 2);
  ctx.moveTo(W / 2, H / 2 - 96);
  ctx.lineTo(W / 2, H / 2 + 96);
  ctx.stroke();

  // Corner registration circles
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (const [cx, cy] of [
    [62, 56],
    [W - 62, 56],
    [62, H - 56],
    [W - 62, H - 56],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#D93B47';
  ctx.font = '600 20px monospace';
  ctx.fillText('TECHNICAL CALIBRATION OVERLAY · SMPTE PERSPECTIVE GRID', W / 2, 168);

  ctx.fillStyle = '#F5F5F7';
  ctx.font = '700 44px sans-serif';
  const shortTitle = movieTitle.length > 32 ? `${movieTitle.slice(0, 31)}…` : movieTitle;
  ctx.fillText(shortTitle, W / 2, H / 2 - 6);

  ctx.fillStyle = '#B8BAC6';
  ctx.font = '500 22px monospace';
  ctx.fillText(
    `${spec.format} · ${spec.screenWidth.toFixed(1)}m × ${spec.screenHeight.toFixed(1)}m · SLOPE ${spec.floorSlopeDeg}°`,
    W / 2,
    H / 2 + 54,
  );

  ctx.fillStyle =
    spec.reconstructionConfidence === 'VERIFIED' ? '#E8B85C' : 'rgba(255,255,255,0.72)';
  ctx.font = '600 17px monospace';
  const confText =
    spec.reconstructionConfidence === 'VERIFIED'
      ? 'VERIFIED DEMO GEOMETRY PROFILE'
      : `RECONSTRUCTION TIER: ${spec.reconstructionConfidence.replace('_', ' ')}`;
  ctx.fillText(confText, W / 2, H - 122);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
