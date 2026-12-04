import type { AuditoriumSpec, ScreenFormat } from '../domain/types';

export type LightingPresetId =
  | 'PRE_SHOW'
  | 'CINEMA_DARK'
  | 'INTERMISSION'
  | 'INSPECTION'
  | 'IMMERSIVE_PREVIEW';

export type ScreenVisualStyleId =
  | 'IMAX_LARGE_FORMAT'
  | 'STANDARD_CINEMA'
  | 'PREMIUM_LARGE_FORMAT'
  | 'THREE_D_DEMO'
  | 'WIDESCREEN'
  | 'ULTRAWIDE'
  | 'MASKED_SCOPE';

export type VisualAssetCategory =
  | 'NEUTRAL'
  | 'CINEMATIC_SCENE'
  | 'CALIBRATION_TEST'
  | 'COLOUR_COMPOSITION'
  | 'LARGE_FORMAT_DEMO';

export interface ScreenVisualParams {
  roughness: number;
  metalness: number;
  emissiveIntensity: number;
  contentAspectRatio: number; // Preserved via letterbox/pillarbox inside physical screen; NEVER alters screen mesh!
  maskingBars: 'none' | 'scope_239' | 'flat_185' | 'imax_190';
  palette: [string, string, string];
}

export interface VisualAssetRecord {
  id: string;
  name: string;
  subtitle: string;
  category: VisualAssetCategory;
  stylePreset: ScreenVisualStyleId;
  source: 'CineScope Original Procedural Renderer';
  license: 'Original Procedural Asset — Royalty-Free Commercial Use';
  applicableFormats: ScreenFormat[];
  applicableAspectRange: [number, number];
  visualParams: ScreenVisualParams;
  qualityLevel: 'ULTRA' | 'HIGH';
  availabilityStatus: 'READY';
  accentHex: string;
  previewGradientCss: string;
}

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  shortLabel: string;
  description: string;
  exposure: number;
  bgHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyHex: number;
  keyIntensity: number;
  screenBounceHex: number;
  screenBounceIntensity: number;
  sconceLightHex: number;
  sconceLightIntensity: number;
  stepLedEmissive: number;
  sconceGlowEmissive: number;
  recessedBulbEmissive: number;
  screenEmissiveMultiplier: number;
}

const ALL_FORMATS: ScreenFormat[] = [
  'IMAX 2D',
  'IMAX 3D',
  'Dolby Atmos',
  'Dolby Cinema',
  '4DX',
  'ScreenX',
  '3D',
  '2D Standard',
];

const LARGE_FORMATS: ScreenFormat[] = ['IMAX 2D', 'IMAX 3D', 'Dolby Cinema', 'Dolby Atmos', 'ScreenX'];
const WIDE_FORMATS: ScreenFormat[] = ['Dolby Atmos', 'Dolby Cinema', '4DX', 'ScreenX', '3D', '2D Standard', 'IMAX 2D'];

/**
 * 11 genuinely distinct original procedural screen visual appearances.
 * Strictly separated from physical cinema architecture & authoritative ticketing data.
 */
export const SCREEN_VISUAL_ASSETS: VisualAssetRecord[] = [
  {
    id: 'neutral_cinema',
    name: 'Neutral Cinema Screen',
    subtitle: 'Matte silver-ivory projection surface with soft theatre vignette',
    category: 'NEUTRAL',
    stylePreset: 'STANDARD_CINEMA',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.3, 2.6],
    visualParams: {
      roughness: 0.84,
      metalness: 0.02,
      emissiveIntensity: 0.62,
      contentAspectRatio: 2.39,
      maskingBars: 'none',
      palette: ['#282521', '#d8d0c4', '#9e9587'],
    },
    qualityLevel: 'HIGH',
    availabilityStatus: 'READY',
    accentHex: '#C6A36A',
    previewGradientCss: 'radial-gradient(circle at 50% 45%, #d8d0c4 0%, #6d665b 62%, #1d1b19 100%)',
  },
  {
    id: 'soft_cinematic_gradient',
    name: 'Soft Cinematic Gradient',
    subtitle: 'Warm golden-hour horizon blended into velvet twilight',
    category: 'COLOUR_COMPOSITION',
    stylePreset: 'WIDESCREEN',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.4, 2.6],
    visualParams: {
      roughness: 0.8,
      metalness: 0.02,
      emissiveIntensity: 0.78,
      contentAspectRatio: 2.2,
      maskingBars: 'flat_185',
      palette: ['#1a1314', '#8f3b38', '#e2be86'],
    },
    qualityLevel: 'ULTRA',
    availabilityStatus: 'READY',
    accentHex: '#E0C99D',
    previewGradientCss: 'linear-gradient(135deg, #1b1315 0%, #6b2732 48%, #c6a36a 100%)',
  },
  {
    id: 'subtle_film_test',
    name: 'Subtle Film-Test Frame',
    subtitle: '35mm framing hairlines, greyscale step wedge & tonal balance',
    category: 'CALIBRATION_TEST',
    stylePreset: 'MASKED_SCOPE',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.3, 2.6],
    visualParams: {
      roughness: 0.82,
      metalness: 0.02,
      emissiveIntensity: 0.74,
      contentAspectRatio: 2.39,
      maskingBars: 'scope_239',
      palette: ['#151517', '#5a5a60', '#d4c8b0'],
    },
    qualityLevel: 'HIGH',
    availabilityStatus: 'READY',
    accentHex: '#C6A36A',
    previewGradientCss: 'linear-gradient(90deg, #151517 0%, #3d3c3a 50%, #c9bca5 100%)',
  },
  {
    id: 'pro_calibration_pattern',
    name: 'Pro Calibration Pattern',
    subtitle: 'SMPTE viewing-angle reticle, aspect guides & luminance bands',
    category: 'CALIBRATION_TEST',
    stylePreset: 'STANDARD_CINEMA',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.3, 2.6],
    visualParams: {
      roughness: 0.78,
      metalness: 0.02,
      emissiveIntensity: 0.82,
      contentAspectRatio: 1.9,
      maskingBars: 'none',
      palette: ['#0f1117', '#c6a36a', '#f1e9dc'],
    },
    qualityLevel: 'ULTRA',
    availabilityStatus: 'READY',
    accentHex: '#E0C99D',
    previewGradientCss: 'radial-gradient(circle, #2a241d 0%, #101218 70%, #090a0d 100%)',
  },
  {
    id: 'abstract_cinematic_landscape',
    name: 'Abstract Cinematic Landscape',
    subtitle: 'Layered coastal silhouettes beneath a warm twilight sky',
    category: 'CINEMATIC_SCENE',
    stylePreset: 'WIDESCREEN',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.5, 2.6],
    visualParams: {
      roughness: 0.78,
      metalness: 0.02,
      emissiveIntensity: 0.84,
      contentAspectRatio: 2.39,
      maskingBars: 'scope_239',
      palette: ['#111827', '#8c4b39', '#e6c58c'],
    },
    qualityLevel: 'ULTRA',
    availabilityStatus: 'READY',
    accentHex: '#C6A36A',
    previewGradientCss: 'linear-gradient(180deg, #172133 0%, #7d4034 55%, #121012 100%)',
  },
  {
    id: 'film_colour_composition',
    name: 'Film Colour Composition',
    subtitle: 'Anamorphic teal-and-amber theatre colour study',
    category: 'COLOUR_COMPOSITION',
    stylePreset: 'WIDESCREEN',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.5, 2.6],
    visualParams: {
      roughness: 0.79,
      metalness: 0.02,
      emissiveIntensity: 0.82,
      contentAspectRatio: 2.35,
      maskingBars: 'scope_239',
      palette: ['#0f252e', '#1e4b52', '#d99a52'],
    },
    qualityLevel: 'ULTRA',
    availabilityStatus: 'READY',
    accentHex: '#D99A52',
    previewGradientCss: 'linear-gradient(125deg, #0d262f 0%, #1f4f55 52%, #d89b54 100%)',
  },
  {
    id: 'dark_cinematic_scene',
    name: 'Dark Cinematic Scene',
    subtitle: 'Low-key noir rainlight & deep architectural chiaroscuro',
    category: 'CINEMATIC_SCENE',
    stylePreset: 'MASKED_SCOPE',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.4, 2.6],
    visualParams: {
      roughness: 0.84,
      metalness: 0.02,
      emissiveIntensity: 0.68,
      contentAspectRatio: 2.39,
      maskingBars: 'scope_239',
      palette: ['#0a0c12', '#1d2433', '#9e7c52'],
    },
    qualityLevel: 'HIGH',
    availabilityStatus: 'READY',
    accentHex: '#826747',
    previewGradientCss: 'radial-gradient(circle at 65% 35%, #3c342b 0%, #141925 48%, #090a0e 100%)',
  },
  {
    id: 'warm_cinematic_scene',
    name: 'Warm Cinematic Scene',
    subtitle: 'Golden sunlit colonnade & classic Art Deco theatre glow',
    category: 'CINEMATIC_SCENE',
    stylePreset: 'WIDESCREEN',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.4, 2.6],
    visualParams: {
      roughness: 0.78,
      metalness: 0.02,
      emissiveIntensity: 0.86,
      contentAspectRatio: 2.2,
      maskingBars: 'flat_185',
      palette: ['#2c1614', '#923d2f', '#f0cf95'],
    },
    qualityLevel: 'ULTRA',
    availabilityStatus: 'READY',
    accentHex: '#E0C99D',
    previewGradientCss: 'linear-gradient(135deg, #2b1514 0%, #8e3e2f 55%, #f0cf95 100%)',
  },
  {
    id: 'high_contrast_demo',
    name: 'High-Contrast Demo Scene',
    subtitle: 'Deep obsidian shadows vs. crisp alabaster highlights for HDR check',
    category: 'CINEMATIC_SCENE',
    stylePreset: 'THREE_D_DEMO',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: ALL_FORMATS,
    applicableAspectRange: [1.4, 2.6],
    visualParams: {
      roughness: 0.76,
      metalness: 0.02,
      emissiveIntensity: 0.88,
      contentAspectRatio: 2.0,
      maskingBars: 'none',
      palette: ['#070709', '#4a3d33', '#f5efe6'],
    },
    qualityLevel: 'ULTRA',
    availabilityStatus: 'READY',
    accentHex: '#F1E9DC',
    previewGradientCss: 'linear-gradient(140deg, #070709 0%, #2b2623 48%, #f1e9dc 100%)',
  },
  {
    id: 'wide_format_test',
    name: 'Wide-Format Scope Test',
    subtitle: '2.39:1 Cinemascope horizon framing with masking reference bars',
    category: 'LARGE_FORMAT_DEMO',
    stylePreset: 'ULTRAWIDE',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: WIDE_FORMATS,
    applicableAspectRange: [1.75, 2.65],
    visualParams: {
      roughness: 0.8,
      metalness: 0.02,
      emissiveIntensity: 0.8,
      contentAspectRatio: 2.39,
      maskingBars: 'scope_239',
      palette: ['#131015', '#5a222c', '#d4b27c'],
    },
    qualityLevel: 'HIGH',
    availabilityStatus: 'READY',
    accentHex: '#922E3A',
    previewGradientCss: 'linear-gradient(180deg, #050505 14%, #641f2b 50%, #050505 86%)',
  },
  {
    id: 'premium_large_format_demo',
    name: 'Large-Format Presentation',
    subtitle: 'Expanded 1.90:1 tall-frame visual presentation (visual preset only)',
    category: 'LARGE_FORMAT_DEMO',
    stylePreset: 'IMAX_LARGE_FORMAT',
    source: 'CineScope Original Procedural Renderer',
    license: 'Original Procedural Asset — Royalty-Free Commercial Use',
    applicableFormats: LARGE_FORMATS,
    applicableAspectRange: [1.4, 2.45],
    visualParams: {
      roughness: 0.76,
      metalness: 0.02,
      emissiveIntensity: 0.86,
      contentAspectRatio: 1.9,
      maskingBars: 'imax_190',
      palette: ['#0c1220', '#234066', '#e0c99d'],
    },
    qualityLevel: 'ULTRA',
    availabilityStatus: 'READY',
    accentHex: '#C6A36A',
    previewGradientCss: 'radial-gradient(circle at 50% 42%, #31547e 0%, #10192b 65%, #07090f 100%)',
  },
];

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  PRE_SHOW: {
    id: 'PRE_SHOW',
    label: 'Pre-Show Ambience',
    shortLabel: 'Pre-Show',
    description: 'Warm golden Art Deco sconces, welcoming house lights & illuminated step guides',
    exposure: 1.12,
    bgHex: 0x0b0a09,
    hemiSkyHex: 0x9c8b78,
    hemiGroundHex: 0x221814,
    hemiIntensity: 0.62,
    keyHex: 0xffdfba,
    keyIntensity: 1.24,
    screenBounceHex: 0xd9c3a3,
    screenBounceIntensity: 0.72,
    sconceLightHex: 0xeba152,
    sconceLightIntensity: 1.45,
    stepLedEmissive: 1.55,
    sconceGlowEmissive: 1.5,
    recessedBulbEmissive: 1.25,
    screenEmissiveMultiplier: 0.92,
  },
  CINEMA_DARK: {
    id: 'CINEMA_DARK',
    label: 'Cinema Dark',
    shortLabel: 'Cinema Dark',
    description: 'Deep darkened theatre where the projection screen dominates the space',
    exposure: 0.92,
    bgHex: 0x050506,
    hemiSkyHex: 0x3b4863,
    hemiGroundHex: 0x0c090a,
    hemiIntensity: 0.22,
    keyHex: 0xaabbe0,
    keyIntensity: 0.34,
    screenBounceHex: 0x9db8e6,
    screenBounceIntensity: 1.35,
    sconceLightHex: 0xc27730,
    sconceLightIntensity: 0.28,
    stepLedEmissive: 1.2,
    sconceGlowEmissive: 0.32,
    recessedBulbEmissive: 0.14,
    screenEmissiveMultiplier: 1.18,
  },
  INTERMISSION: {
    id: 'INTERMISSION',
    label: 'Intermission Glow',
    shortLabel: 'Intermission',
    description: 'Soft overhead chandelier-warmth and bright aisle navigation',
    exposure: 1.22,
    bgHex: 0x100e0c,
    hemiSkyHex: 0xc9b498,
    hemiGroundHex: 0x2c201b,
    hemiIntensity: 0.82,
    keyHex: 0xffe8c8,
    keyIntensity: 1.55,
    screenBounceHex: 0xe2cca8,
    screenBounceIntensity: 0.55,
    sconceLightHex: 0xf4b66c,
    sconceLightIntensity: 1.75,
    stepLedEmissive: 1.85,
    sconceGlowEmissive: 1.75,
    recessedBulbEmissive: 1.7,
    screenEmissiveMultiplier: 0.76,
  },
  INSPECTION: {
    id: 'INSPECTION',
    label: 'Architectural Inspection',
    shortLabel: 'Inspection',
    description: 'Crisp full-hall illumination to inspect row slope, aisles, exits & seating',
    exposure: 1.32,
    bgHex: 0x151413,
    hemiSkyHex: 0xe6e0d6,
    hemiGroundHex: 0x3a322c,
    hemiIntensity: 1.08,
    keyHex: 0xfff5e6,
    keyIntensity: 1.85,
    screenBounceHex: 0xf2ece1,
    screenBounceIntensity: 0.65,
    sconceLightHex: 0xffd59e,
    sconceLightIntensity: 1.5,
    stepLedEmissive: 1.4,
    sconceGlowEmissive: 1.3,
    recessedBulbEmissive: 2.0,
    screenEmissiveMultiplier: 0.8,
  },
  IMMERSIVE_PREVIEW: {
    id: 'IMMERSIVE_PREVIEW',
    label: 'Velvet Preview',
    shortLabel: 'Velvet',
    description: 'Grand cinema burgundy & antique gold atmospheric preview lighting',
    exposure: 1.04,
    bgHex: 0x090708,
    hemiSkyHex: 0x8b6e66,
    hemiGroundHex: 0x261015,
    hemiIntensity: 0.45,
    keyHex: 0xf2c997,
    keyIntensity: 0.85,
    screenBounceHex: 0xc9a882,
    screenBounceIntensity: 1.05,
    sconceLightHex: 0xd98743,
    sconceLightIntensity: 1.15,
    stepLedEmissive: 1.45,
    sconceGlowEmissive: 1.25,
    recessedBulbEmissive: 0.65,
    screenEmissiveMultiplier: 1.04,
  },
};

export const LIGHTING_PRESET_LIST: LightingPresetConfig[] = [
  LIGHTING_PRESETS.PRE_SHOW,
  LIGHTING_PRESETS.CINEMA_DARK,
  LIGHTING_PRESETS.INTERMISSION,
  LIGHTING_PRESETS.INSPECTION,
  LIGHTING_PRESETS.IMMERSIVE_PREVIEW,
];

/**
 * Filters visual assets compatible with an auditorium's actual format & physical screen aspect ratio.
 * Never suggests IMAX large-format visual presets on non-IMAX standard 2D screens so visual presets
 * never falsely imply unsupported cinema technology.
 */
export function getCompatibleVisualAssets(spec: AuditoriumSpec): VisualAssetRecord[] {
  const physicalAspect = spec.screenWidth / Math.max(0.1, spec.screenHeight);
  const compatible = SCREEN_VISUAL_ASSETS.filter((asset) => {
    const formatOk = asset.applicableFormats.includes(spec.format);
    const [minAr, maxAr] = asset.applicableAspectRange;
    const aspectOk = physicalAspect >= minAr - 0.15 && physicalAspect <= maxAr + 0.15;
    return formatOk && aspectOk;
  });

  return compatible.length > 0 ? compatible : [SCREEN_VISUAL_ASSETS[0]];
}

/**
 * Mode 1: Context-aware automatic selection that avoids immediate repetition
 * across sessions and honors an explicit saved user preference when compatible.
 */
export function selectContextAwareVariant(params: {
  spec: AuditoriumSpec;
  lastAssetId?: string | null;
  preferredAssetId?: string | null;
  seed?: number;
}): VisualAssetRecord {
  const compatible = getCompatibleVisualAssets(params.spec);

  if (params.preferredAssetId) {
    const saved = compatible.find((a) => a.id === params.preferredAssetId);
    if (saved) return saved;
  }

  const nonRepeating =
    compatible.length > 1 && params.lastAssetId
      ? compatible.filter((a) => a.id !== params.lastAssetId)
      : compatible;

  const seed =
    typeof params.seed === 'number'
      ? Math.abs(Math.floor(params.seed))
      : Math.abs(
          Array.from(params.spec.id).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) +
            Math.floor(Date.now() / 1000),
        );

  return nonRepeating[seed % nonRepeating.length] ?? compatible[0];
}

export function cycleVisualAsset(
  compatible: VisualAssetRecord[],
  currentId: string,
  direction: 'next' | 'prev' | 'shuffle',
  randomValue: number = Math.random(),
): VisualAssetRecord {
  if (compatible.length === 0) return SCREEN_VISUAL_ASSETS[0];
  if (compatible.length === 1) return compatible[0];

  const idx = Math.max(
    0,
    compatible.findIndex((a) => a.id === currentId),
  );

  if (direction === 'next') {
    return compatible[(idx + 1) % compatible.length];
  }
  if (direction === 'prev') {
    return compatible[(idx - 1 + compatible.length) % compatible.length];
  }

  const others = compatible.filter((a) => a.id !== currentId);
  const pickIdx = Math.min(others.length - 1, Math.floor(Math.abs(randomValue) * others.length));
  return others[pickIdx] ?? compatible[0];
}

/**
 * Computes aspect-preserving content rectangle inside a fixed physical screen canvas
 * (letterboxing/pillarboxing) WITHOUT EVER altering the physical screen geometry!
 */
export function computeScreenContentFit(
  canvasWidth: number,
  canvasHeight: number,
  contentAspect: number,
): { drawX: number; drawY: number; drawW: number; drawH: number; letterboxed: boolean; pillarboxed: boolean } {
  const screenAspect = canvasWidth / Math.max(1, canvasHeight);
  if (Math.abs(screenAspect - contentAspect) < 0.04) {
    return {
      drawX: 0,
      drawY: 0,
      drawW: canvasWidth,
      drawH: canvasHeight,
      letterboxed: false,
      pillarboxed: false,
    };
  }

  if (contentAspect > screenAspect) {
    // Content is wider than physical screen -> horizontal letterbox bars top & bottom
    const drawW = canvasWidth;
    const drawH = Math.round(canvasWidth / contentAspect);
    const drawY = Math.round((canvasHeight - drawH) / 2);
    return { drawX: 0, drawY, drawW, drawH, letterboxed: true, pillarboxed: false };
  }

  // Content is narrower than physical screen -> pillarbox bars left & right
  const drawH = canvasHeight;
  const drawW = Math.round(canvasHeight * contentAspect);
  const drawX = Math.round((canvasWidth - drawW) / 2);
  return { drawX, drawY: 0, drawW, drawH, letterboxed: false, pillarboxed: true };
}
