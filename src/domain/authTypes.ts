import type { CityName } from './types';
import type { DistrictMovie } from '../server/districtMcp/types';

export type AuthStatus = 'loading' | 'guest' | 'authenticated' | 'session_expired';

export type ProfileVisibility = 'public' | 'private';

export interface NotificationPreferences {
  bookingUpdates: boolean;
  movieReleases: boolean;
  favouriteMovieUpdates: boolean;
  watchlistAlerts: boolean;
  cinemaUpdates: boolean;
  recommendations: boolean;
  communityActivity: boolean;
  emailNotifications: boolean;
}

export interface PrivacySettings {
  profileVisibility: ProfileVisibility;
  watchlistVisibility: ProfileVisibility;
  reviewsVisibility: ProfileVisibility;
  diaryVisibility: ProfileVisibility;
}

export interface CuratedAvatarPreset {
  id: string;
  label: string;
  initials: string;
  accent: string;
  bgFrom: string;
  bgTo: string;
}

export const CURATED_AVATAR_PRESETS: CuratedAvatarPreset[] = [
  {
    id: 'cinema_coral',
    label: 'Premiere Coral',
    initials: 'PC',
    accent: '#FF6B61',
    bgFrom: '#FF6B61',
    bgTo: '#C9382F',
  },
  {
    id: 'projector_gold',
    label: 'Projector Gold',
    initials: 'PG',
    accent: '#D9B779',
    bgFrom: '#D9B779',
    bgTo: '#9E7B3B',
  },
  {
    id: 'midnight_teal',
    label: 'Dolby Teal',
    initials: 'DT',
    accent: '#71B8A4',
    bgFrom: '#71B8A4',
    bgTo: '#3D7E6D',
  },
  {
    id: 'cobalt_imax',
    label: 'IMAX Cobalt',
    initials: 'IC',
    accent: '#8295D8',
    bgFrom: '#8295D8',
    bgTo: '#4B5FA8',
  },
  {
    id: 'velvet_plum',
    label: 'Velvet Noir',
    initials: 'VN',
    accent: '#D287B5',
    bgFrom: '#B36295',
    bgTo: '#6E335B',
  },
  {
    id: 'amber_reel',
    label: '35mm Amber',
    initials: '35',
    accent: '#E59D5C',
    bgFrom: '#E59D5C',
    bgTo: '#A65D23',
  },
];

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  bookingUpdates: true,
  movieReleases: false,
  favouriteMovieUpdates: false,
  watchlistAlerts: false,
  cinemaUpdates: false,
  recommendations: false,
  communityActivity: false,
  emailNotifications: false,
};

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  profileVisibility: 'public',
  watchlistVisibility: 'public',
  reviewsVisibility: 'public',
  diaryVisibility: 'private',
};

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  pendingEmail: string | null;
  displayName: string;
  username: string;
  avatarPreset: string;
  avatarDataUrl: string | null;
  bio: string;
  favouriteMovie: string;
  favouriteGenres: string[];
  favouriteArtists: string[];
  favouriteCinemaChains: string[];
  favouriteFormats: string[];
  preferredCity: CityName;
  preferredLanguages: string[];
  theme: 'dark' | 'light';
  profileAccent: string;
  notifications: NotificationPreferences;
  privacy: PrivacySettings;
  watchlist: DistrictMovie[];
  recentlyViewed: DistrictMovie[];
  moodHistory: string[];
  profileCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserSessionInfo {
  id: string;
  deviceLabel: string;
  userAgentSummary: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  rememberMe: boolean;
  isCurrent: boolean;
}

export interface EmailDeliveryInfo {
  deliveredVia: 'smtp' | 'local_preview';
  targetEmail: string;
  actionUrl?: string;
  expiresAt: string;
  notice: string;
}

export interface GuestStatePayload {
  preferredCity: CityName;
  theme: 'dark' | 'light';
  watchlist: DistrictMovie[];
  recentlyViewed: DistrictMovie[];
  moodHistory: string[];
}

export interface GuestConflictSummary {
  hasConflicts: boolean;
  hasGuestDataToMerge: boolean;
  cityConflict: { guestCity: CityName; accountCity: CityName } | null;
  themeConflict: { guestTheme: 'dark' | 'light'; accountTheme: 'dark' | 'light' } | null;
  newWatchlistCount: number;
  newRecentlyViewedCount: number;
  newMoodCount: number;
}

export type GuestMergeStrategy = 'merge' | 'keep_account' | 'prefer_guest';

export type PasswordStrengthTier = 'very_weak' | 'weak' | 'fair' | 'strong' | 'very_strong';

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  tier: PasswordStrengthTier;
  label: string;
  color: string;
  isAcceptable: boolean;
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
    notCommon: boolean;
    notContainingIdentity: boolean;
  };
  guidance: string[];
}
