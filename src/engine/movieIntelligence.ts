import type { DistrictMovie } from '../server/districtMcp/types';
import type { TmdbEnrichmentResult } from '../server/tmdbEnrichment';

// ============================================================================
// Shared Text, Runtime & Metadata Utilities (Word-Boundary Safe)
// ============================================================================

const wordRegexCache = new Map<string, RegExp>();

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Matches whole words or multi-word phrases only — prevents false positives
 * such as "war" matching "award" or "love" matching "glove".
 */
function hasWholeTerm(text: string, term: string): boolean {
  const key = term.toLowerCase().trim();
  if (!key || !text) return false;
  let rx = wordRegexCache.get(key);
  if (!rx) {
    rx = new RegExp(`\\b${escapeRegex(key)}\\b`, 'i');
    wordRegexCache.set(key, rx);
  }
  return rx.test(text);
}

/**
 * Parses duration strings like "2h 25m", "145 min", "1h 50m", or TMDB runtimeMinutes
 * into total minutes. Returns null if unavailable or unparseable.
 */
export function parseRuntimeMinutes(
  durationText?: string | null,
  tmdbRuntimeMinutes?: number | null,
): number | null {
  if (typeof tmdbRuntimeMinutes === 'number' && Number.isFinite(tmdbRuntimeMinutes) && tmdbRuntimeMinutes >= 30 && tmdbRuntimeMinutes <= 360) {
    return Math.round(tmdbRuntimeMinutes);
  }
  const raw = (durationText ?? '').trim().toLowerCase();
  if (!raw) return null;

  const hmMatch = raw.match(/(\d+)\s*h(?:rs?|ours?)?\s*(?:(\d+)\s*m(?:in(?:s|utes?)?)?)?/i);
  if (hmMatch) {
    const hours = Number(hmMatch[1]);
    const mins = hmMatch[2] ? Number(hmMatch[2]) : 0;
    const total = hours * 60 + mins;
    if (total >= 30 && total <= 360) return total;
  }

  const minOnly = raw.match(/\b(\d{2,3})\s*m(?:in(?:s|utes?)?)?\b/i);
  if (minOnly) {
    const total = Number(minOnly[1]);
    if (total >= 30 && total <= 360) return total;
  }

  return null;
}

const CANONICAL_GENRE_ALIASES: Record<string, string> = {
  'sci-fi': 'sci-fi',
  'science fiction': 'sci-fi',
  scifi: 'sci-fi',
  'rom-com': 'romance',
  romantic: 'romance',
  romance: 'romance',
  thriller: 'thriller',
  suspense: 'thriller',
  mystery: 'mystery',
  crime: 'crime',
  action: 'action',
  adventure: 'adventure',
  drama: 'drama',
  comedy: 'comedy',
  family: 'family',
  animation: 'animation',
  animated: 'animation',
  anime: 'animation',
  fantasy: 'fantasy',
  mythology: 'mythology',
  mythological: 'mythology',
  epic: 'epic',
  horror: 'horror',
  supernatural: 'horror',
  war: 'war',
  history: 'history',
  historical: 'history',
  period: 'history',
  biography: 'biography',
  biopic: 'biography',
  documentary: 'documentary',
  musical: 'musical',
  music: 'musical',
  psychological: 'psychological',
  spy: 'spy',
  sports: 'sports',
  sport: 'sports',
};

function normalizeGenreToken(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!clean) return '';
  if (CANONICAL_GENRE_ALIASES[clean]) return CANONICAL_GENRE_ALIASES[clean];
  return clean;
}

function extractNormalizedSignals(movie: DistrictMovie, tmdb?: TmdbEnrichmentResult | null) {
  const canonicalGenres = new Set<string>();
  const rawGenres: string[] = [];

  for (const g of movie.genres ?? []) {
    const trimmed = g.trim();
    if (!trimmed) continue;
    rawGenres.push(trimmed);
    // Handle compound tags like "Action/Thriller" or "Sci-Fi & Adventure"
    const parts = trimmed.split(/[\/,&]+/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      const norm = normalizeGenreToken(part);
      if (norm) canonicalGenres.add(norm);
    }
  }

  const synopsisParts = [
    movie.description ?? '',
    tmdb?.overview ?? '',
    tmdb?.tagline ?? '',
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  const synopsisText = synopsisParts.join(' ');
  const fullText = [movie.title ?? '', synopsisText].join(' ').trim();
  const runtimeMinutes = parseRuntimeMinutes(movie.durationText, tmdb?.runtimeMinutes ?? null);
  const rating =
    typeof tmdb?.rating === 'number' && Number.isFinite(tmdb.rating) && tmdb.rating > 0
      ? Number(tmdb.rating.toFixed(1))
      : null;

  return {
    canonicalGenres,
    rawGenres,
    synopsisText,
    fullText,
    runtimeMinutes,
    rating,
    hasImax: Boolean(tmdb?.imaxClassification),
  };
}

function prettyGenre(g: string): string {
  if (g === 'sci-fi') return 'Sci-Fi';
  return g.replace(/\b\w/g, (c) => c.toUpperCase());
}

// ============================================================================
// 1. CineScope Movie DNA — Calibrated, Honest 8-Dimension Film Profile
// ============================================================================

export type MovieDnaDimensionKey =
  | 'emotionalIntensity'
  | 'suspense'
  | 'pacing'
  | 'narrativeComplexity'
  | 'visualSpectacle'
  | 'comedy'
  | 'actionIntensity'
  | 'atmosphere';

export type ConfidenceLevel = 'HIGH' | 'MODERATE' | 'LOW' | 'INSUFFICIENT';

export type MovieDnaDataSource =
  | 'verified-metadata'
  | 'metadata-estimate'
  | 'insufficient-data';

export interface MovieDnaAttribute {
  key: MovieDnaDimensionKey;
  label: string;
  shortLabel: string;
  definition: string;
  /** 0..100 calibrated score, or null when metadata is insufficient to estimate */
  score: number | null;
  bandLabel: string;
  confidence: ConfidenceLevel;
  source: MovieDnaDataSource;
  evidence: string;
}

export interface MovieDnaVerifiedFacts {
  genres: string[];
  languages: string[];
  runtimeMinutes: number | null;
  durationText: string | null;
  certification: string | null;
  releaseDate: string | null;
  tmdbRating: number | null;
  imaxVerified: boolean;
}

export interface MovieDnaProfile {
  movieId: string;
  movieTitle: string;
  available: boolean;
  confidence: ConfidenceLevel;
  metadataCoverage: 'RICH' | 'MODERATE' | 'LIMITED';
  verifiedFacts: MovieDnaVerifiedFacts;
  attributes: MovieDnaAttribute[];
  dominantTrait: string | null;
  summary: string;
  disclosureNote: string;
}

export interface DimensionCalibrationSpec {
  key: MovieDnaDimensionKey;
  label: string;
  shortLabel: string;
  definition: string;
  primaryGenres: string[];
  secondaryGenres: string[];
  dampeningGenres: string[];
  positiveTerms: string[];
  dampeningTerms: string[];
  bands: [string, string, string, string, string];
}

export const DNA_DIMENSION_SPECS: readonly DimensionCalibrationSpec[] = [
  {
    key: 'emotionalIntensity',
    label: 'Emotional Intensity',
    shortLabel: 'Emotion',
    definition: 'Depth of personal stakes, empathy, grief, or heartfelt resonance.',
    primaryGenres: ['drama', 'romance', 'biography'],
    secondaryGenres: ['family', 'history', 'war', 'musical'],
    dampeningGenres: ['horror'],
    positiveTerms: [
      'grief', 'loss', 'sacrifice', 'heartbreak', 'redemption', 'bond', 'family',
      'mother', 'father', 'devotion', 'love', 'tragedy', 'emotional', 'forgiveness',
      'reunion', 'longing', 'courage', 'hope',
    ],
    dampeningTerms: ['slapstick', 'parody', 'spoof'],
    bands: ['Minimal emotion', 'Light emotion', 'Moderate emotion', 'Strong emotion', 'Deeply moving'],
  },
  {
    key: 'suspense',
    label: 'Suspense',
    shortLabel: 'Suspense',
    definition: 'Sustained tension, uncertainty, and high-stakes anticipation.',
    primaryGenres: ['thriller', 'mystery', 'psychological', 'spy'],
    secondaryGenres: ['crime', 'horror', 'war'],
    dampeningGenres: ['comedy', 'family', 'musical', 'romance'],
    positiveTerms: [
      'suspense', 'tension', 'suspect', 'murder', 'investigation', 'conspiracy',
      'mole', 'undercover', 'betrayal', 'trap', 'hostage', 'secret', 'hunt',
      'stalker', 'survival', 'threat', 'missing', 'detective',
    ],
    dampeningTerms: ['lighthearted', 'feel-good', 'heartwarming', 'slapstick'],
    bands: ['Minimal suspense', 'Some tension', 'Moderate suspense', 'Strong suspense', 'Extremely suspense-driven'],
  },
  {
    key: 'pacing',
    label: 'Pacing',
    shortLabel: 'Pacing',
    definition: 'Narrative momentum and frequency of kinetic or escalating beats.',
    primaryGenres: ['action', 'thriller', 'spy'],
    secondaryGenres: ['adventure', 'crime', 'sci-fi', 'comedy'],
    dampeningGenres: ['documentary', 'biography'],
    positiveTerms: [
      'chase', 'race', 'heist', 'escape', 'mission', 'urgent', 'clock',
      'relentless', 'fast-paced', 'explosive', 'pursuit', 'countdown', 'operation',
    ],
    dampeningTerms: ['meditative', 'contemplative', 'slow-burn', 'quiet'],
    bands: ['Unhurried / slow', 'Measured pace', 'Steady pace', 'Brisk pace', 'Relentless momentum'],
  },
  {
    key: 'narrativeComplexity',
    label: 'Narrative Complexity',
    shortLabel: 'Depth',
    definition: 'Layered plotting, thematic ambiguity, or multi-perspective structure.',
    primaryGenres: ['mystery', 'psychological', 'sci-fi', 'documentary'],
    secondaryGenres: ['crime', 'history', 'biography', 'drama', 'spy', 'mythology'],
    dampeningGenres: ['family'],
    positiveTerms: [
      'conspiracy', 'timeline', 'memory', 'identity', 'labyrinth', 'double-cross',
      'political', 'moral', 'philosophy', 'truth', 'justice', 'empire', 'mole',
      'deception', 'unravel', 'twist', 'layered', 'mythological',
    ],
    dampeningTerms: ['simple', 'slapstick', 'lighthearted'],
    bands: ['Straightforward', 'Accessible plot', 'Moderate depth', 'Layered narrative', 'Highly intricate'],
  },
  {
    key: 'visualSpectacle',
    label: 'Visual Spectacle',
    shortLabel: 'Spectacle',
    definition: 'Scale of world-building, cinematography, effects, and large-format design.',
    primaryGenres: ['fantasy', 'sci-fi', 'epic', 'mythology', 'animation'],
    secondaryGenres: ['adventure', 'action', 'war', 'history'],
    dampeningGenres: ['documentary'],
    positiveTerms: [
      'epic', 'spectacle', 'kingdom', 'galaxy', 'mythological', 'myth', 'world',
      'empire', 'battlefield', 'cosmic', 'realm', 'cinematic', 'grand', 'imax',
      'odyssey', 'universe', 'legend', 'visual',
    ],
    dampeningTerms: ['chamber', 'intimate'],
    bands: ['Intimate scale', 'Grounded visuals', 'Balanced scale', 'Grand spectacle', 'Monumental scale'],
  },
  {
    key: 'comedy',
    label: 'Comedy',
    shortLabel: 'Comedy',
    definition: 'Intentional humour, wit, comedic timing, and levity.',
    primaryGenres: ['comedy'],
    secondaryGenres: ['family', 'animation', 'musical'],
    dampeningGenres: ['horror', 'war', 'thriller', 'crime', 'psychological'],
    positiveTerms: [
      'comedy', 'funny', 'hilarious', 'laugh', 'humor', 'humour', 'witty',
      'satire', 'quirky', 'misadventure', 'playful', 'charming', 'comic', 'banter',
    ],
    dampeningTerms: ['brutal', 'murder', 'tragedy', 'terror', 'haunting', 'grief'],
    bands: ['Minimal humour', 'Occasional wit', 'Noticeable levity', 'Strong comedy', 'Comedy-first'],
  },
  {
    key: 'actionIntensity',
    label: 'Action Intensity',
    shortLabel: 'Action',
    definition: 'Physical combat, stunts, battles, and adrenaline-driven set pieces.',
    primaryGenres: ['action', 'war'],
    secondaryGenres: ['adventure', 'spy', 'crime', 'epic', 'thriller'],
    dampeningGenres: ['romance', 'documentary', 'musical', 'family'],
    positiveTerms: [
      'battle', 'fight', 'combat', 'warrior', 'explosion', 'stunt', 'assault',
      'rescue', 'revenge', 'gang', 'weapon', 'operation', 'showdown', 'clash',
      'mission', 'strike',
    ],
    dampeningTerms: ['quiet', 'gentle', 'intimate'],
    bands: ['Minimal action', 'Light action', 'Moderate action', 'High-intensity action', 'Non-stop action'],
  },
  {
    key: 'atmosphere',
    label: 'Atmosphere',
    shortLabel: 'Atmosphere',
    definition: 'Sensory mood, immersive setting, soundscape, and tonal texture.',
    primaryGenres: ['horror', 'fantasy', 'sci-fi', 'mythology', 'history'],
    secondaryGenres: ['mystery', 'psychological', 'musical', 'epic', 'drama'],
    dampeningGenres: [],
    positiveTerms: [
      'ancient', 'haunting', 'shadow', 'atmospheric', 'eerie', 'realm', 'period',
      'village', 'neon', 'nocturnal', 'sacred', 'immersive', 'world', 'soundscape',
      'mystery', 'curse',
    ],
    dampeningTerms: [],
    bands: ['Neutral tone', 'Light mood', 'Distinct mood', 'Richly atmospheric', 'Deeply immersive'],
  },
] as const;

export function getCalibratedBandLabel(
  spec: DimensionCalibrationSpec,
  score: number | null,
): string {
  if (score === null) return 'Insufficient data';
  if (score <= 20) return spec.bands[0];
  if (score <= 40) return spec.bands[1];
  if (score <= 60) return spec.bands[2];
  if (score <= 80) return spec.bands[3];
  return spec.bands[4];
}

export function computeMovieDNA(
  movie: DistrictMovie,
  tmdb?: TmdbEnrichmentResult | null,
): MovieDnaProfile {
  const signals = extractNormalizedSignals(movie, tmdb);
  const genreCount = signals.canonicalGenres.size;
  const synopsisLength = signals.synopsisText.length;

  const verifiedFacts: MovieDnaVerifiedFacts = {
    genres: signals.rawGenres,
    languages: (movie.languages ?? []).filter(Boolean),
    runtimeMinutes: signals.runtimeMinutes,
    durationText: movie.durationText?.trim() || (signals.runtimeMinutes ? `${Math.floor(signals.runtimeMinutes / 60)}h ${signals.runtimeMinutes % 60}m` : null),
    certification: movie.certification?.trim() || null,
    releaseDate: movie.releaseDate?.trim() || null,
    tmdbRating: signals.rating,
    imaxVerified: signals.hasImax,
  };

  // Honest insufficiency gate: never fabricate scores when both genres and synopsis are absent
  const hasAnyUsableSignal = genreCount > 0 || synopsisLength >= 24;
  if (!hasAnyUsableSignal) {
    const emptyAttrs: MovieDnaAttribute[] = DNA_DIMENSION_SPECS.map((spec) => ({
      key: spec.key,
      label: spec.label,
      shortLabel: spec.shortLabel,
      definition: spec.definition,
      score: null,
      bandLabel: 'Insufficient data',
      confidence: 'INSUFFICIENT',
      source: 'insufficient-data',
      evidence: 'No verified genres or synopsis are available yet to estimate this dimension.',
    }));

    return {
      movieId: movie.districtMovieId,
      movieTitle: movie.title,
      available: false,
      confidence: 'INSUFFICIENT',
      metadataCoverage: 'LIMITED',
      verifiedFacts,
      attributes: emptyAttrs,
      dominantTrait: null,
      summary: 'Insufficient verified metadata to build a reliable Movie DNA profile.',
      disclosureNote:
        'CineScope does not fabricate scores when genre tags and synopsis metadata are missing.',
    };
  }

  const profileConfidence: ConfidenceLevel =
    genreCount >= 2 && synopsisLength >= 80
      ? 'HIGH'
      : genreCount >= 1 && synopsisLength >= 25
        ? 'MODERATE'
        : 'LOW';

  const metadataCoverage: 'RICH' | 'MODERATE' | 'LIMITED' =
    profileConfidence === 'HIGH'
      ? 'RICH'
      : profileConfidence === 'MODERATE'
        ? 'MODERATE'
        : 'LIMITED';

  const attributes: MovieDnaAttribute[] = DNA_DIMENSION_SPECS.map((spec) => {
    const primaryHits = spec.primaryGenres.filter((g) => signals.canonicalGenres.has(g));
    const secondaryHits = spec.secondaryGenres.filter((g) => signals.canonicalGenres.has(g));
    const dampeningGenreHits = spec.dampeningGenres.filter((g) => signals.canonicalGenres.has(g));

    const positiveTermHits = spec.positiveTerms.filter((t) => hasWholeTerm(signals.fullText, t));
    const dampeningTermHits = spec.dampeningTerms.filter((t) => hasWholeTerm(signals.fullText, t));

    // Start from an honest low baseline (8) instead of arbitrary high floors (24–36)
    let rawScore = 8;

    // Primary genres carry strong signal; diminishing returns avoid saturation from 1 tag alone
    if (primaryHits.length === 1) rawScore += 48;
    else if (primaryHits.length >= 2) rawScore += 62;

    // Secondary genres contribute moderate supporting signal
    rawScore += Math.min(28, secondaryHits.length * 18);

    // Whole-word synopsis cues refine placement within the calibrated band
    rawScore += Math.min(22, positiveTermHits.length * 8);

    // Verified format/runtime structural signals
    if (spec.key === 'visualSpectacle' && signals.hasImax) {
      rawScore += 14;
    }
    if (spec.key === 'pacing' && signals.runtimeMinutes !== null) {
      if (signals.runtimeMinutes <= 115 && (primaryHits.length > 0 || secondaryHits.length > 0)) {
        rawScore += 6;
      } else if (signals.runtimeMinutes >= 165 && primaryHits.length === 0) {
        rawScore -= 6;
      }
    }
    if (spec.key === 'narrativeComplexity' && signals.runtimeMinutes !== null && signals.runtimeMinutes >= 150 && (primaryHits.length > 0 || secondaryHits.length > 0)) {
      rawScore += 5;
    }

    // Apply dampening ONLY when the dimension is not itself a primary genre
    if (primaryHits.length === 0) {
      rawScore -= Math.min(18, dampeningGenreHits.length * 9);
      rawScore -= Math.min(12, dampeningTermHits.length * 6);
    }

    const clamped = Math.min(95, Math.max(5, Math.round(rawScore)));
    const hasGenreSignal = primaryHits.length > 0 || secondaryHits.length > 0;
    const hasSynopsisSignal = positiveTermHits.length > 0;

    let dimConfidence: ConfidenceLevel = 'LOW';
    if (hasGenreSignal && hasSynopsisSignal) dimConfidence = 'HIGH';
    else if (hasGenreSignal || positiveTermHits.length >= 2) dimConfidence = 'MODERATE';
    else if (genreCount >= 2 && synopsisLength >= 60) dimConfidence = 'MODERATE';

    const source: MovieDnaDataSource =
      hasGenreSignal || hasSynopsisSignal || (spec.key === 'visualSpectacle' && signals.hasImax)
        ? 'metadata-estimate'
        : 'metadata-estimate';

    let evidence = 'Low signal in verified genres and synopsis.';
    const matchedGenreNames = [...primaryHits, ...secondaryHits].slice(0, 2).map(prettyGenre);
    if (matchedGenreNames.length > 0 && positiveTermHits.length > 0) {
      evidence = `Estimated from ${matchedGenreNames.join(' & ')} genres and synopsis cues (${positiveTermHits.slice(0, 2).join(', ')}).`;
    } else if (matchedGenreNames.length > 0) {
      evidence = `Estimated from verified ${matchedGenreNames.join(' & ')} genre tags.`;
    } else if (positiveTermHits.length > 0) {
      evidence = `Estimated from synopsis cues (${positiveTermHits.slice(0, 2).join(', ')}).`;
    } else if (spec.key === 'visualSpectacle' && signals.hasImax) {
      evidence = 'Supported by verified IMAX large-format theatrical release.';
    } else if (dampeningGenreHits.length > 0) {
      evidence = `Low expectation given ${dampeningGenreHits.slice(0, 2).map(prettyGenre).join(' / ')} classification.`;
    }

    return {
      key: spec.key,
      label: spec.label,
      shortLabel: spec.shortLabel,
      definition: spec.definition,
      score: clamped,
      bandLabel: getCalibratedBandLabel(spec, clamped),
      confidence: dimConfidence,
      source,
      evidence,
    };
  });

  const scoredAttrs = attributes.filter((a): a is MovieDnaAttribute & { score: number } => a.score !== null);
  const sorted = [...scoredAttrs].sort((a, b) => b.score - a.score);
  const top = sorted.filter((a) => a.score >= 45).slice(0, 2);
  const dominantTrait = top[0]?.label ?? sorted[0]?.label ?? null;

  const summary =
    top.length >= 2
      ? `Led by ${top[0].label.toLowerCase()} (${top[0].bandLabel.toLowerCase()}) and ${top[1].label.toLowerCase()}.`
      : top.length === 1
        ? `Defined primarily by ${top[0].label.toLowerCase()} (${top[0].bandLabel.toLowerCase()}).`
        : 'Balanced profile with limited genre differentiation in current metadata.';

  return {
    movieId: movie.districtMovieId,
    movieTitle: movie.title,
    available: true,
    confidence: profileConfidence,
    metadataCoverage,
    verifiedFacts,
    attributes,
    dominantTrait,
    summary,
    disclosureNote:
      profileConfidence === 'HIGH'
        ? 'Scores are transparent CineScope estimates calibrated from verified genres, synopsis, runtime, and format metadata.'
        : 'Scores are approximate estimates based on partial metadata and may shift as fuller listings arrive.',
  };
}

export interface MovieDnaComparison {
  comparable: boolean;
  similarityPercent: number | null;
  isApproximate: boolean;
  sharedStrengths: string[];
  biggestDifferences: Array<{ label: string; scoreA: number; scoreB: number; delta: number }>;
  explanation: string;
}

/**
 * Computes transparent similarity between two Movie DNA profiles using:
 * - Cosine similarity over the 8-dimension DNA vector (prevents shared low floors from inflating similarity)
 * - Mean absolute alignment penalty across all 8 dimensions
 * - Jaccard genre overlap bonus/check
 */
export function compareMovieDNA(
  profileA: MovieDnaProfile,
  profileB: MovieDnaProfile,
): MovieDnaComparison {
  if (!profileA.available || !profileB.available) {
    return {
      comparable: false,
      similarityPercent: null,
      isApproximate: true,
      sharedStrengths: [],
      biggestDifferences: [],
      explanation: 'Comparison unavailable because one or both films lack sufficient verified metadata.',
    };
  }

  let dot = 0;
  let magA = 0;
  let magB = 0;
  let absDiffSum = 0;
  let count = 0;

  const diffs: Array<{ label: string; scoreA: number; scoreB: number; delta: number }> = [];
  const sharedStrengths: string[] = [];

  for (let i = 0; i < profileA.attributes.length; i++) {
    const a = profileA.attributes[i];
    const b = profileB.attributes[i];
    if (!a || !b || a.score === null || b.score === null) continue;
    // Shift above baseline (8) so shared "not present" dimensions contribute zero to cosine alignment
    const va = Math.max(0, a.score - 8);
    const vb = Math.max(0, b.score - 8);
    dot += va * vb;
    magA += va * va;
    magB += vb * vb;
    absDiffSum += Math.abs(a.score - b.score);
    count += 1;

    diffs.push({ label: a.label, scoreA: a.score, scoreB: b.score, delta: a.score - b.score });
    if (a.score >= 55 && b.score >= 55) {
      sharedStrengths.push(a.label);
    }
  }

  const cosine = magA > 0 && magB > 0 ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0;
  const meanAbsDiff = count > 0 ? absDiffSum / count : 100;
  const distanceSim = Math.max(0, 1 - meanAbsDiff / 68);

  // Genre Jaccard check
  const gA = new Set(profileA.verifiedFacts.genres.map(normalizeGenreToken).filter(Boolean));
  const gB = new Set(profileB.verifiedFacts.genres.map(normalizeGenreToken).filter(Boolean));
  let intersection = 0;
  for (const g of gA) {
    if (gB.has(g)) intersection += 1;
  }
  const union = new Set([...gA, ...gB]).size;
  const genreJaccard = union > 0 ? intersection / union : 0;

  // Weighted composite (cosine dominates directional fit; distance penalizes scale gaps; genre grounds overlap)
  let combined = cosine * 0.55 + distanceSim * 0.25 + genreJaccard * 0.20;

  // Guardrail: never claim >= 75% similarity if films share zero genres and zero shared strong dimensions
  if (intersection === 0 && sharedStrengths.length === 0) {
    combined = Math.min(combined, 0.42);
  } else if (intersection === 1 && union >= 3 && sharedStrengths.length <= 1) {
    combined = Math.min(combined, 0.68);
  }

  const similarityPercent = Math.max(0, Math.min(96, Math.round(combined * 100)));
  const isApproximate = profileA.confidence === 'LOW' || profileB.confidence === 'LOW';

  diffs.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  const topDiff = diffs[0];

  let explanation = '';
  if (sharedStrengths.length >= 2) {
    explanation = `Closely aligned in ${sharedStrengths.slice(0, 2).join(' and ').toLowerCase()}`;
  } else if (sharedStrengths.length === 1) {
    explanation = `Shares ${sharedStrengths[0].toLowerCase()}`;
  } else if (intersection > 0) {
    explanation = 'Shares partial genre overlap with a distinct tonal balance';
  } else {
    explanation = 'Different tonal profiles with minimal overlap';
  }

  if (topDiff && Math.abs(topDiff.delta) >= 22) {
    explanation += `, while diverging most on ${topDiff.label.toLowerCase()}.`;
  } else {
    explanation += '.';
  }

  return {
    comparable: true,
    similarityPercent,
    isApproximate,
    sharedStrengths: sharedStrengths.slice(0, 3),
    biggestDifferences: diffs.slice(0, 3),
    explanation,
  };
}

export interface SimilarMovieResult {
  movie: DistrictMovie;
  similarityPercent: number;
  isApproximate: boolean;
  sharedStrengths: string[];
  explanation: string;
}

export function findSimilarMoviesByDNA(
  target: DistrictMovie,
  candidates: DistrictMovie[],
  tmdbByMovieId?: Record<string, TmdbEnrichmentResult | null>,
  limit = 4,
): SimilarMovieResult[] {
  const targetDna = computeMovieDNA(target, tmdbByMovieId?.[target.districtMovieId]);
  if (!targetDna.available) return [];

  const seen = new Set<string>([target.districtMovieId]);
  const out: SimilarMovieResult[] = [];

  for (const cand of candidates) {
    if (!cand?.districtMovieId || seen.has(cand.districtMovieId)) continue;
    seen.add(cand.districtMovieId);
    const candDna = computeMovieDNA(cand, tmdbByMovieId?.[cand.districtMovieId]);
    const cmp = compareMovieDNA(targetDna, candDna);
    if (!cmp.comparable || cmp.similarityPercent === null || cmp.similarityPercent < 45) {
      continue;
    }
    out.push({
      movie: cand,
      similarityPercent: cmp.similarityPercent,
      isApproximate: cmp.isApproximate,
      sharedStrengths: cmp.sharedStrengths,
      explanation: cmp.explanation,
    });
  }

  out.sort((a, b) => b.similarityPercent - a.similarityPercent || a.movie.title.localeCompare(b.movie.title));
  return out.slice(0, limit);
}

// ============================================================================
// 2. CineScope MoodMatch — Transparent, Penalised Emotional Recommendation Engine
// ============================================================================

export type MoodId =
  | 'feel_good'
  | 'laugh'
  | 'get_emotional'
  | 'thrill_me'
  | 'escape_reality'
  | 'think_deeply'
  | 'something_intense'
  | 'relax'
  | 'romantic'
  | 'surprise_me';

export type LegacyMoodId =
  | 'mind_bending'
  | 'thrilling'
  | 'terrifying'
  | 'emotional'
  | 'light_hearted'
  | 'visually_spectacular'
  | 'thought_provoking'
  | 'action_packed';

export function normalizeMoodId(id: string): MoodId {
  switch (id) {
    case 'light_hearted':
      return 'feel_good';
    case 'thrilling':
      return 'thrill_me';
    case 'emotional':
      return 'get_emotional';
    case 'visually_spectacular':
      return 'escape_reality';
    case 'mind_bending':
    case 'thought_provoking':
      return 'think_deeply';
    case 'terrifying':
    case 'action_packed':
      return 'something_intense';
    case 'feel_good':
    case 'laugh':
    case 'get_emotional':
    case 'thrill_me':
    case 'escape_reality':
    case 'think_deeply':
    case 'something_intense':
    case 'relax':
    case 'romantic':
    case 'surprise_me':
      return id;
    default:
      return 'feel_good';
  }
}

export type RuntimePreference = 'any' | 'short' | 'standard' | 'epic';
export type IntensityPreference = 'any' | 'light' | 'balanced' | 'intense';

export interface MoodMatchPreferences {
  language?: string; // 'All' or exact language string
  runtime?: RuntimePreference;
  intensity?: IntensityPreference;
  preferredGenre?: string; // 'All' or genre string
}

export interface MoodDefinition {
  id: MoodId;
  label: string;
  tagline: string;
  primaryGenres: string[];
  secondaryGenres: string[];
  conflictingGenres: string[];
  positiveTerms: string[];
  conflictingTerms: string[];
  /** Target Movie DNA weights (+ encourages high score, - penalizes high score) */
  dnaWeights: Partial<Record<MovieDnaDimensionKey, number>>;
  targetIntensity: 'light' | 'balanced' | 'intense';
}

export const MOOD_CATALOG: readonly MoodDefinition[] = [
  {
    id: 'feel_good',
    label: 'Feel Good',
    tagline: 'Warm, uplifting stories with heart',
    primaryGenres: ['family', 'comedy', 'musical'],
    secondaryGenres: ['adventure', 'romance', 'animation', 'sports'],
    conflictingGenres: ['horror', 'crime', 'thriller', 'war', 'psychological'],
    positiveTerms: ['uplifting', 'heartwarming', 'hope', 'friendship', 'family', 'joy', 'inspiring', 'charming', 'triumph', 'warm'],
    conflictingTerms: ['murder', 'brutal', 'terror', 'revenge', 'haunting', 'serial', 'torture', 'bloodshed', 'gore'],
    dnaWeights: { comedy: 0.45, emotionalIntensity: 0.25, suspense: -0.5, actionIntensity: -0.25 },
    targetIntensity: 'light',
  },
  {
    id: 'laugh',
    label: 'Laugh',
    tagline: 'Witty comedies and playful chaos',
    primaryGenres: ['comedy'],
    secondaryGenres: ['family', 'animation', 'musical'],
    conflictingGenres: ['horror', 'war', 'crime', 'thriller', 'psychological'],
    positiveTerms: ['comedy', 'funny', 'hilarious', 'laugh', 'humor', 'humour', 'witty', 'satire', 'quirky', 'misadventure', 'banter'],
    conflictingTerms: ['tragedy', 'grief', 'murder', 'terror', 'haunting', 'warfare', 'brutal'],
    dnaWeights: { comedy: 0.8, suspense: -0.45, actionIntensity: -0.2 },
    targetIntensity: 'light',
  },
  {
    id: 'get_emotional',
    label: 'Get Emotional',
    tagline: 'Deep human stories that linger',
    primaryGenres: ['drama', 'biography'],
    secondaryGenres: ['romance', 'family', 'history', 'war'],
    conflictingGenres: ['horror', 'comedy'],
    positiveTerms: ['family', 'loss', 'sacrifice', 'heart', 'bond', 'father', 'mother', 'redemption', 'grief', 'devotion', 'love', 'journey', 'courage'],
    conflictingTerms: ['slapstick', 'parody', 'spoof', 'gore'],
    dnaWeights: { emotionalIntensity: 0.75, narrativeComplexity: 0.2, comedy: -0.25 },
    targetIntensity: 'balanced',
  },
  {
    id: 'thrill_me',
    label: 'Thrill Me',
    tagline: 'Suspense, twists and high stakes',
    primaryGenres: ['thriller', 'mystery', 'spy', 'crime'],
    secondaryGenres: ['action', 'psychological', 'horror'],
    conflictingGenres: ['family', 'musical', 'romance', 'comedy'],
    positiveTerms: ['suspense', 'chase', 'hunt', 'suspect', 'murder', 'heist', 'survival', 'investigation', 'mole', 'undercover', 'conspiracy', 'danger', 'tension', 'operation'],
    conflictingTerms: ['lighthearted', 'feel-good', 'heartwarming', 'slapstick'],
    dnaWeights: { suspense: 0.75, pacing: 0.35, comedy: -0.4 },
    targetIntensity: 'intense',
  },
  {
    id: 'escape_reality',
    label: 'Escape Reality',
    tagline: 'Grand worlds, fantasy and sci-fi',
    primaryGenres: ['fantasy', 'sci-fi', 'mythology', 'epic', 'animation'],
    secondaryGenres: ['adventure'],
    conflictingGenres: ['documentary', 'biography', 'crime'],
    positiveTerms: ['epic', 'kingdom', 'world', 'galaxy', 'myth', 'mythological', 'legend', 'realm', 'odyssey', 'universe', 'magic', 'spectacle', 'cosmic', 'planet'],
    conflictingTerms: ['courtroom', 'mundane', 'documentary'],
    dnaWeights: { visualSpectacle: 0.75, atmosphere: 0.35 },
    targetIntensity: 'balanced',
  },
  {
    id: 'think_deeply',
    label: 'Think Deeply',
    tagline: 'Layered narratives and lasting ideas',
    primaryGenres: ['mystery', 'psychological', 'documentary', 'sci-fi'],
    secondaryGenres: ['drama', 'history', 'biography', 'crime', 'spy'],
    conflictingGenres: ['family', 'musical'],
    positiveTerms: ['truth', 'justice', 'moral', 'identity', 'memory', 'conspiracy', 'timeline', 'political', 'society', 'philosophy', 'conflict', 'deception', 'twist', 'unravel'],
    conflictingTerms: ['slapstick', 'mindless', 'parody'],
    dnaWeights: { narrativeComplexity: 0.75, atmosphere: 0.25, comedy: -0.25 },
    targetIntensity: 'balanced',
  },
  {
    id: 'something_intense',
    label: 'Something Intense',
    tagline: 'High-adrenaline action, grit or chills',
    primaryGenres: ['action', 'war', 'horror'],
    secondaryGenres: ['thriller', 'crime', 'spy', 'epic'],
    conflictingGenres: ['family', 'romance', 'comedy', 'musical'],
    positiveTerms: ['battle', 'fight', 'combat', 'mission', 'revenge', 'explosion', 'terror', 'ghost', 'survival', 'clash', 'gang', 'warrior', 'brutal', 'assault'],
    conflictingTerms: ['gentle', 'lighthearted', 'heartwarming', 'cozy'],
    dnaWeights: { actionIntensity: 0.6, suspense: 0.45, pacing: 0.3, comedy: -0.45 },
    targetIntensity: 'intense',
  },
  {
    id: 'relax',
    label: 'Relax',
    tagline: 'Easy-going, comforting cinema',
    primaryGenres: ['family', 'animation', 'musical'],
    secondaryGenres: ['comedy', 'romance', 'adventure'],
    conflictingGenres: ['horror', 'thriller', 'war', 'crime', 'action', 'psychological'],
    positiveTerms: ['warm', 'gentle', 'charming', 'friends', 'light', 'music', 'heartwarming', 'comfort', 'pleasant', 'playful'],
    conflictingTerms: ['murder', 'terror', 'brutal', 'explosion', 'combat', 'nightmare', 'blood', 'revenge', 'warfare'],
    dnaWeights: { comedy: 0.4, suspense: -0.65, actionIntensity: -0.55 },
    targetIntensity: 'light',
  },
  {
    id: 'romantic',
    label: 'Romance',
    tagline: 'Love, chemistry and heartfelt pairings',
    primaryGenres: ['romance'],
    secondaryGenres: ['musical', 'drama', 'comedy'],
    conflictingGenres: ['horror', 'war', 'crime', 'action'],
    positiveTerms: ['love', 'romance', 'romantic', 'couple', 'passion', 'destiny', 'relationship', 'wedding', 'heart', 'longing', 'affection'],
    conflictingTerms: ['murder', 'combat', 'explosion', 'terror', 'gang', 'espionage'],
    dnaWeights: { emotionalIntensity: 0.5, actionIntensity: -0.45, suspense: -0.35 },
    targetIntensity: 'light',
  },
  {
    id: 'surprise_me',
    label: 'Surprise Me',
    tagline: 'Curated live standout from local listings',
    primaryGenres: [],
    secondaryGenres: [],
    conflictingGenres: [],
    positiveTerms: [],
    conflictingTerms: [],
    dnaWeights: {},
    targetIntensity: 'balanced',
  },
] as const;

export interface MoodMatchRecommendation {
  movie: DistrictMovie;
  moodId: MoodId;
  /** 0..100 normalized compatibility score, or null for exploratory Surprise Me picks */
  matchScore: number | null;
  matchStrength: 'STRONG' | 'MODERATE' | 'EXPLORATORY';
  confidence: ConfidenceLevel;
  reasons: string[];
  explanation: string;
  basedOnMetadata: boolean;
}

function deriveMovieIntensity(dna: MovieDnaProfile): 'light' | 'balanced' | 'intense' {
  if (!dna.available) return 'balanced';
  const get = (k: MovieDnaDimensionKey) => dna.attributes.find((a) => a.key === k)?.score ?? 20;
  const intensityIndex = Math.max(get('actionIntensity'), get('suspense')) * 0.65 + get('pacing') * 0.35;
  if (intensityIndex >= 62) return 'intense';
  if (intensityIndex <= 32) return 'light';
  return 'balanced';
}

function matchesPreferences(
  movie: DistrictMovie,
  signals: ReturnType<typeof extractNormalizedSignals>,
  dna: MovieDnaProfile,
  prefs?: MoodMatchPreferences,
): { passesHardFilters: boolean; bonus: number; preferenceNote: string | null } {
  if (!prefs) return { passesHardFilters: true, bonus: 0, preferenceNote: null };

  // Language filter (strict)
  if (prefs.language && prefs.language !== 'All') {
    const langLower = prefs.language.trim().toLowerCase();
    const hasLang = (movie.languages ?? []).some((l) => l.trim().toLowerCase() === langLower);
    if (!hasLang) return { passesHardFilters: false, bonus: 0, preferenceNote: null };
  }

  // Preferred genre filter (strict when explicitly chosen)
  if (prefs.preferredGenre && prefs.preferredGenre !== 'All') {
    const targetG = normalizeGenreToken(prefs.preferredGenre);
    if (!signals.canonicalGenres.has(targetG)) {
      return { passesHardFilters: false, bonus: 0, preferenceNote: null };
    }
  }

  let bonus = 0;
  let preferenceNote: string | null = null;

  // Runtime preference
  if (prefs.runtime && prefs.runtime !== 'any') {
    if (signals.runtimeMinutes === null) {
      // Unknown runtime cannot satisfy a strict runtime filter
      return { passesHardFilters: false, bonus: 0, preferenceNote: null };
    }
    const mins = signals.runtimeMinutes;
    const matchesRuntime =
      (prefs.runtime === 'short' && mins <= 115) ||
      (prefs.runtime === 'standard' && mins >= 110 && mins <= 155) ||
      (prefs.runtime === 'epic' && mins >= 150);
    if (!matchesRuntime) return { passesHardFilters: false, bonus: 0, preferenceNote: null };
    bonus += 6;
    preferenceNote = `fits your ${prefs.runtime} runtime preference (${mins} min)`;
  }

  // Intensity preference
  if (prefs.intensity && prefs.intensity !== 'any') {
    const filmIntensity = deriveMovieIntensity(dna);
    if (filmIntensity !== prefs.intensity) {
      return { passesHardFilters: false, bonus: 0, preferenceNote: null };
    }
    bonus += 6;
  }

  return { passesHardFilters: true, bonus, preferenceNote };
}

export function matchMoviesToMood(
  movies: DistrictMovie[],
  moodInput: MoodId | LegacyMoodId,
  tmdbByMovieId?: Record<string, TmdbEnrichmentResult | null>,
  seed: number = 0,
  preferences?: MoodMatchPreferences,
): MoodMatchRecommendation[] {
  if (!movies || movies.length === 0) return [];

  const moodId = normalizeMoodId(moodInput);

  // Deduplicate catalog strictly by districtMovieId
  const uniqueMovies: DistrictMovie[] = [];
  const seenIds = new Set<string>();
  for (const m of movies) {
    if (!m?.districtMovieId || seenIds.has(m.districtMovieId)) continue;
    seenIds.add(m.districtMovieId);
    uniqueMovies.push(m);
  }
  if (uniqueMovies.length === 0) return [];

  // Surprise Me: honest, preference-respecting varied selection (no fabricated 92% match scores)
  if (moodId === 'surprise_me') {
    const eligible = uniqueMovies.filter((movie) => {
      const tmdb = tmdbByMovieId?.[movie.districtMovieId] ?? null;
      const signals = extractNormalizedSignals(movie, tmdb);
      const dna = computeMovieDNA(movie, tmdb);
      return matchesPreferences(movie, signals, dna, preferences).passesHardFilters;
    });
    if (eligible.length === 0) return [];
    const shift = Math.abs(seed) % eligible.length;
    const rotated = [...eligible.slice(shift), ...eligible.slice(0, shift)];

    return rotated.slice(0, 6).map((movie) => {
      const tmdb = tmdbByMovieId?.[movie.districtMovieId] ?? null;
      const signals = extractNormalizedSignals(movie, tmdb);
      const reasons: string[] = [];
      if (signals.rawGenres.length > 0) {
        reasons.push(`Currently playing in ${signals.rawGenres.slice(0, 2).join(' & ')}`);
      }
      if (movie.languages.length > 0) {
        reasons.push(`Available in ${movie.languages.slice(0, 2).join(' / ')}`);
      }
      if (signals.rating !== null) {
        reasons.push(`Rated ${signals.rating.toFixed(1)}/10 on TMDB`);
      }
      if (reasons.length === 0) {
        reasons.push('Live theatrical screening in your selected city');
      }
      const explanation = `Curated live pick — ${reasons.slice(0, 2).join(', ')}.`;
      return {
        movie,
        moodId,
        matchScore: null,
        matchStrength: 'EXPLORATORY',
        confidence: signals.canonicalGenres.size > 0 ? 'MODERATE' : 'LOW',
        reasons,
        explanation,
        basedOnMetadata: signals.canonicalGenres.size > 0,
      };
    });
  }

  const mood = MOOD_CATALOG.find((m) => m.id === moodId);
  if (!mood) return [];

  const scored: MoodMatchRecommendation[] = [];

  for (const movie of uniqueMovies) {
    const tmdb = tmdbByMovieId?.[movie.districtMovieId] ?? null;
    const signals = extractNormalizedSignals(movie, tmdb);
    const dna = computeMovieDNA(movie, tmdb);

    const prefCheck = matchesPreferences(movie, signals, dna, preferences);
    if (!prefCheck.passesHardFilters) continue;

    // Exclude movies with zero usable metadata from mood matching (do not guess)
    if (!dna.available) continue;

    const primaryGenreHits = mood.primaryGenres.filter((g) => signals.canonicalGenres.has(g));
    const secondaryGenreHits = mood.secondaryGenres.filter((g) => signals.canonicalGenres.has(g));
    const conflictGenreHits = mood.conflictingGenres.filter((g) => signals.canonicalGenres.has(g));

    const positiveTermHits = mood.positiveTerms.filter((t) => hasWholeTerm(signals.fullText, t));
    const conflictTermHits = mood.conflictingTerms.filter((t) => hasWholeTerm(signals.fullText, t));

    // Must have at least one genuine positive mood signal
    if (primaryGenreHits.length === 0 && secondaryGenreHits.length === 0 && positiveTermHits.length === 0) {
      continue;
    }

    // Strict romance guardrail: do not recommend a generic Drama/Action film for Romance without Romance genre or explicit romantic synopsis cues
    if (moodId === 'romantic' && primaryGenreHits.length === 0 && positiveTermHits.length < 2) {
      continue;
    }

    // Strict comedy guardrail: do not recommend a non-comedy without comedy genre or multiple comedy cues
    if (moodId === 'laugh' && primaryGenreHits.length === 0 && positiveTermHits.length < 2) {
      continue;
    }

    // Compute normalized compatibility score (0..100)
    let score = 0;

    // 1. Genre alignment (capped so a single broad genre cannot automatically hit 90%+)
    if (primaryGenreHits.length >= 2) score += 52;
    else if (primaryGenreHits.length === 1) score += 38;
    score += Math.min(20, secondaryGenreHits.length * 12);

    // 2. Whole-word synopsis theme alignment
    score += Math.min(24, positiveTermHits.length * 9);

    // 3. Movie DNA emotional/intensity vector alignment
    let dnaContribution = 0;
    for (const [dimKey, weight] of Object.entries(mood.dnaWeights) as Array<[MovieDnaDimensionKey, number]>) {
      const attrScore = dna.attributes.find((a) => a.key === dimKey)?.score;
      if (typeof attrScore !== 'number') continue;
      // Normalized around neutral 35
      const delta = (attrScore - 35) / 60;
      dnaContribution += delta * weight * 26;
    }
    score += Math.max(-28, Math.min(24, dnaContribution));

    // 4. Explicit penalties for conflicting genres and conflicting synopsis tone
    const genrePenalty =
      primaryGenreHits.length > 0
        ? Math.min(22, conflictGenreHits.length * 11)
        : Math.min(40, conflictGenreHits.length * 18);
    const termPenalty = Math.min(26, conflictTermHits.length * 13);
    score -= genrePenalty + termPenalty;

    // 5. Optional verified bonus signals (IMAX for Escape Reality, user preference alignment)
    if (moodId === 'escape_reality' && signals.hasImax) {
      score += 8;
    }
    score += prefCheck.bonus;

    // 6. Confidence discount when metadata is sparse (single genre + no synopsis)
    const isSparseMetadata = signals.canonicalGenres.size <= 1 && signals.synopsisText.length < 25;
    if (isSparseMetadata) {
      score = Math.min(score, 58);
    }

    const rounded = Math.round(Math.max(0, Math.min(96, score)));

    // Minimum compatibility floor: reject poor/weak matches instead of forcing nonsensical results
    if (rounded < 38) continue;

    // Determine honest confidence
    let confidence: ConfidenceLevel = 'LOW';
    if (primaryGenreHits.length > 0 && (positiveTermHits.length > 0 || secondaryGenreHits.length > 0)) {
      confidence = 'HIGH';
    } else if (primaryGenreHits.length > 0 || (secondaryGenreHits.length > 0 && positiveTermHits.length > 0)) {
      confidence = 'MODERATE';
    }
    if (isSparseMetadata && confidence === 'HIGH') {
      confidence = 'MODERATE';
    }

    // Build grounded, human-readable explanation directly from actual metadata factors
    const reasons: string[] = [];
    const matchedGenreLabels = [...primaryGenreHits, ...secondaryGenreHits].slice(0, 2).map(prettyGenre);
    if (matchedGenreLabels.length > 0) {
      reasons.push(`Combines ${matchedGenreLabels.join(' and ').toLowerCase()} elements`);
    }
    if (positiveTermHits.length > 0) {
      reasons.push(`synopsis highlights ${positiveTermHits.slice(0, 2).join(' and ')}`);
    }
    const filmIntensity = deriveMovieIntensity(dna);
    if (filmIntensity === mood.targetIntensity) {
      reasons.push(
        filmIntensity === 'light'
          ? 'keeps emotional intensity light'
          : filmIntensity === 'intense'
            ? 'delivers high intensity'
            : 'balances pacing and emotional weight',
      );
    }
    if (moodId === 'escape_reality' && signals.hasImax) {
      reasons.push('verified for IMAX large-format screening');
    }
    if (prefCheck.preferenceNote) {
      reasons.push(prefCheck.preferenceNote);
    }

    const explanation =
      reasons.length > 0
        ? `Recommended because it ${reasons[0].charAt(0).toLowerCase()}${reasons[0].slice(1)}${reasons[1] ? ` and ${reasons[1]}` : ''}.`
        : `Matches ${mood.label.toLowerCase()} based on verified listing metadata.`;

    scored.push({
      movie,
      moodId,
      matchScore: rounded,
      matchStrength: rounded >= 68 ? 'STRONG' : rounded >= 48 ? 'MODERATE' : 'EXPLORATORY',
      confidence,
      reasons,
      explanation,
      basedOnMetadata: true,
    });
  }

  scored.sort(
    (a, b) =>
      (b.matchScore ?? 0) - (a.matchScore ?? 0) ||
      a.movie.title.localeCompare(b.movie.title),
  );
  return scored;
}

export function getTopMoodsForMovie(
  movie: DistrictMovie,
  tmdb?: TmdbEnrichmentResult | null,
): Array<{ mood: MoodDefinition; score: number; reason: string }> {
  const results: Array<{ mood: MoodDefinition; score: number; reason: string }> = [];
  for (const mood of MOOD_CATALOG) {
    if (mood.id === 'surprise_me') continue;
    const matches = matchMoviesToMood([movie], mood.id, {
      [movie.districtMovieId]: tmdb ?? null,
    });
    if (matches.length > 0 && matches[0].matchScore !== null && matches[0].matchScore >= 48) {
      results.push({
        mood,
        score: matches[0].matchScore,
        reason: matches[0].explanation,
      });
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 3);
}

// ============================================================================
// 3. Crowd Intelligence — Honest Occupancy Classification (No Manufactured Urgency)
// ============================================================================

export type CrowdOccupancyTier = 'LOW' | 'MODERATE' | 'HIGH' | 'SOLD_OUT' | 'UNAVAILABLE';

export interface CrowdIntelligenceSummary {
  tier: CrowdOccupancyTier;
  label: string;
  occupancyPercent: number | null;
  detail: string;
  verified: boolean;
}

export function computeCrowdOccupancy(
  availableSeats: number | null,
  totalSeats: number | null,
): CrowdIntelligenceSummary {
  if (
    availableSeats === null ||
    totalSeats === null ||
    !Number.isFinite(availableSeats) ||
    !Number.isFinite(totalSeats) ||
    totalSeats <= 0
  ) {
    return {
      tier: 'UNAVAILABLE',
      label: 'Occupancy unavailable',
      occupancyPercent: null,
      detail: 'Live hall capacity data was not supplied for this screening.',
      verified: false,
    };
  }

  const clampedAvail = Math.max(0, Math.min(totalSeats, availableSeats));
  const occupiedCount = totalSeats - clampedAvail;
  const occupancyPercent = Math.round((occupiedCount / totalSeats) * 100);

  if (clampedAvail === 0) {
    return {
      tier: 'SOLD_OUT',
      label: 'Full hall',
      occupancyPercent: 100,
      detail: `0 of ${totalSeats} seats currently open.`,
      verified: true,
    };
  }
  if (occupancyPercent >= 70) {
    return {
      tier: 'HIGH',
      label: 'High occupancy',
      occupancyPercent,
      detail: `${occupancyPercent}% filled (${clampedAvail} of ${totalSeats} open).`,
      verified: true,
    };
  }
  if (occupancyPercent >= 35) {
    return {
      tier: 'MODERATE',
      label: 'Moderate occupancy',
      occupancyPercent,
      detail: `${occupancyPercent}% filled (${clampedAvail} of ${totalSeats} open).`,
      verified: true,
    };
  }
  return {
    tier: 'LOW',
    label: 'Low occupancy',
    occupancyPercent,
    detail: `${occupancyPercent}% filled (${clampedAvail} of ${totalSeats} open).`,
    verified: true,
  };
}

// ============================================================================
// 4. Format Intelligence — Clear Distinction Between Projection & Audio Formats
// ============================================================================

export interface ScreeningFormatGuide {
  id: 'IMAX' | '3D' | '4DX' | 'DOLBY_ATMOS' | '2D';
  name: string;
  category: 'Projection Format' | 'Audio System' | 'Motion Experience';
  tagline: string;
  whatToExpect: string;
  matchRegex: RegExp;
}

export const SCREENING_FORMAT_GUIDES: readonly ScreeningFormatGuide[] = [
  {
    id: 'IMAX',
    name: 'IMAX',
    category: 'Projection Format',
    tagline: 'Expanded aspect ratio and precision laser projection',
    whatToExpect:
      'Floor-to-ceiling curved screen geometry with calibrated contrast and surround sound. Only listed when verified by local cinema schedules.',
    matchRegex: /\bimax\b/i,
  },
  {
    id: '3D',
    name: '3D',
    category: 'Projection Format',
    tagline: 'Stereoscopic depth with polarised lenses',
    whatToExpect:
      'Dual-image depth projection suited to centre-hall seating where horizontal viewing angles stay balanced.',
    matchRegex: /\b3d\b/i,
  },
  {
    id: '4DX',
    name: '4DX',
    category: 'Motion Experience',
    tagline: 'Synchronised motion seats and environmental effects',
    whatToExpect:
      'Articulated seating combined with wind, mist, and lighting cues designed for high-energy action spectacles.',
    matchRegex: /\b4dx\b/i,
  },
  {
    id: 'DOLBY_ATMOS',
    name: 'Dolby Atmos',
    category: 'Audio System',
    tagline: '360-degree object-based overhead spatial audio',
    whatToExpect:
      'Audio system (not a projection format) placing individual sound objects across ceiling and surround channels — pairs with 2D, 3D, or laser screens.',
    matchRegex: /\batmos\b|\bdolby\b/i,
  },
  {
    id: '2D',
    name: 'Standard 2D',
    category: 'Projection Format',
    tagline: 'Direct director-intended framing without eyewear',
    whatToExpect:
      'Bright, colour-accurate digital projection with the widest showtime availability across every neighbourhood cinema.',
    matchRegex: /\b2d\b/i,
  },
] as const;
