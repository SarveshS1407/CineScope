import type { DistrictMovie } from '../server/districtMcp/types';

export type IndustryId =
  | 'all_trending'
  | 'kollywood'
  | 'bollywood'
  | 'hollywood'
  | 'tollywood'
  | 'mollywood'
  | 'telugu_malayalam'
  | 'kannada';

export type MovieAudioClassification = 'ORIGINAL' | 'DUBBED' | 'UNVERIFIED';

export interface OriginalLanguageSource {
  matched?: boolean;
  movieId?: string | null;
  originalLanguageCode?: string | null;
  originalLanguage?: string | null;
}

export interface IndustryDefinition {
  id: IndustryId;
  label: string;
  shortLabel: string;
  subtitle: string;
  accent: string;
  /** Canonical language names belonging to this industry bucket. Empty for "All Playing". */
  targetLanguages: readonly string[];
  /** True when multiple distinct languages share a curated combined tab (e.g. Telugu & Malayalam). */
  isCombined: boolean;
  originalSectionTitle: string;
  dubbedSectionTitle: string;
}

export interface ClassifiedIndustryMovie {
  movie: DistrictMovie;
  classification: MovieAudioClassification;
  /** Verified original production language (e.g. "Tamil", "Hindi", "English"), or null if unverified. */
  originalLanguage: string | null;
  originalLanguageSource: 'district' | 'tmdb' | 'unknown';
  /** Verified target language(s) this film is officially available in from District live listings. */
  availableTargetLanguages: string[];
  /** For DUBBED films, the target language(s) in this bucket confirmed in live theatrical listings. */
  dubbedIntoLanguages: string[];
}

export interface IndustryClassificationResult {
  industry: IndustryDefinition;
  original: ClassifiedIndustryMovie[];
  dubbed: ClassifiedIndustryMovie[];
  unverified: ClassifiedIndustryMovie[];
  totalCount: number;
}

const ISO_TO_LANGUAGE_NAME: Record<string, string> = {
  ta: 'Tamil',
  tam: 'Tamil',
  hi: 'Hindi',
  hin: 'Hindi',
  en: 'English',
  eng: 'English',
  te: 'Telugu',
  tel: 'Telugu',
  ml: 'Malayalam',
  mal: 'Malayalam',
  kn: 'Kannada',
  kan: 'Kannada',
  mr: 'Marathi',
  mar: 'Marathi',
  bn: 'Bengali',
  ben: 'Bengali',
  pa: 'Punjabi',
  pan: 'Punjabi',
  gu: 'Gujarati',
  guj: 'Gujarati',
  or: 'Odia',
  ori: 'Odia',
  as: 'Assamese',
  ur: 'Urdu',
  ja: 'Japanese',
  jpn: 'Japanese',
  ko: 'Korean',
  kor: 'Korean',
  zh: 'Chinese',
  cn: 'Chinese',
  yue: 'Cantonese',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  ru: 'Russian',
  pt: 'Portuguese',
  th: 'Thai',
  id: 'Indonesian',
  tr: 'Turkish',
  ar: 'Arabic',
  fa: 'Persian',
};

const CANONICAL_NAME_ALIASES: Record<string, string> = {
  tamil: 'Tamil',
  hindi: 'Hindi',
  english: 'English',
  telugu: 'Telugu',
  malayalam: 'Malayalam',
  kannada: 'Kannada',
  marathi: 'Marathi',
  bengali: 'Bengali',
  bangla: 'Bengali',
  punjabi: 'Punjabi',
  gujarati: 'Gujarati',
  odia: 'Odia',
  oriya: 'Odia',
  assamese: 'Assamese',
  urdu: 'Urdu',
  japanese: 'Japanese',
  korean: 'Korean',
  chinese: 'Chinese',
  mandarin: 'Chinese',
  cantonese: 'Cantonese',
  french: 'French',
  spanish: 'Spanish',
  german: 'German',
  italian: 'Italian',
  russian: 'Russian',
  portuguese: 'Portuguese',
  thai: 'Thai',
  indonesian: 'Indonesian',
  turkish: 'Turkish',
  arabic: 'Arabic',
  persian: 'Persian',
};

/**
 * Normalizes an ISO 639-1/639-2 code or free-text language label into a canonical display name.
 * Strips parenthetical qualifiers like "Tamil (2D)" or "Hindi - Dubbed".
 */
export function normalizeLanguageName(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—/|,]+/g, ' ')
    .replace(/\b(dubbed|original|audio|2d|3d|imax|4dx|atmos)\b/gi, ' ')
    .trim()
    .toLowerCase();
  if (!cleaned) return null;

  if (ISO_TO_LANGUAGE_NAME[cleaned]) {
    return ISO_TO_LANGUAGE_NAME[cleaned];
  }
  if (CANONICAL_NAME_ALIASES[cleaned]) {
    return CANONICAL_NAME_ALIASES[cleaned];
  }

  // Try matching the first recognizable token (e.g. "tamil india")
  const firstToken = cleaned.split(/\s+/)[0];
  if (firstToken && CANONICAL_NAME_ALIASES[firstToken]) {
    return CANONICAL_NAME_ALIASES[firstToken];
  }
  if (firstToken && ISO_TO_LANGUAGE_NAME[firstToken]) {
    return ISO_TO_LANGUAGE_NAME[firstToken];
  }

  // Preserve capitalized unknown language name cleanly rather than dropping it
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export const INDUSTRY_DEFINITIONS: readonly IndustryDefinition[] = [
  {
    id: 'all_trending',
    label: 'All Playing',
    shortLabel: 'All',
    subtitle: 'All live theatrical releases',
    accent: '#D9B779',
    targetLanguages: [],
    isCombined: false,
    originalSectionTitle: 'Now Playing Across Industries',
    dubbedSectionTitle: '',
  },
  {
    id: 'kollywood',
    label: 'Kollywood · Tamil',
    shortLabel: 'Tamil',
    subtitle: 'Tamil cinema & Tamil-dubbed releases',
    accent: '#D9B779',
    targetLanguages: ['Tamil'],
    isCombined: false,
    originalSectionTitle: 'Original Tamil Movies',
    dubbedSectionTitle: 'Dubbed into Tamil',
  },
  {
    id: 'bollywood',
    label: 'Bollywood · Hindi',
    shortLabel: 'Hindi',
    subtitle: 'Hindi cinema & Hindi-dubbed releases',
    accent: '#FF6B61',
    targetLanguages: ['Hindi'],
    isCombined: false,
    originalSectionTitle: 'Original Hindi Movies',
    dubbedSectionTitle: 'Dubbed into Hindi',
  },
  {
    id: 'hollywood',
    label: 'Hollywood · English',
    shortLabel: 'English',
    subtitle: 'English cinema & English-dubbed releases',
    accent: '#8295D8',
    targetLanguages: ['English'],
    isCombined: false,
    originalSectionTitle: 'Original English Movies',
    dubbedSectionTitle: 'Dubbed into English',
  },
  {
    id: 'tollywood',
    label: 'Tollywood · Telugu',
    shortLabel: 'Telugu',
    subtitle: 'Telugu cinema & Telugu-dubbed releases',
    accent: '#E09F5A',
    targetLanguages: ['Telugu'],
    isCombined: false,
    originalSectionTitle: 'Original Telugu Movies',
    dubbedSectionTitle: 'Dubbed into Telugu',
  },
  {
    id: 'mollywood',
    label: 'Mollywood · Malayalam',
    shortLabel: 'Malayalam',
    subtitle: 'Malayalam cinema & Malayalam-dubbed releases',
    accent: '#71B8A4',
    targetLanguages: ['Malayalam'],
    isCombined: false,
    originalSectionTitle: 'Original Malayalam Movies',
    dubbedSectionTitle: 'Dubbed into Malayalam',
  },
  {
    id: 'telugu_malayalam',
    label: 'Telugu & Malayalam',
    shortLabel: 'Telugu & Malayalam',
    subtitle: 'Telugu & Malayalam originals retained separately',
    accent: '#71B8A4',
    targetLanguages: ['Telugu', 'Malayalam'],
    isCombined: true,
    originalSectionTitle: 'Original Telugu & Malayalam Movies',
    dubbedSectionTitle: 'Dubbed into Telugu or Malayalam',
  },
  {
    id: 'kannada',
    label: 'Kannada',
    shortLabel: 'Kannada',
    subtitle: 'Kannada cinema & Kannada-dubbed releases',
    accent: '#C48A6A',
    targetLanguages: ['Kannada'],
    isCombined: false,
    originalSectionTitle: 'Original Kannada Movies',
    dubbedSectionTitle: 'Dubbed into Kannada',
  },
];

export function getIndustryDefinition(id: string): IndustryDefinition {
  return INDUSTRY_DEFINITIONS.find((d) => d.id === id) ?? INDUSTRY_DEFINITIONS[0];
}

/**
 * Extracts normalized unique theatrical languages supplied by the authorized live provider (District).
 */
export function extractAvailableTheatricalLanguages(movie: DistrictMovie): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of movie.languages ?? []) {
    const normalized = normalizeLanguageName(raw);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out;
}

/**
 * Resolves a movie's verified original production language strictly from trusted metadata:
 * 1. Explicit `movie.originalLanguage` supplied by District (if present).
 * 2. Verified TMDB `originalLanguage` / `originalLanguageCode` matched strictly to the same `movieId`.
 *
 * NEVER guesses original language from display language order or user selection.
 */
export function resolveVerifiedOriginalLanguage(
  movie: DistrictMovie,
  enrichment?: OriginalLanguageSource | null,
): { language: string | null; source: 'district' | 'tmdb' | 'unknown' } {
  const fromDistrict = normalizeLanguageName(movie.originalLanguage);
  if (fromDistrict) {
    return { language: fromDistrict, source: 'district' };
  }

  if (
    enrichment &&
    enrichment.matched === true &&
    (!enrichment.movieId || enrichment.movieId === movie.districtMovieId)
  ) {
    const fromTmdb =
      normalizeLanguageName(enrichment.originalLanguage) ??
      normalizeLanguageName(enrichment.originalLanguageCode);
    if (fromTmdb) {
      return { language: fromTmdb, source: 'tmdb' };
    }
  }

  return { language: null, source: 'unknown' };
}

/**
 * Classifies live District movies into strictly separated Original, Dubbed, and Unverified groups
 * for the selected cinema industry.
 *
 * Core integrity guarantees:
 * - Original-language movies always appear first and require verified original-language metadata.
 * - Dubbed movies require BOTH (a) verified original language !== target language AND
 *   (b) live District theatrical availability in the target language.
 * - Never fabricates dubbed classification when original language is unknown/unverified.
 * - Combined buckets (e.g. Telugu & Malayalam) retain each movie's exact originalLanguage
 *   internally rather than collapsing them into a single language.
 * - Deduplicates strictly by `districtMovieId` so no movie ever appears twice.
 */
export function classifyMoviesForIndustry(
  movies: readonly DistrictMovie[],
  industryId: IndustryId,
  enrichmentByMovieId: Readonly<Record<string, OriginalLanguageSource | null | undefined>> = {},
): IndustryClassificationResult {
  const industry = getIndustryDefinition(industryId);
  const targetSet = new Set(industry.targetLanguages);

  const original: ClassifiedIndustryMovie[] = [];
  const dubbed: ClassifiedIndustryMovie[] = [];
  const unverified: ClassifiedIndustryMovie[] = [];
  const seenIds = new Set<string>();

  for (const movie of movies) {
    const id = movie.districtMovieId?.trim();
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);

    const availableLangs = extractAvailableTheatricalLanguages(movie);
    const verified = resolveVerifiedOriginalLanguage(movie, enrichmentByMovieId[id]);

    if (industry.id === 'all_trending') {
      original.push({
        movie,
        classification: verified.language ? 'ORIGINAL' : 'UNVERIFIED',
        originalLanguage: verified.language,
        originalLanguageSource: verified.source,
        availableTargetLanguages: availableLangs,
        dubbedIntoLanguages: [],
      });
      continue;
    }

    const matchedTargetLangs = availableLangs.filter((lang) => targetSet.has(lang));
    const hasVerifiedOriginal = verified.language !== null;
    const isOriginalInBucket =
      hasVerifiedOriginal && targetSet.has(verified.language as string);

    // Exclude films that neither play in any target language nor originate in this industry
    if (matchedTargetLangs.length === 0) {
      continue;
    }

    if (isOriginalInBucket) {
      original.push({
        movie,
        classification: 'ORIGINAL',
        originalLanguage: verified.language,
        originalLanguageSource: verified.source,
        availableTargetLanguages: matchedTargetLangs,
        dubbedIntoLanguages: [],
      });
    } else if (hasVerifiedOriginal) {
      // Verified original language is DIFFERENT from target language(s), AND District confirms
      // theatrical availability in matchedTargetLangs => officially dubbed into target language(s)
      dubbed.push({
        movie,
        classification: 'DUBBED',
        originalLanguage: verified.language,
        originalLanguageSource: verified.source,
        availableTargetLanguages: matchedTargetLangs,
        dubbedIntoLanguages: matchedTargetLangs,
      });
    } else {
      // Original language metadata is unavailable — NEVER fabricate ORIGINAL or DUBBED
      unverified.push({
        movie,
        classification: 'UNVERIFIED',
        originalLanguage: null,
        originalLanguageSource: 'unknown',
        availableTargetLanguages: matchedTargetLangs,
        dubbedIntoLanguages: [],
      });
    }
  }

  return {
    industry,
    original,
    dubbed,
    unverified,
    totalCount: original.length + dubbed.length + unverified.length,
  };
}

/**
 * Returns only the industry definitions that have at least one live matching movie in the city.
 * For combined "Telugu & Malayalam", only includes it when BOTH Telugu and Malayalam have films
 * or when individual regional tabs would benefit from a combined south-regional browse.
 */
export function getAvailableIndustries(
  movies: readonly DistrictMovie[],
  enrichmentByMovieId: Readonly<Record<string, OriginalLanguageSource | null | undefined>> = {},
): IndustryDefinition[] {
  if (movies.length === 0) return [];

  const hasTelugu = movies.some((m) =>
    extractAvailableTheatricalLanguages(m).includes('Telugu'),
  );
  const hasMalayalam = movies.some((m) =>
    extractAvailableTheatricalLanguages(m).includes('Malayalam'),
  );

  return INDUSTRY_DEFINITIONS.filter((def) => {
    if (def.id === 'all_trending') return true;
    if (def.id === 'telugu_malayalam') {
      // Show combined tab only when both Telugu and Malayalam have theatrical listings
      return hasTelugu && hasMalayalam;
    }
    const result = classifyMoviesForIndustry(movies, def.id, enrichmentByMovieId);
    return result.totalCount > 0;
  });
}
