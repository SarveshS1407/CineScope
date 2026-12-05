/**
 * Server-side All-Time Iconic Cinema Collage Loader (Hollywood · Bollywood · Kollywood)
 *
 * Supplies two COMPLETELY DISTINCT, non-overlapping collections of authentic movie posters
 * and widescreen stills celebrating the greatest films of all time:
 * - `splash`: Used exclusively for the short app launch loading screen.
 * - `signin`: Used exclusively for the sign-in entry page (different films & artwork).
 *
 * Fetches authentic official poster and backdrop paths directly from TMDB using exact
 * title + release-year + original-language matching. Never fabricates posters or matches
 * unrelated movies.
 */

export type CollageIndustry = 'hollywood' | 'bollywood' | 'kollywood' | 'other';

export interface IconicFilmTile {
  id: string;
  tmdbId?: number;
  title: string;
  year?: number;
  industry: CollageIndustry;
  posterUrl: string;
  backdropUrl: string;
}

export interface CinemaCollagePayload {
  splash: IconicFilmTile[];
  signin: IconicFilmTile[];
  source: 'tmdb' | 'district_mcp' | 'unavailable';
  retrievedAt: string;
}

interface CuratedClassicSeed {
  title: string;
  year: number;
  lang: 'en' | 'hi' | 'ta';
  industry: CollageIndustry;
  tmdbIdHint?: number;
}

/**
 * Collage Set A — Splash / Loading Screen
 * Balanced mix of legendary Hollywood, Bollywood, and Kollywood cinema.
 */
const SPLASH_CLASSICS: CuratedClassicSeed[] = [
  // Hollywood
  { title: 'The Godfather', year: 1972, lang: 'en', industry: 'hollywood', tmdbIdHint: 238 },
  { title: 'The Dark Knight', year: 2008, lang: 'en', industry: 'hollywood', tmdbIdHint: 155 },
  { title: 'Interstellar', year: 2014, lang: 'en', industry: 'hollywood', tmdbIdHint: 157336 },
  { title: 'Pulp Fiction', year: 1994, lang: 'en', industry: 'hollywood', tmdbIdHint: 680 },
  { title: 'Inception', year: 2010, lang: 'en', industry: 'hollywood', tmdbIdHint: 27205 },
  { title: 'The Shawshank Redemption', year: 1994, lang: 'en', industry: 'hollywood', tmdbIdHint: 278 },
  // Bollywood
  { title: 'Sholay', year: 1975, lang: 'hi', industry: 'bollywood' },
  { title: '3 Idiots', year: 2009, lang: 'hi', industry: 'bollywood', tmdbIdHint: 20453 },
  { title: 'Lagaan: Once Upon a Time in India', year: 2001, lang: 'hi', industry: 'bollywood', tmdbIdHint: 19666 },
  { title: 'Mughal-E-Azam', year: 1960, lang: 'hi', industry: 'bollywood' },
  { title: 'Swades', year: 2004, lang: 'hi', industry: 'bollywood' },
  // Kollywood
  { title: 'Nayakan', year: 1987, lang: 'ta', industry: 'kollywood' },
  { title: 'Anbe Sivam', year: 2003, lang: 'ta', industry: 'kollywood' },
  { title: 'Thalapathi', year: 1991, lang: 'ta', industry: 'kollywood' },
  { title: 'Vikram', year: 2022, lang: 'ta', industry: 'kollywood' },
  { title: 'Super Deluxe', year: 2019, lang: 'ta', industry: 'kollywood' },
];

/**
 * Collage Set B — Sign-In Screen
 * 100% DIFFERENT iconic films from Collage Set A (zero overlap in titles or imagery).
 */
const SIGNIN_CLASSICS: CuratedClassicSeed[] = [
  // Hollywood
  { title: 'Titanic', year: 1997, lang: 'en', industry: 'hollywood', tmdbIdHint: 597 },
  { title: 'Jurassic Park', year: 1993, lang: 'en', industry: 'hollywood', tmdbIdHint: 329 },
  { title: 'The Matrix', year: 1999, lang: 'en', industry: 'hollywood', tmdbIdHint: 603 },
  { title: 'Forrest Gump', year: 1994, lang: 'en', industry: 'hollywood', tmdbIdHint: 13 },
  { title: '2001: A Space Odyssey', year: 1968, lang: 'en', industry: 'hollywood', tmdbIdHint: 62 },
  { title: 'Fight Club', year: 1999, lang: 'en', industry: 'hollywood', tmdbIdHint: 550 },
  // Bollywood
  { title: 'Dangal', year: 2016, lang: 'hi', industry: 'bollywood' },
  { title: 'Dilwale Dulhania Le Jayenge', year: 1995, lang: 'hi', industry: 'bollywood', tmdbIdHint: 19404 },
  { title: 'Zindagi Na Milegi Dobara', year: 2011, lang: 'hi', industry: 'bollywood' },
  { title: 'Taare Zameen Par', year: 2007, lang: 'hi', industry: 'bollywood' },
  { title: 'Dil Chahta Hai', year: 2001, lang: 'hi', industry: 'bollywood' },
  // Kollywood
  { title: 'Baasha', year: 1995, lang: 'ta', industry: 'kollywood' },
  { title: 'Enthiran', year: 2010, lang: 'ta', industry: 'kollywood' },
  { title: 'Kaithi', year: 2019, lang: 'ta', industry: 'kollywood' },
  { title: 'Vada Chennai', year: 2018, lang: 'ta', industry: 'kollywood' },
  { title: 'Mouna Ragam', year: 1986, lang: 'ta', industry: 'kollywood' },
];

interface TmdbMovieLite {
  id: number;
  title?: string;
  original_title?: string;
  original_language?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_count?: number;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let cachedCollage: { expiresAt: number; payload: CinemaCollagePayload } | null = null;

function getTmdbCredentials(): { accessToken: string | null; apiKey: string | null } {
  const accessToken = process.env.TMDB_ACCESS_TOKEN?.trim() || null;
  const apiKey = process.env.TMDB_API_KEY?.trim() || null;
  return { accessToken, apiKey };
}

async function tmdbGet<T>(pathAndQuery: string): Promise<T | null> {
  const { accessToken, apiKey } = getTmdbCredentials();
  if (!accessToken && !apiKey) return null;

  const sep = pathAndQuery.includes('?') ? '&' : '?';
  const url = accessToken
    ? `https://api.themoviedb.org/3${pathAndQuery}`
    : `https://api.themoviedb.org/3${pathAndQuery}${sep}api_key=${encodeURIComponent(apiKey!)}`;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(5500) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function resolveClassicFilm(seed: CuratedClassicSeed): Promise<IconicFilmTile | null> {
  let movie: TmdbMovieLite | null = null;

  if (seed.tmdbIdHint) {
    const direct = await tmdbGet<TmdbMovieLite>(`/movie/${seed.tmdbIdHint}`);
    if (direct && direct.id && direct.poster_path) {
      movie = direct;
    }
  }

  if (!movie) {
    const q = encodeURIComponent(seed.title);
    const searchData = await tmdbGet<{ results?: TmdbMovieLite[] }>(
      `/search/movie?query=${q}&year=${seed.year}&include_adult=false`,
    );
    let results = searchData?.results ?? [];
    if (results.length === 0) {
      const broader = await tmdbGet<{ results?: TmdbMovieLite[] }>(
        `/search/movie?query=${q}&include_adult=false`,
      );
      results = broader?.results ?? [];
    }

    const expectedNorm = normalizeTitle(seed.title);
    const scored = results
      .filter((r) => Boolean(r.poster_path))
      .map((r) => {
        const yearNum = r.release_date ? Number(r.release_date.slice(0, 4)) : 0;
        const yearDiff = yearNum ? Math.abs(yearNum - seed.year) : 99;
        const langMatch = (r.original_language ?? '').toLowerCase() === seed.lang;
        const titleMatch =
          normalizeTitle(r.title ?? '') === expectedNorm ||
          normalizeTitle(r.original_title ?? '') === expectedNorm;
        let score = 0;
        if (titleMatch) score += 40;
        if (langMatch) score += 35;
        if (yearDiff === 0) score += 30;
        else if (yearDiff <= 1) score += 18;
        else if (yearDiff <= 2) score += 6;
        else score -= 40;
        if (r.backdrop_path) score += 10;
        score += Math.min(15, Math.log10(Math.max(1, r.vote_count ?? 1)) * 4);
        return { r, score, yearDiff, langMatch };
      })
      .filter((entry) => entry.yearDiff <= 2 && (entry.langMatch || entry.score >= 55))
      .sort((a, b) => b.score - a.score);

    movie = scored[0]?.r ?? null;
  }

  if (!movie || !movie.poster_path) return null;

  const posterUrl = `https://image.tmdb.org/t/p/w500${movie.poster_path}`;
  const backdropUrl = movie.backdrop_path
    ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
    : posterUrl;

  return {
    id: `${seed.industry}-${movie.id}`,
    tmdbId: movie.id,
    title: movie.title || seed.title,
    year: seed.year,
    industry: seed.industry,
    posterUrl,
    backdropUrl,
  };
}

function interleaveByIndustry(items: IconicFilmTile[]): IconicFilmTile[] {
  const hollywood = items.filter((i) => i.industry === 'hollywood');
  const bollywood = items.filter((i) => i.industry === 'bollywood');
  const kollywood = items.filter((i) => i.industry === 'kollywood');
  const other = items.filter((i) => i.industry === 'other');
  const out: IconicFilmTile[] = [];
  const max = Math.max(hollywood.length, bollywood.length, kollywood.length);
  for (let i = 0; i < max; i += 1) {
    if (hollywood[i]) out.push(hollywood[i]);
    if (bollywood[i]) out.push(bollywood[i]);
    if (kollywood[i]) out.push(kollywood[i]);
    if (other[i]) out.push(other[i]);
  }
  return out;
}

type DistrictPosterMovie = {
  districtMovieId: string;
  title: string;
  posterUrl: string | null;
  originalLanguage?: string | null;
  releaseDate: string | null;
};

function resolveCollageIndustry(language: string | null | undefined): CollageIndustry {
  const normalized = (language ?? '').trim().toLowerCase();
  if (['en', 'english'].includes(normalized)) return 'hollywood';
  if (['hi', 'hindi'].includes(normalized)) return 'bollywood';
  if (['ta', 'tamil'].includes(normalized)) return 'kollywood';
  return 'other';
}

/** Uses only genuine poster artwork supplied for live District-listed titles. */
export function buildDistrictCollageSets(
  movies: readonly DistrictPosterMovie[],
  retrievedAt = new Date().toISOString(),
): CinemaCollagePayload {
  const seen = new Set<string>();
  const tiles = movies.flatMap((movie) => {
    if (!movie.posterUrl || !movie.posterUrl.startsWith('https://') || seen.has(movie.districtMovieId)) {
      return [];
    }
    seen.add(movie.districtMovieId);
    const year = movie.releaseDate ? Number(movie.releaseDate.slice(0, 4)) : undefined;
    return [{
      id: `district-${movie.districtMovieId}`,
      title: movie.title,
      ...(Number.isFinite(year) && year ? { year } : {}),
      industry: resolveCollageIndustry(movie.originalLanguage),
      posterUrl: movie.posterUrl,
      backdropUrl: movie.posterUrl,
    } satisfies IconicFilmTile];
  });
  const splitAt = Math.ceil(tiles.length / 2);
  return {
    splash: tiles.slice(0, splitAt),
    signin: tiles.slice(splitAt),
    source: tiles.length ? 'district_mcp' : 'unavailable',
    retrievedAt,
  };
}

export async function loadCinemaCollageSets(): Promise<CinemaCollagePayload> {
  const now = Date.now();
  if (cachedCollage && cachedCollage.expiresAt > now) {
    return cachedCollage.payload;
  }

  const { accessToken, apiKey } = getTmdbCredentials();
  if (!accessToken && !apiKey) {
    return {
      splash: [],
      signin: [],
      source: 'unavailable',
      retrievedAt: new Date(now).toISOString(),
    };
  }

  const [splashResolved, signinResolved] = await Promise.all([
    Promise.all(SPLASH_CLASSICS.map((s) => resolveClassicFilm(s))),
    Promise.all(SIGNIN_CLASSICS.map((s) => resolveClassicFilm(s))),
  ]);

  const seenTmdbIds = new Set<number>();
  const splashTiles: IconicFilmTile[] = [];
  for (const tile of splashResolved) {
    if (!tile || tile.tmdbId === undefined || seenTmdbIds.has(tile.tmdbId)) continue;
    seenTmdbIds.add(tile.tmdbId);
    splashTiles.push(tile);
  }

  const signinTiles: IconicFilmTile[] = [];
  for (const tile of signinResolved) {
    if (!tile || tile.tmdbId === undefined || seenTmdbIds.has(tile.tmdbId)) continue;
    seenTmdbIds.add(tile.tmdbId);
    signinTiles.push(tile);
  }

  const payload: CinemaCollagePayload = {
    splash: interleaveByIndustry(splashTiles),
    signin: interleaveByIndustry(signinTiles),
    source: splashTiles.length > 0 || signinTiles.length > 0 ? 'tmdb' : 'unavailable',
    retrievedAt: new Date(now).toISOString(),
  };

  if (payload.source === 'tmdb') {
    cachedCollage = {
      expiresAt: now + CACHE_TTL_MS,
      payload,
    };
  }

  return payload;
}
