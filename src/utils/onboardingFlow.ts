import type { IconicFilmTile } from '../server/cinemaCollage';

export type AppLaunchFlow =
  | 'splash_to_auth_city'
  | 'splash_to_city'
  | 'returning_splash'
  | 'direct';

/**
 * Dedicated v3 persistence keys isolate explicit completion of the redesigned
 * Splash -> Auth/Guest -> City Selection flow from legacy v2 keys and from the
 * default fallback city ('Chennai') in guest/account state.
 */
export const ENTRY_DISMISSED_STORAGE_KEY = 'cinescope_auth_step_completed_v3';
export const CITY_CHOSEN_STORAGE_KEY = 'cinescope_city_confirmed_v3';

export function hasPersistedAppEntry(): boolean {
  try {
    return localStorage.getItem(ENTRY_DISMISSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function hasPersistedCitySelection(): boolean {
  try {
    return localStorage.getItem(CITY_CHOSEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Records that the user completed or bypassed the Authentication/Guest step,
 * WITHOUT marking City Selection as completed.
 */
export function markAppEntryCompleted(): void {
  try {
    localStorage.setItem(ENTRY_DISMISSED_STORAGE_KEY, 'true');
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Records that the user explicitly selected and confirmed their city.
 */
export function markCitySelectionCompleted(): void {
  try {
    localStorage.setItem(CITY_CHOSEN_STORAGE_KEY, 'true');
    localStorage.setItem(ENTRY_DISMISSED_STORAGE_KEY, 'true');
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Resolves the exact entry path on app launch:
 * - Explicit preview/replay (?signin=1, ?splash=1, ?onboarding=1, ?landing=1) -> 'splash_to_auth_city'
 * - Explicit city replay (?city=1) -> 'splash_to_city'
 * - Deep links (/movie/..., /booking/..., /verify-email, /reset-password, ?squad=, ?autostart=1) -> 'direct'
 * - Returning visitor WITH explicitly confirmed city -> 'returning_splash' (short splash -> existing homepage)
 * - Returning visitor WITHOUT confirmed city -> 'splash_to_city' (short splash -> city selection -> homepage)
 * - Brand-new launch -> 'splash_to_auth_city' (splash -> auth/guest -> city selection -> homepage)
 */
export function resolveAppLaunchFlow(params: {
  pathname: string;
  search: string;
  hasPreviouslyEntered: boolean;
  hasSelectedCity: boolean;
}): AppLaunchFlow {
  const cleanPath = params.pathname.replace(/\/+$/, '') || '/';
  const query = new URLSearchParams(params.search);

  if (
    query.get('signin') === '1' ||
    query.get('splash') === '1' ||
    query.get('onboarding') === '1' ||
    query.get('landing') === '1'
  ) {
    return 'splash_to_auth_city';
  }

  if (query.get('city') === '1') {
    return 'splash_to_city';
  }

  if (query.get('autostart') === '1' || query.get('squad')) {
    return 'direct';
  }

  if (cleanPath !== '/') {
    return 'direct';
  }

  if (params.hasSelectedCity) {
    return 'returning_splash';
  }

  if (params.hasPreviouslyEntered) {
    return 'splash_to_city';
  }

  return 'splash_to_auth_city';
}

export type PostSplashDestination = 'signin' | 'city' | 'enter_app';

export function resolveStartupProgressPercent(authResolved: boolean, collageLoaded: boolean): number {
  return Math.round(((Number(authResolved) + Number(collageLoaded)) / 2) * 100);
}

/**
 * Deterministic transition after the Cinematic Splash screen finishes:
 * - Returning user with confirmed city ('returning_splash' && hasSelectedCity) -> 'enter_app'
 * - Authenticated user without a confirmed city OR 'splash_to_city' -> 'city'
 * - First-time unauthenticated user -> 'signin' (which always advances to 'city')
 */
export function resolvePostSplashPhase(params: {
  mode: Exclude<AppLaunchFlow, 'direct'>;
  isAuthenticated: boolean;
  hasSelectedCity: boolean;
}): PostSplashDestination {
  if (params.mode === 'returning_splash') {
    return params.hasSelectedCity ? 'enter_app' : 'city';
  }
  if (params.mode === 'splash_to_city' || params.isAuthenticated) {
    return 'city';
  }
  return 'signin';
}

/**
 * Verifies that the Splash collage and Sign-In collage use completely distinct films
 * and represent Hollywood, Bollywood, and Kollywood.
 */
export function validateDistinctCollageSets(
  splash: readonly IconicFilmTile[],
  signin: readonly IconicFilmTile[],
): {
  distinct: boolean;
  overlappingIds: number[];
  splashIndustries: string[];
  signinIndustries: string[];
} {
  const splashIds = new Set(splash.map((t) => t.tmdbId));
  const overlappingIds = signin
    .filter((t) => splashIds.has(t.tmdbId))
    .map((t) => t.tmdbId);

  const splashIndustries = Array.from(new Set(splash.map((t) => t.industry))).sort();
  const signinIndustries = Array.from(new Set(signin.map((t) => t.industry))).sort();

  return {
    distinct: overlappingIds.length === 0,
    overlappingIds,
    splashIndustries,
    signinIndustries,
  };
}
