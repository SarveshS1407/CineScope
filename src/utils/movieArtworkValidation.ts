/**
 * Canonical Movie Artwork Identity & Validation Layer.
 *
 * Prevents cross-movie artwork mismatches (such as "AOT" matching "Our Aotearoa" or
 * "Ramayana" (2026) matching an unrelated Russian film) by enforcing:
 * 1. Exact/whole-word canonical title verification (NEVER blind mid-word `.includes()`)
 * 2. Release-year consistency check (±1 year tolerance when year is known)
 * 3. Language-family consistency check (rejects unrelated foreign homonyms)
 * 4. Strict movie-ID-bound artwork resolution priority:
 *      (1) Verified official TMDB backdrop for the exact movie ID
 *      (2) Verified official promotional still from the exact movie
 *      (3) Same-movie verified District poster (adapted carefully — never stretched)
 *      (4) Neutral CineScope branded fallback (never another movie's image)
 */

export type MovieArtworkType = 'backdrop' | 'still' | 'poster' | 'trailer_thumbnail';
export type MovieArtworkSource = 'tmdb' | 'district' | 'fallback';
export type MovieArtworkVerificationStatus =
  | 'verified_exact'
  | 'same_movie_poster_fallback'
  | 'neutral_fallback';

export interface VerifiedMovieArtworkRecord {
  movieId: string;
  tmdbId: number | null;
  artworkType: MovieArtworkType;
  imageUrl: string | null;
  posterUrl: string | null;
  source: MovieArtworkSource;
  verificationStatus: MovieArtworkVerificationStatus;
  /**
   * 'landscape' => true widescreen official backdrop/still (render full-bleed cover)
   * 'poster-adapted' => vertical poster of THIS exact movie (render blurred ambient layer + crisp unstretched poster)
   * 'neutral-fallback' => no verified image exists (render CineScope branded placeholder)
   */
  treatment: 'landscape' | 'poster-adapted' | 'neutral-fallback';
}

export interface TmdbSearchCandidate {
  id?: unknown;
  title?: unknown;
  original_title?: unknown;
  original_language?: unknown;
  release_date?: unknown;
  popularity?: unknown;
  vote_count?: unknown;
  backdrop_path?: unknown;
  poster_path?: unknown;
}

export interface CanonicalTmdbMatchQuery {
  title: string;
  year?: string | null;
  languages?: string[];
}

const LANGUAGE_NAME_TO_ISO: Record<string, string[]> = {
  english: ['en'],
  hindi: ['hi', 'sa'],
  tamil: ['ta'],
  telugu: ['te'],
  malayalam: ['ml'],
  kannada: ['kn'],
  marathi: ['mr'],
  bengali: ['bn'],
  punjabi: ['pa'],
  gujarati: ['gu'],
  odia: ['or'],
  assamese: ['as'],
  sanskrit: ['sa', 'hi'],
  japanese: ['ja'],
  korean: ['ko'],
  chinese: ['zh'],
  mandarin: ['zh'],
  french: ['fr'],
  spanish: ['es'],
  german: ['de'],
  italian: ['it'],
  russian: ['ru'],
};

export function normalizeCanonicalTitle(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractReleaseYear(raw?: string | null): number | null {
  if (!raw) return null;
  const m = String(raw).match(/\b(19|20)\d{2}\b/);
  return m ? Number(m[0]) : null;
}

export function mapLanguagesToIsoCodes(languages?: string[]): Set<string> {
  const codes = new Set<string>();
  for (const lang of languages ?? []) {
    const key = lang.trim().toLowerCase();
    const mapped = LANGUAGE_NAME_TO_ISO[key];
    if (mapped) {
      for (const c of mapped) codes.add(c);
    } else if (key.length === 2) {
      codes.add(key);
    }
  }
  return codes;
}

/**
 * Checks whether two normalized titles represent the same movie title WITHOUT allowing
 * dangerous mid-word substring matches (e.g., "aot" MUST NEVER match "our aotearoa").
 */
export function evaluateTitleMatchQuality(
  queryTitle: string,
  candidateTitle: string,
  candidateOriginalTitle = '',
): 'exact' | 'subtitle_prefix' | 'none' {
  const target = normalizeCanonicalTitle(queryTitle);
  if (target.length < 2) return 'none';

  const candT = normalizeCanonicalTitle(candidateTitle);
  const candOT = normalizeCanonicalTitle(candidateOriginalTitle);

  if (candT === target || (candOT.length > 0 && candOT === target)) {
    return 'exact';
  }

  // Allow safe whole-word subtitle extension ONLY for longer titles (>= 6 chars),
  // e.g., "ramayana" matching "ramayana part 1" or "ramayana: the legend"
  // NEVER for short acronyms like "aot" or "om" or "kgf".
  if (target.length >= 6) {
    if (candT.startsWith(`${target} `) || target.startsWith(`${candT} `)) {
      if (candT.length >= 6) return 'subtitle_prefix';
    }
    if (
      candOT.length >= 6 &&
      (candOT.startsWith(`${target} `) || target.startsWith(`${candOT} `))
    ) {
      return 'subtitle_prefix';
    }
  }

  return 'none';
}

/**
 * Selects a strictly verified TMDB search candidate for a District movie.
 * Returns `null` rather than ever returning a cross-movie false positive.
 */
export function selectVerifiedTmdbCandidate(
  candidates: readonly TmdbSearchCandidate[],
  query: CanonicalTmdbMatchQuery,
): TmdbSearchCandidate | null {
  const targetNorm = normalizeCanonicalTitle(query.title);
  if (targetNorm.length < 2) return null;

  const queryYear = extractReleaseYear(query.year);
  const expectedLangs = mapLanguagesToIsoCodes(query.languages);
  const hasExpectedLangs = expectedLangs.size > 0;
  const isShortAcronym = targetNorm.length <= 4;

  let bestCandidate: TmdbSearchCandidate | null = null;
  let bestScore = -Infinity;

  for (const cand of candidates) {
    if (typeof cand.id !== 'number' || !Number.isFinite(cand.id)) continue;

    const titleQuality = evaluateTitleMatchQuality(
      query.title,
      String(cand.title ?? ''),
      String(cand.original_title ?? ''),
    );
    if (titleQuality === 'none') continue;

    // Short titles (<= 4 chars like "AOT") MUST match the exact whole title
    if (isShortAcronym && titleQuality !== 'exact') continue;

    const candYear = extractReleaseYear(String(cand.release_date ?? ''));
    const candLang = String(cand.original_language ?? '').trim().toLowerCase();

    // Release year validation: reject movies > 2 years away when District gave a release year
    let yearScore = 0;
    if (queryYear !== null) {
      if (candYear === null) {
        // Missing release date on TMDB is risky for short/ambiguous titles
        if (isShortAcronym) continue;
        yearScore = -10;
      } else {
        const diff = Math.abs(candYear - queryYear);
        if (diff === 0) yearScore = 45;
        else if (diff === 1) yearScore = 24;
        else continue; // Reject homonyms from other eras (e.g., 1992 or 2021 films)
      }
    }

    // Language validation: reject foreign homonyms (e.g., Russian film for Indian Ramayana,
    // or English film for Malayalam/Tamil AOT)
    let langScore = 0;
    if (hasExpectedLangs && candLang) {
      if (expectedLangs.has(candLang)) {
        langScore = 35;
      } else {
        // Reject completely unrelated original_language
        continue;
      }
    }

    const titleScore = titleQuality === 'exact' ? 60 : 28;
    const artBonus =
      (typeof cand.backdrop_path === 'string' && cand.backdrop_path.startsWith('/') ? 6 : 0) +
      (typeof cand.poster_path === 'string' && cand.poster_path.startsWith('/') ? 4 : 0);
    const popBonus =
      typeof cand.popularity === 'number' && Number.isFinite(cand.popularity)
        ? Math.min(8, Math.log10(Math.max(1, cand.popularity)) * 3)
        : 0;

    const totalScore = titleScore + yearScore + langScore + artBonus + popBonus;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestCandidate = cand;
    }
  }

  return bestCandidate;
}

export interface HeroArtworkInput {
  movie: {
    districtMovieId: string;
    title: string;
    posterUrl?: string | null;
  };
  enrichment?: {
    matched: boolean;
    movieId?: string | null;
    tmdbId: number | null;
    backdropUrl: string | null;
    posterUrl: string | null;
    gallery?: ReadonlyArray<{ url: string; kind: 'backdrop' | 'poster' }>;
  } | null;
  failedUrls?: ReadonlySet<string>;
}

/**
 * Resolves verified hero artwork for a movie strictly bound to `movie.districtMovieId`.
 * Never returns artwork belonging to another movie.
 */
export function resolveVerifiedHeroArtwork(input: HeroArtworkInput): VerifiedMovieArtworkRecord {
  const { movie, enrichment, failedUrls } = input;
  const isUsableUrl = (url: string | null | undefined): url is string =>
    typeof url === 'string' &&
    url.trim().length > 0 &&
    !(failedUrls && failedUrls.has(url));

  const enrichmentBelongsToMovie = Boolean(
    enrichment &&
      enrichment.matched &&
      typeof enrichment.tmdbId === 'number' &&
      (!enrichment.movieId || enrichment.movieId === movie.districtMovieId),
  );

  const canonicalPoster = isUsableUrl(movie.posterUrl)
    ? movie.posterUrl
    : enrichmentBelongsToMovie && isUsableUrl(enrichment?.posterUrl)
      ? enrichment!.posterUrl
      : null;

  // Priority 1: Verified official movie landscape backdrop for this exact movie
  if (enrichmentBelongsToMovie && isUsableUrl(enrichment?.backdropUrl)) {
    return {
      movieId: movie.districtMovieId,
      tmdbId: enrichment!.tmdbId,
      artworkType: 'backdrop',
      imageUrl: enrichment!.backdropUrl,
      posterUrl: canonicalPoster,
      source: 'tmdb',
      verificationStatus: 'verified_exact',
      treatment: 'landscape',
    };
  }

  // Priority 2: Verified official promotional landscape still from this exact movie
  if (enrichmentBelongsToMovie && Array.isArray(enrichment?.gallery)) {
    const still = enrichment!.gallery.find(
      (g) => g.kind === 'backdrop' && isUsableUrl(g.url),
    );
    if (still) {
      return {
        movieId: movie.districtMovieId,
        tmdbId: enrichment!.tmdbId,
        artworkType: 'still',
        imageUrl: still.url,
        posterUrl: canonicalPoster,
        source: 'tmdb',
        verificationStatus: 'verified_exact',
        treatment: 'landscape',
      };
    }
  }

  // Priority 3: Same-movie verified District (or verified TMDB) poster adapted carefully
  if (canonicalPoster) {
    return {
      movieId: movie.districtMovieId,
      tmdbId: enrichmentBelongsToMovie ? enrichment!.tmdbId : null,
      artworkType: 'poster',
      imageUrl: canonicalPoster,
      posterUrl: canonicalPoster,
      source: isUsableUrl(movie.posterUrl) ? 'district' : 'tmdb',
      verificationStatus: 'same_movie_poster_fallback',
      treatment: 'poster-adapted',
    };
  }

  // Priority 4: Neutral CineScope branded fallback (never another movie's artwork)
  return {
    movieId: movie.districtMovieId,
    tmdbId: null,
    artworkType: 'poster',
    imageUrl: null,
    posterUrl: null,
    source: 'fallback',
    verificationStatus: 'neutral_fallback',
    treatment: 'neutral-fallback',
  };
}
