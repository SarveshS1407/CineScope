import type { DistrictMovie } from '../server/districtMcp/types';

export interface MovieAccentPalette {
  id: string;
  name: string;
  /** Primary cinema accent hex */
  accent: string;
  /** Deeper accessible accent hex for text on light surfaces (WCAG AA) */
  accentText: string;
  /** Soft pastel surface wash for light mode */
  softBg: string;
  /** Subtle Cinema Midnight tinted surface */
  darkSoftBg: string;
  /** Contrasting ink color when text sits directly on `accent` */
  inkOnAccent: '#FFFFFF' | '#15171C';
  /** Secondary harmonious accent for subtle decorative motifs */
  secondary: string;
}

/**
 * Curated Cinema Midnight film accent palettes.
 * Harmonized with deep slate (#15171C / #242831), warm ivory (#F3EEE5),
 * soft cinematic coral (#FF6B61), champagne gold (#D9B779), muted teal (#71B8A4),
 * cinema blue (#8295D8), warm amber (#E5B36B), and sage emerald (#65B995).
 * No purple dominance, no neon glare.
 */
export const VIBRANT_FILM_PALETTES: readonly MovieAccentPalette[] = [
  {
    id: 'coral',
    name: 'Cinema Coral',
    accent: '#FF6B61',
    accentText: '#C9382F',
    softBg: '#FFF1F0',
    darkSoftBg: 'rgba(255, 107, 97, 0.16)',
    inkOnAccent: '#FFFFFF',
    secondary: '#D9B779',
  },
  {
    id: 'champagne',
    name: 'Champagne Premiere',
    accent: '#D9B779',
    accentText: '#8C6726',
    softBg: '#FBF5E8',
    darkSoftBg: 'rgba(217, 183, 121, 0.16)',
    inkOnAccent: '#15171C',
    secondary: '#FF6B61',
  },
  {
    id: 'teal',
    name: 'Teal Film',
    accent: '#71B8A4',
    accentText: '#1E6E5B',
    softBg: '#ECF7F4',
    darkSoftBg: 'rgba(113, 184, 164, 0.16)',
    inkOnAccent: '#15171C',
    secondary: '#D9B779',
  },
  {
    id: 'cinema_blue',
    name: 'Midnight Blue',
    accent: '#8295D8',
    accentText: '#3E4F94',
    softBg: '#EFF2FB',
    darkSoftBg: 'rgba(130, 149, 216, 0.18)',
    inkOnAccent: '#15171C',
    secondary: '#71B8A4',
  },
  {
    id: 'amber',
    name: 'Projector Amber',
    accent: '#E5B36B',
    accentText: '#966118',
    softBg: '#FDF5E9',
    darkSoftBg: 'rgba(229, 179, 107, 0.16)',
    inkOnAccent: '#15171C',
    secondary: '#FF6B61',
  },
  {
    id: 'emerald',
    name: 'Matinee Emerald',
    accent: '#65B995',
    accentText: '#1E7150',
    softBg: '#ECF8F2',
    darkSoftBg: 'rgba(101, 185, 149, 0.16)',
    inkOnAccent: '#15171C',
    secondary: '#D9B779',
  },
] as const;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Derives a cohesive, readable, deterministic film identity palette from a movie's
 * verified genres, title, and artwork identity so different films feel visually distinct
 * while keeping strict contrast and cohesion with Cinema Midnight.
 */
export function getMovieAccentPalette(
  movie: Pick<DistrictMovie, 'districtMovieId' | 'title' | 'genres'> | null | undefined,
  indexHint?: number,
): MovieAccentPalette {
  if (!movie) return VIBRANT_FILM_PALETTES[0]; // Cinema Coral default

  const genresLower = (movie.genres ?? []).map((g) => g.toLowerCase());
  const titleSeed = hashString(`${movie.districtMovieId}:${movie.title}`);

  let preferredIds: string[] = [];

  if (genresLower.some((g) => g.includes('myth') || g.includes('epic') || g.includes('adventure') || g.includes('history'))) {
    preferredIds = ['champagne', 'amber', 'coral'];
  } else if (genresLower.some((g) => g.includes('sci-fi') || g.includes('fantasy') || g.includes('mystery'))) {
    preferredIds = ['cinema_blue', 'teal', 'champagne'];
  } else if (genresLower.some((g) => g.includes('thriller') || g.includes('crime') || g.includes('spy') || g.includes('action'))) {
    preferredIds = ['coral', 'cinema_blue', 'amber'];
  } else if (genresLower.some((g) => g.includes('romance') || g.includes('musical'))) {
    preferredIds = ['coral', 'champagne', 'amber'];
  } else if (genresLower.some((g) => g.includes('comedy') || g.includes('family') || g.includes('animation'))) {
    preferredIds = ['teal', 'emerald', 'champagne'];
  } else if (genresLower.some((g) => g.includes('drama') || g.includes('biography'))) {
    preferredIds = ['champagne', 'coral', 'cinema_blue'];
  }

  if (preferredIds.length > 0) {
    const idx =
      typeof indexHint === 'number'
        ? (titleSeed + indexHint) % preferredIds.length
        : titleSeed % preferredIds.length;
    const chosen = VIBRANT_FILM_PALETTES.find((p) => p.id === preferredIds[idx]);
    if (chosen) return chosen;
  }

  const fallbackIdx =
    typeof indexHint === 'number'
      ? (titleSeed + indexHint) % VIBRANT_FILM_PALETTES.length
      : titleSeed % VIBRANT_FILM_PALETTES.length;
  return VIBRANT_FILM_PALETTES[fallbackIdx];
}

/**
 * Returns a hero editorial layout variation per slide index so featured movies
 * feel magazine-curated rather than stamping identical slides.
 */
export type HeroCompositionVariant = 'split-poster' | 'framed-gallery' | 'editorial-duo';

export function getHeroCompositionVariant(slideIndex: number): HeroCompositionVariant {
  const variants: HeroCompositionVariant[] = ['split-poster', 'framed-gallery', 'editorial-duo'];
  return variants[Math.abs(slideIndex) % variants.length];
}
