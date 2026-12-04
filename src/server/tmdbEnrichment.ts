/**
 * Server-side TMDB Supplementary Metadata & Verified IMAX Classification Helper
 *
 * Strictly supplementary:
 * - Reuses existing server env vars TMDB_ACCESS_TOKEN / TMDB_API_KEY without ever exposing them.
 * - NEVER creates standalone movies, cinemas, showtimes, or seat inventory.
 * - ONLY enriches genuinely discovered District movies with verified ratings, official YouTube
 *   videos (trailers, teasers, featurettes, behind-the-scenes, interviews), official promotional
 *   posters/stills, cast & crew, production metadata, verified TMDB reviews, and IMAX tags.
 */

import {
  extractReleaseYear,
  normalizeCanonicalTitle,
  selectVerifiedTmdbCandidate,
} from '../utils/movieArtworkValidation';
import { normalizeLanguageName } from '../engine/industryClassification';

export type ImaxMovieClassification =
  | 'SHOWING_IN_IMAX_LOCAL'
  | 'OFFICIALLY_RELEASED_IN_IMAX'
  | 'VERIFIED_IMAX_COMPATIBLE';

export interface TmdbPromoMediaItem {
  url: string;
  kind: 'backdrop' | 'poster';
  aspectRatio: number;
}

export interface TmdbPromoVideoItem {
  key: string;
  name: string;
  type: string; // Trailer | Teaser | Featurette | Behind the Scenes | Clip | Bloopers | etc.
  official: boolean;
  publishedAt: string | null;
  url: string;
  embedUrl: string;
  thumbnailUrl: string;
}

export interface TmdbCastMember {
  name: string;
  role: string;
  profileUrl: string | null;
}

export interface TmdbCrewMember {
  name: string;
  job: string;
  department: string;
}

export interface TmdbVerifiedReview {
  id: string;
  author: string;
  rating: number | null;
  content: string;
  createdAt: string | null;
}

export interface TmdbEnrichmentResult {
  matched: boolean;
  movieId: string | null;
  tmdbId: number | null;
  rating: number | null;
  voteCount: number | null;
  ratingSource: 'TMDB' | null;
  tagline: string | null;
  overview: string | null;
  runtimeMinutes: number | null;
  backdropUrl: string | null;
  posterUrl: string | null;
  trailerUrl: string | null;
  trailerName: string | null;
  videos: TmdbPromoVideoItem[];
  gallery: TmdbPromoMediaItem[];
  director: string | null;
  cast: TmdbCastMember[];
  crew: TmdbCrewMember[];
  productionCompanies: string[];
  productionCountries: string[];
  spokenLanguages: string[];
  originalLanguageCode: string | null;
  originalLanguage: string | null;
  budget: number | null;
  revenue: number | null;
  originalTitle: string | null;
  releaseStatus: string | null;
  keywords: string[];
  reviews: TmdbVerifiedReview[];
  imaxClassification: 'OFFICIALLY_RELEASED_IN_IMAX' | 'VERIFIED_IMAX_COMPATIBLE' | null;
  imaxClassificationReason: string | null;
  retrievedAt: string;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const enrichCache = new Map<string, { expiresAt: number; value: TmdbEnrichmentResult }>();

function emptyResult(movieId: string | null = null): TmdbEnrichmentResult {
  return {
    matched: false,
    movieId,
    tmdbId: null,
    rating: null,
    voteCount: null,
    ratingSource: null,
    tagline: null,
    overview: null,
    runtimeMinutes: null,
    backdropUrl: null,
    posterUrl: null,
    trailerUrl: null,
    trailerName: null,
    videos: [],
    gallery: [],
    director: null,
    cast: [],
    crew: [],
    productionCompanies: [],
    productionCountries: [],
    spokenLanguages: [],
    originalLanguageCode: null,
    originalLanguage: null,
    budget: null,
    revenue: null,
    originalTitle: null,
    releaseStatus: null,
    keywords: [],
    reviews: [],
    imaxClassification: null,
    imaxClassificationReason: null,
    retrievedAt: new Date().toISOString(),
  };
}

function normalizeTitleForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function tmdbFetchJson(pathWithQuery: string): Promise<Record<string, unknown> | null> {
  const token = process.env.TMDB_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!token && !apiKey) return null;

  const sep = pathWithQuery.includes('?') ? '&' : '?';
  const url = token
    ? `https://api.themoviedb.org/3${pathWithQuery}`
    : `https://api.themoviedb.org/3${pathWithQuery}${sep}api_key=${encodeURIComponent(apiKey!)}`;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTmdbMovieEnrichment(params: {
  movieId?: string | null;
  title: string;
  year?: string | null;
  languages?: string[];
}): Promise<TmdbEnrichmentResult> {
  const cleanTitle = params.title.trim();
  const movieId = params.movieId?.trim() || null;
  if (cleanTitle.length < 2) return emptyResult(movieId);

  const yearNum = extractReleaseYear(params.year);
  const yearStr = yearNum ? String(yearNum) : '';
  const langKey = (params.languages ?? [])
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join(',');
  const cacheKey = `${movieId ?? ''}::${normalizeCanonicalTitle(cleanTitle)}::${yearStr}::${langKey}`;
  const cached = enrichCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const searchQs = new URLSearchParams({
    query: cleanTitle,
    include_adult: 'false',
    language: 'en-US',
    page: '1',
  });
  if (yearStr) searchQs.set('year', yearStr);

  let searchData = await tmdbFetchJson(`/search/movie?${searchQs.toString()}`);
  let results = Array.isArray(searchData?.results)
    ? (searchData.results as Array<Record<string, unknown>>)
    : [];

  if (results.length === 0 && yearStr) {
    searchQs.delete('year');
    searchData = await tmdbFetchJson(`/search/movie?${searchQs.toString()}`);
    results = Array.isArray(searchData?.results)
      ? (searchData.results as Array<Record<string, unknown>>)
      : [];
  }

  // Strict canonical match: rejects substring false positives ("AOT" -> "Our Aotearoa")
  // and wrong-year / wrong-language homonyms ("Ramayana" 2026 -> Russian film).
  const candidate = selectVerifiedTmdbCandidate(results, {
    title: cleanTitle,
    year: yearStr || null,
    languages: params.languages,
  });

  if (!candidate || typeof candidate.id !== 'number') {
    const miss = emptyResult(movieId);
    enrichCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: miss });
    return miss;
  }

  const detail = await tmdbFetchJson(
    `/movie/${candidate.id}?append_to_response=videos,images,credits,keywords,reviews&include_image_language=en,null`,
  );
  if (!detail) {
    const miss = emptyResult(movieId);
    enrichCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: miss });
    return miss;
  }

  const voteAverage =
    typeof detail.vote_average === 'number' && detail.vote_average > 0
      ? Number(detail.vote_average.toFixed(1))
      : null;
  const voteCount =
    typeof detail.vote_count === 'number' && detail.vote_count > 0 ? detail.vote_count : null;
  const runtimeMinutes =
    typeof detail.runtime === 'number' && detail.runtime > 0 ? detail.runtime : null;

  const backdropPath = typeof detail.backdrop_path === 'string' ? detail.backdrop_path : null;
  const posterPath = typeof detail.poster_path === 'string' ? detail.poster_path : null;

  // Categorised official YouTube promotional videos (Trailer, Teaser, Featurette, Behind the Scenes, Clip)
  const videosObj = (detail.videos && typeof detail.videos === 'object'
    ? detail.videos
    : {}) as Record<string, unknown>;
  const videosList = Array.isArray(videosObj.results)
    ? (videosObj.results as Array<Record<string, unknown>>)
    : [];

  const videoPriority = (v: Record<string, unknown>) => {
    const type = String(v.type ?? '').toLowerCase();
    const officialBoost = v.official === true ? 0 : 10;
    if (type === 'trailer') return 0 + officialBoost;
    if (type === 'teaser') return 1 + officialBoost;
    if (type === 'featurette') return 2 + officialBoost;
    if (type === 'behind the scenes') return 3 + officialBoost;
    if (type === 'clip') return 4 + officialBoost;
    return 6 + officialBoost;
  };

  const youtubeRaw = videosList
    .filter(
      (v) =>
        String(v.site ?? '').toLowerCase() === 'youtube' &&
        typeof v.key === 'string' &&
        v.key.trim().length > 0,
    )
    .sort((a, b) => videoPriority(a) - videoPriority(b));

  const seenVideoKeys = new Set<string>();
  const videos: TmdbPromoVideoItem[] = [];
  for (const v of youtubeRaw) {
    const key = String(v.key).trim();
    if (seenVideoKeys.has(key)) continue;
    seenVideoKeys.add(key);
    videos.push({
      key,
      name: String(v.name ?? 'Official Video').trim(),
      type: String(v.type ?? 'Video').trim(),
      official: v.official === true,
      publishedAt: typeof v.published_at === 'string' ? v.published_at : null,
      url: `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`,
      embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(key)}?rel=0`,
      thumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(key)}/hqdefault.jpg`,
    });
    if (videos.length >= 10) break;
  }

  const officialTrailer = videos[0] ?? null;

  // Build verified promotional gallery (stills/backdrops + additional posters)
  const imagesObj = (detail.images && typeof detail.images === 'object'
    ? detail.images
    : {}) as Record<string, unknown>;
  const rawBackdrops = Array.isArray(imagesObj.backdrops)
    ? (imagesObj.backdrops as Array<Record<string, unknown>>)
    : [];
  const rawPosters = Array.isArray(imagesObj.posters)
    ? (imagesObj.posters as Array<Record<string, unknown>>)
    : [];

  const gallery: TmdbPromoMediaItem[] = [];
  const seenUrls = new Set<string>();
  const addGalleryItem = (filePath: unknown, kind: 'backdrop' | 'poster', aspect: number) => {
    if (typeof filePath !== 'string' || !filePath.startsWith('/')) return;
    const size = kind === 'backdrop' ? 'w780' : 'w500';
    const url = `https://image.tmdb.org/t/p/${size}${filePath}`;
    if (seenUrls.has(url)) return;
    seenUrls.add(url);
    gallery.push({ url, kind, aspectRatio: aspect });
  };

  if (backdropPath) addGalleryItem(backdropPath, 'backdrop', 1.78);
  for (const b of rawBackdrops.slice(0, 8)) {
    addGalleryItem(b.file_path, 'backdrop', typeof b.aspect_ratio === 'number' ? b.aspect_ratio : 1.78);
  }
  for (const p of rawPosters.slice(0, 6)) {
    addGalleryItem(p.file_path, 'poster', typeof p.aspect_ratio === 'number' ? p.aspect_ratio : 0.67);
  }

  // Director, Key Crew & Cast (with profile images when present)
  const creditsObj = (detail.credits && typeof detail.credits === 'object'
    ? detail.credits
    : {}) as Record<string, unknown>;
  const crewList = Array.isArray(creditsObj.crew)
    ? (creditsObj.crew as Array<Record<string, unknown>>)
    : [];
  const castList = Array.isArray(creditsObj.cast)
    ? (creditsObj.cast as Array<Record<string, unknown>>)
    : [];
  const directorEntry = crewList.find((c) => String(c.job ?? '').toLowerCase() === 'director');

  const KEY_CREW_JOBS = new Set([
    'director',
    'screenplay',
    'writer',
    'story',
    'producer',
    'original music composer',
    'music',
    'director of photography',
  ]);
  const seenCrew = new Set<string>();
  const crew: TmdbCrewMember[] = [];
  for (const c of crewList) {
    const job = String(c.job ?? '').trim();
    const name = String(c.name ?? '').trim();
    if (!name || !KEY_CREW_JOBS.has(job.toLowerCase())) continue;
    const key = `${name}::${job}`;
    if (seenCrew.has(key)) continue;
    seenCrew.add(key);
    crew.push({
      name,
      job,
      department: String(c.department ?? '').trim(),
    });
    if (crew.length >= 10) break;
  }

  const cast: TmdbCastMember[] = castList
    .slice(0, 14)
    .map((c) => {
      const profilePath = typeof c.profile_path === 'string' && c.profile_path.startsWith('/') ? c.profile_path : null;
      return {
        name: String(c.name ?? '').trim(),
        role: String(c.character ?? '').trim(),
        profileUrl: profilePath ? `https://image.tmdb.org/t/p/w185${profilePath}` : null,
      };
    })
    .filter((c) => c.name.length > 0);

  // Production companies, countries, spoken languages
  const productionCompanies = Array.isArray(detail.production_companies)
    ? (detail.production_companies as Array<Record<string, unknown>>)
        .map((p) => String(p.name ?? '').trim())
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const productionCountries = Array.isArray(detail.production_countries)
    ? (detail.production_countries as Array<Record<string, unknown>>)
        .map((p) => String(p.name ?? '').trim())
        .filter(Boolean)
        .slice(0, 4)
    : [];

  const spokenLanguages = Array.isArray(detail.spoken_languages)
    ? (detail.spoken_languages as Array<Record<string, unknown>>)
        .map((l) => String(l.english_name ?? l.name ?? '').trim())
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const rawOriginalLangCode =
    typeof detail.original_language === 'string' && detail.original_language.trim()
      ? detail.original_language.trim().toLowerCase()
      : null;
  const originalLanguage = normalizeLanguageName(rawOriginalLangCode);

  const budget = typeof detail.budget === 'number' && detail.budget > 0 ? detail.budget : null;
  const revenue = typeof detail.revenue === 'number' && detail.revenue > 0 ? detail.revenue : null;
  const originalTitle =
    typeof detail.original_title === 'string' && detail.original_title.trim()
      ? detail.original_title.trim()
      : null;
  const releaseStatus =
    typeof detail.status === 'string' && detail.status.trim() ? detail.status.trim() : null;

  // Keywords + strict verified IMAX release classification
  const keywordsObj = (detail.keywords && typeof detail.keywords === 'object'
    ? detail.keywords
    : {}) as Record<string, unknown>;
  const rawKeywords = Array.isArray(keywordsObj.keywords)
    ? (keywordsObj.keywords as Array<Record<string, unknown>>)
        .map((k) => String(k.name ?? '').trim())
        .filter(Boolean)
    : [];
  const keywordLower = rawKeywords.map((k) => k.toLowerCase());
  const combinedNotes = `${String(detail.tagline ?? '')} ${String(detail.overview ?? '')}`.toLowerCase();

  let imaxClassification: TmdbEnrichmentResult['imaxClassification'] = null;
  let imaxClassificationReason: string | null = null;
  if (
    keywordLower.some((k) => k === 'imax' || k.includes('filmed for imax') || k.includes('imax 3d')) ||
    /\bfilmed for imax\b|\bshot with imax\b/i.test(combinedNotes)
  ) {
    imaxClassification = 'OFFICIALLY_RELEASED_IN_IMAX';
    imaxClassificationReason = 'Verified IMAX theatrical release metadata';
  } else if (keywordLower.some((k) => k.includes('imax'))) {
    imaxClassification = 'VERIFIED_IMAX_COMPATIBLE';
    imaxClassificationReason = 'Verified IMAX-compatible format metadata';
  }

  // Verified TMDB Audience Reviews (if any exist)
  const reviewsObj = (detail.reviews && typeof detail.reviews === 'object'
    ? detail.reviews
    : {}) as Record<string, unknown>;
  const rawReviews = Array.isArray(reviewsObj.results)
    ? (reviewsObj.results as Array<Record<string, unknown>>)
    : [];
  const reviews: TmdbVerifiedReview[] = rawReviews
    .slice(0, 4)
    .map((r) => {
      const details = (r.author_details && typeof r.author_details === 'object'
        ? r.author_details
        : {}) as Record<string, unknown>;
      const content = String(r.content ?? '').trim();
      return {
        id: String(r.id ?? ''),
        author: String(r.author ?? details.username ?? 'TMDB Reviewer').trim(),
        rating: typeof details.rating === 'number' ? details.rating : null,
        content: content.length > 420 ? `${content.slice(0, 417).trim()}…` : content,
        createdAt: typeof r.created_at === 'string' ? r.created_at : null,
      };
    })
    .filter((r) => r.content.length > 0);

  const result: TmdbEnrichmentResult = {
    matched: true,
    movieId,
    tmdbId: candidate.id,
    rating: voteCount && voteCount >= 5 ? voteAverage : null,
    voteCount: voteCount && voteCount >= 5 ? voteCount : null,
    ratingSource: voteCount && voteCount >= 5 && voteAverage ? 'TMDB' : null,
    tagline: typeof detail.tagline === 'string' && detail.tagline.trim() ? detail.tagline.trim() : null,
    overview: typeof detail.overview === 'string' && detail.overview.trim() ? detail.overview.trim() : null,
    runtimeMinutes,
    backdropUrl: backdropPath ? `https://image.tmdb.org/t/p/w1280${backdropPath}` : null,
    posterUrl: posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : null,
    trailerUrl: officialTrailer ? officialTrailer.url : null,
    trailerName: officialTrailer ? officialTrailer.name : null,
    videos,
    gallery: gallery.slice(0, 14),
    director: directorEntry ? String(directorEntry.name ?? '').trim() || null : null,
    cast,
    crew,
    productionCompanies,
    productionCountries,
    spokenLanguages,
    originalLanguageCode: rawOriginalLangCode,
    originalLanguage,
    budget,
    revenue,
    originalTitle,
    releaseStatus,
    keywords: rawKeywords.slice(0, 10),
    reviews,
    imaxClassification,
    imaxClassificationReason,
    retrievedAt: new Date().toISOString(),
  };

  enrichCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
  return result;
}
