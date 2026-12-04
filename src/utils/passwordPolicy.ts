import type {
  AuthUser,
  GuestConflictSummary,
  GuestMergeStrategy,
  GuestStatePayload,
  PasswordStrengthResult,
} from '../domain/authTypes';
import type { DistrictMovie } from '../server/districtMcp/types';

const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'letmein123',
  'welcome123',
  'admin123',
  'iloveyou',
  'cinescope',
  'cinescope123',
  'cinema123',
  'movie123',
  'abc12345',
  'passw0rd',
  '00000000',
  '11111111',
]);

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'root',
  'support',
  'help',
  'cinescope',
  'system',
  'api',
  'auth',
  'login',
  'signup',
  'register',
  'profile',
  'settings',
  'guest',
  'moderator',
]);

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  if (email.length < 5 || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function validateUsername(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim().toLowerCase().replace(/^@+/, '');
  if (normalized.length < 3 || normalized.length > 24) {
    return {
      valid: false,
      normalized,
      error: 'Username must be between 3 and 24 characters.',
    };
  }
  if (!/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use letters, numbers, underscores, or hyphens (start and end with a letter or number).',
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'That username is reserved. Please choose another.',
    };
  }
  return { valid: true, normalized };
}

export function deriveDefaultUsername(displayName: string, email: string): string {
  const baseSource = displayName.trim() || email.split('@')[0] || 'moviegoer';
  const cleaned = baseSource
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 16);
  const safeBase = cleaned.length >= 3 && !RESERVED_USERNAMES.has(cleaned) ? cleaned : 'cinephile';
  return safeBase;
}

export function evaluatePasswordStrength(
  password: string,
  context?: { email?: string; displayName?: string },
): PasswordStrengthResult {
  const value = password ?? '';
  const lower = value.toLowerCase();
  const minLength = value.length >= 8;
  const hasUppercase = /[A-Z]/.test(value);
  const hasLowercase = /[a-z]/.test(value);
  const hasNumber = /\d/.test(value);
  const hasSymbol = /[^A-Za-z0-9]/.test(value);
  const notCommon = value.length > 0 && !COMMON_PASSWORDS.has(lower);

  const emailLocal = context?.email ? normalizeEmail(context.email).split('@')[0] : '';
  const nameTokens = (context?.displayName ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const containsEmail = emailLocal.length >= 3 && lower.includes(emailLocal);
  const containsName = nameTokens.some((token) => lower.includes(token));
  const notContainingIdentity = !containsEmail && !containsName;

  const varietyCount = [hasUppercase, hasLowercase, hasNumber, hasSymbol].filter(Boolean).length;

  let points = 0;
  if (minLength) points += 2;
  if (value.length >= 12) points += 1;
  if (value.length >= 16) points += 1;
  if (varietyCount >= 2) points += 1;
  if (varietyCount >= 3) points += 1;
  if (varietyCount === 4) points += 1;
  if (!notCommon) points = Math.min(points, 1);
  if (!notContainingIdentity) points = Math.max(0, points - 2);
  if (value.length < 8) points = Math.min(points, 1);

  let score: 0 | 1 | 2 | 3 | 4;
  if (value.length === 0 || points <= 1) {
    score = 0;
  } else if (points === 2) {
    score = 1;
  } else if (points <= 4) {
    score = 2;
  } else if (points <= 6) {
    score = 3;
  } else {
    score = 4;
  }

  const tierMap: Record<
    0 | 1 | 2 | 3 | 4,
    { tier: PasswordStrengthResult['tier']; label: string; color: string }
  > = {
    0: { tier: 'very_weak', label: 'Very weak', color: '#E86A6A' },
    1: { tier: 'weak', label: 'Weak', color: '#E59D5C' },
    2: { tier: 'fair', label: 'Fair', color: '#D9B779' },
    3: { tier: 'strong', label: 'Strong', color: '#71B8A4' },
    4: { tier: 'very_strong', label: 'Very strong', color: '#58C4A0' },
  };

  const guidance: string[] = [];
  if (!minLength) guidance.push('At least 8 characters');
  if (!hasUppercase || !hasLowercase) guidance.push('Mix uppercase & lowercase letters');
  if (!hasNumber) guidance.push('Include at least one number');
  if (!hasSymbol) guidance.push('Add a symbol (e.g. !@#$) for extra strength');
  if (!notCommon) guidance.push('Avoid common passwords');
  if (!notContainingIdentity) guidance.push('Avoid using your name or email');

  const isAcceptable = minLength && notCommon && varietyCount >= 2 && score >= 2;

  return {
    score,
    tier: tierMap[score].tier,
    label: tierMap[score].label,
    color: tierMap[score].color,
    isAcceptable,
    checks: {
      minLength,
      hasUppercase,
      hasLowercase,
      hasNumber,
      hasSymbol,
      notCommon,
      notContainingIdentity,
    },
    guidance,
  };
}

export function validateSafeRedirectPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return '/';
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\')) return '/';
  if (/^\/[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return '/';
  return trimmed;
}

const MAX_AVATAR_BYTES = 350 * 1024; // 350 KB decoded limit

export function validateAvatarDataUrl(
  raw: string | null | undefined,
): { valid: boolean; value: string | null; error?: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { valid: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: null, error: 'Invalid avatar format.' };
  }
  const match = raw.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return {
      valid: false,
      value: null,
      error: 'Only PNG, JPEG, or WebP profile images are supported.',
    };
  }
  const base64Body = match[2];
  const estimatedBytes = Math.floor((base64Body.length * 3) / 4);
  if (estimatedBytes <= 0 || estimatedBytes > MAX_AVATAR_BYTES) {
    return {
      valid: false,
      value: null,
      error: 'Profile image must be under 350 KB.',
    };
  }
  return { valid: true, value: raw };
}

export function deduplicateMovies(primary: DistrictMovie[], secondary: DistrictMovie[]): DistrictMovie[] {
  const seen = new Set<string>();
  const out: DistrictMovie[] = [];
  for (const movie of [...primary, ...secondary]) {
    if (!movie || typeof movie.districtMovieId !== 'string' || !movie.districtMovieId) continue;
    if (seen.has(movie.districtMovieId)) continue;
    seen.add(movie.districtMovieId);
    out.push(movie);
  }
  return out;
}

export function detectGuestMigrationConflicts(
  guest: GuestStatePayload,
  user: Pick<AuthUser, 'preferredCity' | 'theme' | 'watchlist' | 'recentlyViewed' | 'moodHistory'>,
): GuestConflictSummary {
  const existingWatchlistIds = new Set(user.watchlist.map((m) => m.districtMovieId));
  const existingRecentIds = new Set(user.recentlyViewed.map((m) => m.districtMovieId));
  const existingMoods = new Set(user.moodHistory);

  const newWatchlistCount = guest.watchlist.filter(
    (m) => m.districtMovieId && !existingWatchlistIds.has(m.districtMovieId),
  ).length;
  const newRecentlyViewedCount = guest.recentlyViewed.filter(
    (m) => m.districtMovieId && !existingRecentIds.has(m.districtMovieId),
  ).length;
  const newMoodCount = guest.moodHistory.filter((m) => m && !existingMoods.has(m)).length;

  const cityConflict =
    guest.preferredCity && guest.preferredCity !== user.preferredCity
      ? { guestCity: guest.preferredCity, accountCity: user.preferredCity }
      : null;

  const themeConflict =
    guest.theme && guest.theme !== user.theme
      ? { guestTheme: guest.theme, accountTheme: user.theme }
      : null;

  const hasGuestDataToMerge =
    newWatchlistCount > 0 || newRecentlyViewedCount > 0 || newMoodCount > 0;
  const hasConflicts = Boolean(cityConflict || themeConflict);

  return {
    hasConflicts,
    hasGuestDataToMerge,
    cityConflict,
    themeConflict,
    newWatchlistCount,
    newRecentlyViewedCount,
    newMoodCount,
  };
}

export function mergeGuestDataIntoUser(
  guest: GuestStatePayload,
  user: Pick<AuthUser, 'preferredCity' | 'theme' | 'watchlist' | 'recentlyViewed' | 'moodHistory'>,
  strategy: GuestMergeStrategy,
): Pick<AuthUser, 'preferredCity' | 'theme' | 'watchlist' | 'recentlyViewed' | 'moodHistory'> {
  if (strategy === 'keep_account') {
    return {
      preferredCity: user.preferredCity,
      theme: user.theme,
      watchlist: deduplicateMovies(user.watchlist, []),
      recentlyViewed: deduplicateMovies(user.recentlyViewed, []).slice(0, 24),
      moodHistory: Array.from(new Set(user.moodHistory)).slice(0, 20),
    };
  }

  if (strategy === 'prefer_guest') {
    return {
      preferredCity: guest.preferredCity || user.preferredCity,
      theme: guest.theme || user.theme,
      watchlist: deduplicateMovies(guest.watchlist, user.watchlist).slice(0, 100),
      recentlyViewed: deduplicateMovies(guest.recentlyViewed, user.recentlyViewed).slice(0, 24),
      moodHistory: Array.from(new Set([...guest.moodHistory, ...user.moodHistory])).slice(0, 20),
    };
  }

  // 'merge': keep account's city/theme while combining unique guest watchlist, recently viewed, and moods
  return {
    preferredCity: user.preferredCity,
    theme: user.theme,
    watchlist: deduplicateMovies(user.watchlist, guest.watchlist).slice(0, 100),
    recentlyViewed: deduplicateMovies(user.recentlyViewed, guest.recentlyViewed).slice(0, 24),
    moodHistory: Array.from(new Set([...user.moodHistory, ...guest.moodHistory])).slice(0, 20),
  };
}
