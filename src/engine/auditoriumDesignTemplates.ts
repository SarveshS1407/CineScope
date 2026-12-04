export type AuditoriumDesignTemplateId =
  | 'classic-velvet'
  | 'imax-obsidian'
  | 'luxury-gold'
  | 'modern-minimalist'
  | 'dolby-midnight'
  | 'art-deco-royal';

export type AuditoriumArchitecturalStyle =
  | 'classic'
  | 'imax'
  | 'luxury'
  | 'minimalist'
  | 'dolby'
  | 'artdeco';

export interface AuditoriumDesignTemplate {
  id: AuditoriumDesignTemplateId;
  name: string;
  shortName: string;
  tagline: string;
  architecturalStyle: AuditoriumArchitecturalStyle;
  accentHex: string;
  secondaryAccentHex: string;
  previewSwatchCss: string;

  // Floor & Carpet
  carpetBaseHex: string;
  carpetAccentHex: string;
  carpetPattern: 'geometric' | 'diamond' | 'linear' | 'deco';
  aisleRunnerHex: number;

  // Walls, Acoustic Panels & Trim
  wallBaseHex: number;
  wallPanelTintHex: number;
  wallRibDarkHex: string;
  wallRibMidHex: string;
  wallRibLightHex: string;
  dadoWoodHex: number;
  trimMetalHex: number;
  trimRoughness: number;
  trimMetalness: number;

  // Stage, Proscenium & Ceiling
  velvetCurtainHex: number;
  stageHex: number;
  ceilingDeckHex: number;
  ceilingBeamHex: number;

  // Architectural Illumination
  stepLedColorHex: number;
  stepLedEmissiveHex: number;
  sconceColorHex: number;
  sconceEmissiveHex: number;
  sconceLightHex: number;
  recessedBulbColorHex: number;
  recessedBulbEmissiveHex: number;

  // Seating Metal Trim & Screen Accent
  seatAccentMetalHex: number;
  screenAccentHex: string;
  screenGlowRgba: string;
}

export const AUDITORIUM_DESIGN_TEMPLATES: AuditoriumDesignTemplate[] = [
  {
    id: 'classic-velvet',
    name: 'Classic Velvet Grand',
    shortName: 'Classic Velvet',
    tagline: 'Deep burgundy proscenium drapery, walnut dado rails & warm amber sconces',
    architecturalStyle: 'classic',
    accentHex: '#803C48',
    secondaryAccentHex: '#D6B56D',
    previewSwatchCss: 'linear-gradient(135deg, #2b1017 0%, #803C48 52%, #D6B56D 100%)',
    carpetBaseHex: '#171115',
    carpetAccentHex: '#2f161f',
    carpetPattern: 'geometric',
    aisleRunnerHex: 0x26131a,
    wallBaseHex: 0x161214,
    wallPanelTintHex: 0xe6dad0,
    wallRibDarkHex: '#100c0f',
    wallRibMidHex: '#24181e',
    wallRibLightHex: '#2c1e24',
    dadoWoodHex: 0x2a1812,
    trimMetalHex: 0xc9a86a,
    trimRoughness: 0.34,
    trimMetalness: 0.8,
    velvetCurtainHex: 0x451420,
    stageHex: 0x120d0e,
    ceilingDeckHex: 0x0c0b0e,
    ceilingBeamHex: 0x18151a,
    stepLedColorHex: 0xffd28e,
    stepLedEmissiveHex: 0xf09b3e,
    sconceColorHex: 0xffd9a8,
    sconceEmissiveHex: 0xe28d3a,
    sconceLightHex: 0xffaa56,
    recessedBulbColorHex: 0xffe4bc,
    recessedBulbEmissiveHex: 0xd98a3c,
    seatAccentMetalHex: 0xb69560,
    screenAccentHex: '#D6B56D',
    screenGlowRgba: 'rgba(182, 74, 92, 0.24)',
  },
  {
    id: 'imax-obsidian',
    name: 'IMAX Obsidian Precision',
    shortName: 'IMAX Obsidian',
    tagline: 'Monolithic obsidian acoustics, brushed titanium baffles & glacier-blue step guides',
    architecturalStyle: 'imax',
    accentHex: '#60A5FA',
    secondaryAccentHex: '#CBD5E1',
    previewSwatchCss: 'linear-gradient(135deg, #0b0e14 0%, #1e293b 55%, #60A5FA 100%)',
    carpetBaseHex: '#0f1218',
    carpetAccentHex: '#1a2333',
    carpetPattern: 'linear',
    aisleRunnerHex: 0x131a26,
    wallBaseHex: 0x0d1016,
    wallPanelTintHex: 0xd6dfec,
    wallRibDarkHex: '#090b10',
    wallRibMidHex: '#161c26',
    wallRibLightHex: '#1f2836',
    dadoWoodHex: 0x141922,
    trimMetalHex: 0x94a3b8,
    trimRoughness: 0.28,
    trimMetalness: 0.88,
    velvetCurtainHex: 0x0c111a,
    stageHex: 0x0b0e14,
    ceilingDeckHex: 0x07090e,
    ceilingBeamHex: 0x131823,
    stepLedColorHex: 0x93c5fd,
    stepLedEmissiveHex: 0x3b82f6,
    sconceColorHex: 0xdbeafe,
    sconceEmissiveHex: 0x60a5fa,
    sconceLightHex: 0x82b4f8,
    recessedBulbColorHex: 0xe2e8f0,
    recessedBulbEmissiveHex: 0x93c5fd,
    seatAccentMetalHex: 0x94a3b8,
    screenAccentHex: '#7DD3FC',
    screenGlowRgba: 'rgba(59, 130, 246, 0.24)',
  },
  {
    id: 'luxury-gold',
    name: 'Luxury Gold Lounge',
    shortName: 'Luxury Gold',
    tagline: 'Espresso architectural ribs, champagne-gold lit pilasters & warm VIP crown coves',
    architecturalStyle: 'luxury',
    accentHex: '#D6B56D',
    secondaryAccentHex: '#F4F1EB',
    previewSwatchCss: 'linear-gradient(135deg, #1b1510 0%, #4b3923 48%, #D6B56D 100%)',
    carpetBaseHex: '#181410',
    carpetAccentHex: '#2f2518',
    carpetPattern: 'diamond',
    aisleRunnerHex: 0x241c13,
    wallBaseHex: 0x17130f,
    wallPanelTintHex: 0xf2e4cc,
    wallRibDarkHex: '#120e0b',
    wallRibMidHex: '#261e16',
    wallRibLightHex: '#33281d',
    dadoWoodHex: 0x332214,
    trimMetalHex: 0xd6b56d,
    trimRoughness: 0.24,
    trimMetalness: 0.9,
    velvetCurtainHex: 0x261a11,
    stageHex: 0x14100c,
    ceilingDeckHex: 0x0d0b09,
    ceilingBeamHex: 0x1f1913,
    stepLedColorHex: 0xffe4a8,
    stepLedEmissiveHex: 0xd6b56d,
    sconceColorHex: 0xfff0cc,
    sconceEmissiveHex: 0xd6b56d,
    sconceLightHex: 0xf5cc7a,
    recessedBulbColorHex: 0xffedc4,
    recessedBulbEmissiveHex: 0xd6b56d,
    seatAccentMetalHex: 0xd6b56d,
    screenAccentHex: '#D6B56D',
    screenGlowRgba: 'rgba(214, 181, 109, 0.26)',
  },
  {
    id: 'modern-minimalist',
    name: 'Modern Minimalist Slate',
    shortName: 'Modern Slate',
    tagline: 'Clean architectural basalt planes, anodized silver lines & soft warm-white coves',
    architecturalStyle: 'minimalist',
    accentHex: '#E5E7EB',
    secondaryAccentHex: '#D6B56D',
    previewSwatchCss: 'linear-gradient(135deg, #141416 0%, #27272d 55%, #a1a1aa 100%)',
    carpetBaseHex: '#141417',
    carpetAccentHex: '#202026',
    carpetPattern: 'linear',
    aisleRunnerHex: 0x1b1b20,
    wallBaseHex: 0x141418,
    wallPanelTintHex: 0xdcdce2,
    wallRibDarkHex: '#101014',
    wallRibMidHex: '#1e1e24',
    wallRibLightHex: '#26262e',
    dadoWoodHex: 0x1c1c21,
    trimMetalHex: 0xb8bcc6,
    trimRoughness: 0.36,
    trimMetalness: 0.72,
    velvetCurtainHex: 0x141418,
    stageHex: 0x101013,
    ceilingDeckHex: 0x0b0b0d,
    ceilingBeamHex: 0x18181d,
    stepLedColorHex: 0xf4f1eb,
    stepLedEmissiveHex: 0xd6cfc2,
    sconceColorHex: 0xf8f6f2,
    sconceEmissiveHex: 0xded8ce,
    sconceLightHex: 0xefe7da,
    recessedBulbColorHex: 0xf7f5f0,
    recessedBulbEmissiveHex: 0xd6cfc2,
    seatAccentMetalHex: 0xa1a1aa,
    screenAccentHex: '#E4E4E7',
    screenGlowRgba: 'rgba(228, 228, 231, 0.16)',
  },
  {
    id: 'dolby-midnight',
    name: 'Dolby Midnight Acoustic',
    shortName: 'Dolby Midnight',
    tagline: 'Deep midnight acoustic walls, signature sapphire light blades & cinema-black ceiling',
    architecturalStyle: 'dolby',
    accentHex: '#38BDF8',
    secondaryAccentHex: '#818CF8',
    previewSwatchCss: 'linear-gradient(135deg, #070a14 0%, #162447 52%, #38BDF8 100%)',
    carpetBaseHex: '#0d101a',
    carpetAccentHex: '#15203a',
    carpetPattern: 'diamond',
    aisleRunnerHex: 0x11192e,
    wallBaseHex: 0x0b0e18,
    wallPanelTintHex: 0xcbd5f0,
    wallRibDarkHex: '#070a12',
    wallRibMidHex: '#121a2f',
    wallRibLightHex: '#1a2542',
    dadoWoodHex: 0x101628,
    trimMetalHex: 0x64748b,
    trimRoughness: 0.25,
    trimMetalness: 0.86,
    velvetCurtainHex: 0x0a0f1f,
    stageHex: 0x080b14,
    ceilingDeckHex: 0x05070d,
    ceilingBeamHex: 0x0f1526,
    stepLedColorHex: 0x7dd3fc,
    stepLedEmissiveHex: 0x0ea5e9,
    sconceColorHex: 0xbae6fd,
    sconceEmissiveHex: 0x38bdf8,
    sconceLightHex: 0x5bbff7,
    recessedBulbColorHex: 0xcaeaff,
    recessedBulbEmissiveHex: 0x38bdf8,
    seatAccentMetalHex: 0x7a92b8,
    screenAccentHex: '#38BDF8',
    screenGlowRgba: 'rgba(14, 165, 233, 0.24)',
  },
  {
    id: 'art-deco-royal',
    name: 'Art Deco Royal',
    shortName: 'Art Deco Royal',
    tagline: 'Deep emerald-charcoal bays, stepped brass geometry & ruby-velvet stage surround',
    architecturalStyle: 'artdeco',
    accentHex: '#3C9B78',
    secondaryAccentHex: '#D6B56D',
    previewSwatchCss: 'linear-gradient(135deg, #0d1d18 0%, #1d4a3a 48%, #D6B56D 100%)',
    carpetBaseHex: '#101815',
    carpetAccentHex: '#1d332a',
    carpetPattern: 'deco',
    aisleRunnerHex: 0x152721,
    wallBaseHex: 0x0f1714,
    wallPanelTintHex: 0xdbe8df,
    wallRibDarkHex: '#0a120f',
    wallRibMidHex: '#172922',
    wallRibLightHex: '#20382f',
    dadoWoodHex: 0x1e1812,
    trimMetalHex: 0xd6b56d,
    trimRoughness: 0.28,
    trimMetalness: 0.88,
    velvetCurtainHex: 0x38131d,
    stageHex: 0x101311,
    ceilingDeckHex: 0x090e0c,
    ceilingBeamHex: 0x13201b,
    stepLedColorHex: 0xf4d692,
    stepLedEmissiveHex: 0xd6b56d,
    sconceColorHex: 0xffe4ad,
    sconceEmissiveHex: 0xd6b56d,
    sconceLightHex: 0xefc372,
    recessedBulbColorHex: 0xffe9be,
    recessedBulbEmissiveHex: 0xd6b56d,
    seatAccentMetalHex: 0xd6b56d,
    screenAccentHex: '#D6B56D',
    screenGlowRgba: 'rgba(60, 155, 120, 0.22)',
  },
];

export function getAuditoriumDesignTemplateById(
  id: AuditoriumDesignTemplateId | string | null | undefined,
): AuditoriumDesignTemplate {
  return (
    AUDITORIUM_DESIGN_TEMPLATES.find((t) => t.id === id) ?? AUDITORIUM_DESIGN_TEMPLATES[0]
  );
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

/**
 * Context-aware deterministic auditorium design template assignment.
 * Matches premium cinema formats/brands to fitting architectural atmospheres
 * while distributing standard screens across varied templates so halls feel distinct.
 */
export function selectAuditoriumDesignTemplate(params: {
  cinemaName?: string | null;
  format?: string | null;
  auditoriumId?: string | null;
  screenName?: string | null;
}): AuditoriumDesignTemplate {
  const name = `${params.cinemaName ?? ''} ${params.screenName ?? ''}`.toLowerCase();
  const format = (params.format ?? '').toLowerCase();

  if (/\bimax\b/.test(format) || /\bimax\b/.test(name)) {
    return getAuditoriumDesignTemplateById('imax-obsidian');
  }
  if (/\b(luxe|director'?s?\s*cut|insignia|gold\s*class|maison|vip|club)\b/.test(name)) {
    return getAuditoriumDesignTemplateById('luxury-gold');
  }
  if (/\bdolby\b/.test(format) || /\batmos\b/.test(format) || /\bdolby\b/.test(name)) {
    return getAuditoriumDesignTemplateById('dolby-midnight');
  }
  if (/\b(sathyam|escape|devi|palazzo|heritage|regal|maratha|liberty|royal|sangam)\b/.test(name)) {
    return getAuditoriumDesignTemplateById('art-deco-royal');
  }

  // Deterministic distribution across the non-IMAX/non-Dolby templates so different halls look distinct
  const generalPool: AuditoriumDesignTemplateId[] = [
    'classic-velvet',
    'modern-minimalist',
    'art-deco-royal',
    'luxury-gold',
    'dolby-midnight',
  ];
  const seedKey = `${params.cinemaName ?? ''}|${params.auditoriumId ?? ''}|${params.screenName ?? ''}`.trim();
  const idx = stableHash(seedKey || 'default-hall') % generalPool.length;
  return getAuditoriumDesignTemplateById(generalPool[idx]);
}

export function cycleAuditoriumDesignTemplate(
  currentId: AuditoriumDesignTemplateId,
  direction: 'next' | 'prev',
): AuditoriumDesignTemplate {
  const idx = Math.max(
    0,
    AUDITORIUM_DESIGN_TEMPLATES.findIndex((t) => t.id === currentId),
  );
  const nextIdx =
    direction === 'next'
      ? (idx + 1) % AUDITORIUM_DESIGN_TEMPLATES.length
      : (idx - 1 + AUDITORIUM_DESIGN_TEMPLATES.length) % AUDITORIUM_DESIGN_TEMPLATES.length;
  return AUDITORIUM_DESIGN_TEMPLATES[nextIdx];
}

/**
 * Curated HTTPS image CDN host allowlist for `/api/poster-proxy` so WebGL CanvasTexture
 * can draw genuine movie posters without CORS tainting or SSRF risk.
 */
const ALLOWED_EXACT_POSTER_HOSTS = new Set([
  'image.tmdb.org',
  'cdn.district.in',
  'res.cloudinary.com',
  'in.bmscdn.com',
  'assets-in.bmscdn.com',
  'media.insider.in',
  'b.zmtcdn.com',
  'm.media-amazon.com',
  'images.unsplash.com',
]);

const ALLOWED_POSTER_HOST_SUFFIXES = [
  '.district.in',
  '.zmtcdn.com',
  '.bmscdn.com',
  '.insider.in',
  '.tmdb.org',
];

export function isAllowedPosterProxyUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) {
    return false;
  }

  if (ALLOWED_EXACT_POSTER_HOSTS.has(host)) return true;
  return ALLOWED_POSTER_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function resolveWebglPosterSrc(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  if (isAllowedPosterProxyUrl(trimmed)) {
    return `/api/poster-proxy?url=${encodeURIComponent(trimmed)}`;
  }
  return null;
}
