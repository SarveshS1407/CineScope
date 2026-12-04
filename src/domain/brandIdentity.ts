export type BrandConceptId =
  | 'cinematic-c'
  | 'legacy'
  | 'perspective-frame'
  | 'cinema-arch'
  | 'optical-signature'
  | 'cine-monogram'
  | 'screen-portal'
  | 'signature-wordmark';

export interface BrandConceptMeta {
  id: Exclude<BrandConceptId, 'legacy'>;
  number: number;
  name: string;
  shortName: string;
  personality: string;
  rationale: string;
  tags: string[];
  worksStandaloneWithoutIcon: boolean;
}

export const DEFAULT_BRAND_CONCEPT: BrandConceptId = 'cinematic-c';
export const BRAND_IDENTITY_STORAGE_KEY = 'cinescope_brand_identity_v3';
export const BRAND_SHORTLIST_STORAGE_KEY = 'cinescope_brand_shortlist_v3';

/**
 * Original CineScope logo identity concepts.
 * Default signature mark: Cinematic C — combining a sculpted geometric C,
 * 35mm film-strip perforations, a theatrical burgundy cinema frame, and a subtle
 * integrated play-aperture emblem in champagne gold.
 */
export const BRAND_CONCEPTS: BrandConceptMeta[] = [
  {
    id: 'cinematic-c',
    number: 1,
    name: 'The Cinematic C',
    shortName: 'Cinematic C',
    personality: 'Theatrical · Modern · Iconic Minimal',
    rationale:
      'A precision-sculpted C with 35mm film-strip perforations along its spine, recessed burgundy cinema framing, and a clean integrated play triangle nestled inside the aperture in champagne gold.',
    tags: ['Sculpted C', 'Film-Strip Motif', 'Integrated Play'],
    worksStandaloneWithoutIcon: false,
  },
  {
    id: 'perspective-frame',
    number: 2,
    name: 'The Perspective Frame',
    shortName: 'Perspective Frame',
    personality: 'Architectural · Spatial · Precision-Driven',
    rationale:
      'Converging auditorium sightlines frame a floating wide-format cinema screen from the viewer’s vantage point, directly expressing CineScope’s seat-perspective 3D preview.',
    tags: ['3D Sightlines', 'Trapezoid Depth', 'Auditorium Vantage'],
    worksStandaloneWithoutIcon: false,
  },
  {
    id: 'cinema-arch',
    number: 3,
    name: 'The Cinema Arch',
    shortName: 'Cinema Arch',
    personality: 'Timeless · Grand · Heritage Modern',
    rationale:
      'An abstract architectural proscenium arch inspired by classic picture palaces meets a crisp razor-edged contemporary widescreen plane.',
    tags: ['Proscenium Arch', 'Art Deco Geometry', 'Timeless Venue'],
    worksStandaloneWithoutIcon: false,
  },
  {
    id: 'optical-signature',
    number: 4,
    name: 'The Optical Signature',
    shortName: 'Optical Signature',
    personality: 'Refined · Editorial · Luminous',
    rationale:
      'An abstract anamorphic focal arc and split horizon prism capture the relationship between optical perception, projection light, and cinematic storytelling.',
    tags: ['Anamorphic Optics', 'Horizon Refraction', 'Minimal Geometry'],
    worksStandaloneWithoutIcon: false,
  },
  {
    id: 'cine-monogram',
    number: 5,
    name: 'The Cine Monogram',
    shortName: 'Cine Monogram',
    personality: 'Iconic · Bold · High-Contrast',
    rationale:
      'Bespoke interlocking C and S letterforms carved through negative-space framing create an unmistakable monogram that stays crisp at 16px app-icon scale.',
    tags: ['C + S Interlock', 'Negative Space', 'App-Icon First'],
    worksStandaloneWithoutIcon: false,
  },
  {
    id: 'screen-portal',
    number: 6,
    name: 'The Screen Portal',
    shortName: 'Screen Portal',
    personality: 'Immersive · Forward · Spatial Discovery',
    rationale:
      'Three progressively recessed geometric frames draw the eye through an architectural threshold into an illuminated cinema horizon.',
    tags: ['Recessed Depth', 'Immersion Threshold', 'Spatial Portal'],
    worksStandaloneWithoutIcon: false,
  },
  {
    id: 'signature-wordmark',
    number: 7,
    name: 'The Signature Wordmark',
    shortName: 'Signature Wordmark',
    personality: 'Couture · Typographic · Unmistakable',
    rationale:
      'A bespoke typographic wordmark featuring an open-aperture C and a panoramic 2.39:1 widescreen O that works with authority without requiring a companion icon.',
    tags: ['Custom Letterforms', 'Panoramic O', 'Icon-Free Authority'],
    worksStandaloneWithoutIcon: true,
  },
];

export function isValidBrandConceptId(value: unknown): value is BrandConceptId {
  if (value === 'legacy' || value === 'cinematic-c') return true;
  return BRAND_CONCEPTS.some((c) => c.id === value);
}

export function loadPersistedBrandConcept(): BrandConceptId {
  try {
    const saved = localStorage.getItem(BRAND_IDENTITY_STORAGE_KEY);
    if (isValidBrandConceptId(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_BRAND_CONCEPT;
}

export function persistBrandConcept(conceptId: BrandConceptId): void {
  try {
    localStorage.setItem(BRAND_IDENTITY_STORAGE_KEY, conceptId);
  } catch {
    // ignore storage errors
  }
}

export function getBrandConceptMeta(id: BrandConceptId): BrandConceptMeta | null {
  if (id === 'legacy') return null;
  return BRAND_CONCEPTS.find((c) => c.id === id) ?? null;
}

export interface BrandPalette {
  bg: string;
  surface: string;
  border: string;
  primary: string;
  accent: string;
  crimson: string;
  burgundy: string;
  subtle: string;
}

export function resolveBrandPalette(
  tone: 'dark' | 'light' | 'monochrome-dark' | 'monochrome-light',
): BrandPalette {
  if (tone === 'monochrome-dark') {
    return {
      bg: '#0B0C10',
      surface: '#17191E',
      border: '#F5F1E9',
      primary: '#F5F1E9',
      accent: '#F5F1E9',
      crimson: '#F5F1E9',
      burgundy: '#A8ADB8',
      subtle: '#9DA3AD',
    };
  }
  if (tone === 'monochrome-light') {
    return {
      bg: '#F5F1E9',
      surface: '#FFFFFF',
      border: '#0B0C10',
      primary: '#0B0C10',
      accent: '#0B0C10',
      crimson: '#0B0C10',
      burgundy: '#4B505A',
      subtle: '#5B606B',
    };
  }
  if (tone === 'light') {
    return {
      bg: '#17191E',
      surface: '#22181E',
      border: '#3C232B',
      primary: '#F5EFE4',
      accent: '#D9B779',
      crimson: '#9E2A3B',
      burgundy: '#7C1D2E',
      subtle: '#9DA3AD',
    };
  }
  return {
    bg: '#0B0C10',
    surface: '#161318',
    border: '#352129',
    primary: '#F5EFE4',
    accent: '#D9B779',
    crimson: '#9E2A3B',
    burgundy: '#7C1D2E',
    subtle: '#9DA3AD',
  };
}

/**
 * Generates clean standalone vector SVG markup for the CineScope emblem.
 */
export function buildConceptIconSvgString(
  conceptId: BrandConceptId,
  tone: 'dark' | 'light' | 'monochrome-dark' | 'monochrome-light' = 'dark',
): string {
  const p = resolveBrandPalette(tone);
  const isMono = tone === 'monochrome-dark' || tone === 'monochrome-light';

  let inner = '';
  switch (conceptId) {
    case 'cinematic-c':
      inner = `
        <rect x="2" y="2" width="36" height="36" rx="10" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        ${!isMono ? `<rect x="4.5" y="4.5" width="31" height="31" rx="7.6" fill="${p.burgundy}" opacity="0.22"/>` : ''}
        <path d="M27.4 10.7A11.4 11.4 0 1 0 27.4 29.3" fill="none" stroke="${p.accent}" stroke-width="4.8" stroke-linecap="round"/>
        <path d="M25.2 13.8A7.6 7.6 0 1 0 25.2 26.2" fill="none" stroke="${isMono ? p.burgundy : p.crimson}" stroke-width="1.35" stroke-linecap="round" opacity="${isMono ? '0.6' : '0.95'}"/>
        <rect x="7.3" y="12.7" width="2.1" height="2.2" rx="0.55" fill="${p.bg}"/>
        <rect x="6.4" y="16.9" width="2.1" height="2.2" rx="0.55" fill="${p.bg}"/>
        <rect x="6.4" y="20.9" width="2.1" height="2.2" rx="0.55" fill="${p.bg}"/>
        <rect x="7.3" y="25.1" width="2.1" height="2.2" rx="0.55" fill="${p.bg}"/>
        <path d="M18.9 15.6L27.7 20L18.9 24.4Z" fill="${p.primary}" stroke="${p.primary}" stroke-width="1.1" stroke-linejoin="round"/>
        ${!isMono ? `<path d="M20.3 17.6L25.2 20L20.3 22.4Z" fill="${p.burgundy}" opacity="0.55"/>` : ''}
      `;
      break;
    case 'perspective-frame':
      inner = `
        <rect x="2" y="2" width="36" height="36" rx="9" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        <path d="M8 10L32 10L28.5 23.5L11.5 23.5Z" fill="none" stroke="${p.primary}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M12.5 13.5L27.5 13.5L25.5 20.5L14.5 20.5Z" fill="${p.crimson}" opacity="0.9"/>
        <path d="M14 29.5H26" stroke="${p.accent}" stroke-width="1.8" stroke-linecap="round"/>
      `;
      break;
    case 'cinema-arch':
      inner = `
        <rect x="2" y="2" width="36" height="36" rx="9" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        <path d="M9.5 31V18.5C9.5 12.1 14.2 8 20 8C25.8 8 30.5 12.1 30.5 18.5V31" fill="none" stroke="${p.accent}" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="13.5" y="18.5" width="13" height="6.8" rx="1.6" fill="${p.primary}"/>
      `;
      break;
    case 'optical-signature':
      inner = `
        <rect x="2" y="2" width="36" height="36" rx="9" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        <path d="M7.5 20C11.2 13.2 15.4 10.5 20 10.5C24.6 10.5 28.8 13.2 32.5 20C28.8 26.8 24.6 29.5 20 29.5C15.4 29.5 11.2 26.8 7.5 20Z" fill="none" stroke="${p.primary}" stroke-width="1.75" stroke-linejoin="round"/>
        <circle cx="20" cy="20" r="2.2" fill="${p.accent}"/>
      `;
      break;
    case 'cine-monogram':
      inner = `
        <rect x="2" y="2" width="36" height="36" rx="9" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        <path d="M22.5 11.5H14.5C11.2 11.5 9 14.1 9 17.5V22.5C9 25.9 11.2 28.5 14.5 28.5H22.5" fill="none" stroke="${p.primary}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M30.5 14.2C29.4 12.6 27.6 11.8 25.2 11.8C22.4 11.8 20.6 13.2 20.6 15.3C20.6 17.6 22.7 18.4 25.6 19.3C28.5 20.2 30.8 21.2 30.8 24.1C30.8 26.8 28.5 28.6 24.9 28.6C22.1 28.6 20.1 27.5 19 25.9" fill="none" stroke="${p.accent}" stroke-width="2.2" stroke-linecap="round"/>
      `;
      break;
    case 'screen-portal':
      inner = `
        <rect x="2" y="2" width="36" height="36" rx="9" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        <rect x="9" y="11" width="22" height="18" rx="3" fill="none" stroke="${p.primary}" stroke-width="1.6"/>
        <rect x="14" y="15.5" width="12" height="9" rx="1.6" fill="${p.accent}"/>
      `;
      break;
    case 'signature-wordmark':
      inner = `
        <rect x="2" y="2" width="36" height="36" rx="9" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        <rect x="8.5" y="14.5" width="23" height="11" rx="5.5" fill="none" stroke="${p.primary}" stroke-width="2"/>
        <circle cx="20" cy="20" r="2.2" fill="${p.accent}"/>
      `;
      break;
    case 'legacy':
    default:
      inner = `
        <rect x="2.5" y="2.5" width="35" height="35" rx="9" fill="${p.bg}" stroke="${p.border}" stroke-width="1.4"/>
        <path d="M26.5 12.8A9.5 9.5 0 1 0 26.5 27.2" fill="none" stroke="${p.primary}" stroke-width="2.5" stroke-linecap="round"/>
        <rect x="17" y="16.8" width="13.5" height="6.4" rx="1.6" fill="none" stroke="${p.accent}" stroke-width="1.75"/>
      `;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none">${inner.trim()}</svg>`;
}

export function buildConceptFaviconDataUrl(conceptId: BrandConceptId): string {
  const svg = buildConceptIconSvgString(conceptId, 'dark');
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function syncBrowserFavicon(conceptId: BrandConceptId): void {
  if (typeof document === 'undefined') return;
  const href = buildConceptFaviconDataUrl(conceptId);
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  link.type = 'image/svg+xml';
  link.href = href;
}
