import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { CityName } from '../domain/types';
import { resolveCity } from '../domain/city';
import type {
  AuthStatus,
  AuthUser,
  EmailDeliveryInfo,
  GuestConflictSummary,
  GuestMergeStrategy,
  GuestStatePayload,
} from '../domain/authTypes';
import type { DistrictMovie } from '../server/districtMcp/types';
import {
  deleteAccountPermanently,
  fetchCurrentSession,
  loginAccount,
  logoutAccount,
  logoutAllSessions,
  patchUserProfile,
  resendVerificationEmail,
  resolveGuestMigration,
  signupAccount,
  updateUnverifiedSignupEmail,
} from '../services/authApi';
import { validateSafeRedirectPath } from '../utils/passwordPolicy';

const GUEST_STORAGE_KEY = 'cinescope_guest_state_v2';
const LEGACY_FAVOURITES_KEY = 'cinescope_favourites_v2';
const LEGACY_PROFILE_KEY = 'cinescope_profile_v4';

export type AuthModalMode = 'signin' | 'signup' | 'forgot' | 'verify_pending';

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  isAuthenticated: boolean;
  googleOAuthConfigured: boolean;
  guestState: GuestStatePayload;
  updateGuestState: (updater: (prev: GuestStatePayload) => GuestStatePayload) => void;
  recordRecentlyViewed: (movie: DistrictMovie) => void;
  recordMoodVisit: (moodId: string) => void;

  // Auth modal & redirect flow
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  authModalContextMessage: string | null;
  pendingRedirectPath: string | null;
  lastVerificationDelivery: EmailDeliveryInfo | null;
  openAuthModal: (options?: {
    mode?: AuthModalMode;
    redirectPath?: string;
    contextMessage?: string;
  }) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;

  // Progressive profile completion & guest conflict prompts
  profileCompletionOpen: boolean;
  setProfileCompletionOpen: (open: boolean) => void;
  pendingGuestConflict: GuestConflictSummary | null;
  resolvePendingGuestConflict: (strategy: GuestMergeStrategy) => Promise<void>;
  dismissGuestConflict: () => void;

  // Auth mutations
  refreshSession: () => Promise<void>;
  signUp: (input: {
    displayName: string;
    email: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<{ user: AuthUser; verificationDelivery: EmailDeliveryInfo }>;
  signIn: (input: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<{ user: AuthUser; hasConflict: boolean }>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  updateAccountProfile: (updates: Partial<AuthUser>) => Promise<AuthUser>;
  resendVerification: () => Promise<EmailDeliveryInfo>;
  changeUnverifiedEmail: (newEmail: string) => Promise<EmailDeliveryInfo>;
  deleteAccount: (currentPassword: string, confirmPhrase: string) => Promise<string>;
  applyVerifiedUser: (verifiedUser: AuthUser) => void;
  consumePendingRedirect: () => string | null;
}

const DEFAULT_GUEST_STATE: GuestStatePayload = {
  preferredCity: 'Chennai',
  theme: 'dark',
  watchlist: [],
  recentlyViewed: [],
  moodHistory: [],
};

function loadInitialGuestState(): GuestStatePayload {
  if (typeof window === 'undefined') return DEFAULT_GUEST_STATE;
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestStatePayload>;
      return {
        preferredCity: resolveCity(parsed.preferredCity),
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
        recentlyViewed: Array.isArray(parsed.recentlyViewed) ? parsed.recentlyViewed : [],
        moodHistory: Array.isArray(parsed.moodHistory) ? parsed.moodHistory : [],
      };
    }

    // One-time migration from legacy local-only profile/favourites storage
    const legacyFavsRaw = localStorage.getItem(LEGACY_FAVOURITES_KEY);
    const legacyProfRaw = localStorage.getItem(LEGACY_PROFILE_KEY);
    const watchlist: DistrictMovie[] = legacyFavsRaw
      ? (JSON.parse(legacyFavsRaw) as DistrictMovie[]).filter(
          (m) => m && typeof m.districtMovieId === 'string',
        )
      : [];
    const legacyProf = legacyProfRaw ? (JSON.parse(legacyProfRaw) as { preferredCity?: CityName; theme?: 'dark' | 'light' }) : null;
    return {
      preferredCity: resolveCity(legacyProf?.preferredCity),
      theme: legacyProf?.theme === 'light' ? 'light' : 'dark',
      watchlist,
      recentlyViewed: [],
      moodHistory: [],
    };
  } catch {
    return DEFAULT_GUEST_STATE;
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(false);
  const [guestState, setGuestState] = useState<GuestStatePayload>(loadInitialGuestState);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');
  const [authModalContextMessage, setAuthModalContextMessage] = useState<string | null>(null);
  const [pendingRedirectPath, setPendingRedirectPath] = useState<string | null>(null);
  const [lastVerificationDelivery, setLastVerificationDelivery] =
    useState<EmailDeliveryInfo | null>(null);

  const [profileCompletionOpen, setProfileCompletionOpen] = useState(false);
  const [pendingGuestConflict, setPendingGuestConflict] = useState<GuestConflictSummary | null>(
    null,
  );
  const guestSnapshotRef = useRef<GuestStatePayload>(guestState);
  guestSnapshotRef.current = guestState;

  // Persist guest non-sensitive preferences cleanly in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guestState));
    } catch {
      // ignore storage quota errors
    }
  }, [guestState]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetchCurrentSession();
      setGoogleOAuthConfigured(Boolean(res.googleOAuthConfigured));
      if (res.authenticated && res.user) {
        setUser(res.user);
        setStatus('authenticated');
      } else {
        setUser(null);
        setStatus(res.sessionExpired ? 'session_expired' : 'guest');
      }
    } catch {
      setUser(null);
      setStatus('guest');
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const updateGuestState = useCallback(
    (updater: (prev: GuestStatePayload) => GuestStatePayload) => {
      setGuestState((prev) => updater(prev));
    },
    [],
  );

  const openAuthModal = useCallback(
    (options?: { mode?: AuthModalMode; redirectPath?: string; contextMessage?: string }) => {
      setAuthModalMode(options?.mode ?? 'signin');
      setAuthModalContextMessage(options?.contextMessage ?? null);
      if (options?.redirectPath) {
        setPendingRedirectPath(validateSafeRedirectPath(options.redirectPath));
      } else if (typeof window !== 'undefined') {
        const current = `${window.location.pathname}${window.location.search}`;
        if (!current.startsWith('/verify-email') && !current.startsWith('/reset-password')) {
          setPendingRedirectPath(validateSafeRedirectPath(current));
        }
      }
      setAuthModalOpen(true);
    },
    [],
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalContextMessage(null);
  }, []);

  const consumePendingRedirect = useCallback(() => {
    const target = pendingRedirectPath;
    setPendingRedirectPath(null);
    return target;
  }, [pendingRedirectPath]);

  const clearGuestWatchlistAfterMigration = useCallback(() => {
    setGuestState((prev) => ({
      ...prev,
      watchlist: [],
      recentlyViewed: [],
      moodHistory: [],
    }));
  }, []);

  const signUp = useCallback(
    async (input: {
      displayName: string;
      email: string;
      password: string;
      rememberMe: boolean;
    }) => {
      const guest = guestSnapshotRef.current;
      const res = await signupAccount({
        displayName: input.displayName,
        email: input.email,
        password: input.password,
        rememberMe: input.rememberMe,
        preferredCity: guest.preferredCity,
        theme: guest.theme,
        guestData: guest,
      });
      setUser(res.user);
      setStatus('authenticated');
      setLastVerificationDelivery(res.verificationDelivery);
      clearGuestWatchlistAfterMigration();
      setAuthModalMode('verify_pending');
      return { user: res.user, verificationDelivery: res.verificationDelivery };
    },
    [clearGuestWatchlistAfterMigration],
  );

  const signIn = useCallback(
    async (input: { email: string; password: string; rememberMe: boolean }) => {
      const guest = guestSnapshotRef.current;
      const hasGuestActivity =
        guest.watchlist.length > 0 ||
        guest.recentlyViewed.length > 0 ||
        guest.moodHistory.length > 0 ||
        guest.preferredCity !== 'Chennai' ||
        guest.theme !== 'dark';

      const res = await loginAccount({
        email: input.email,
        password: input.password,
        rememberMe: input.rememberMe,
        guestData: hasGuestActivity ? guest : undefined,
      });

      setUser(res.user);
      setStatus('authenticated');

      const hasConflict = Boolean(
        res.guestMigration && !res.guestMigration.applied && res.guestMigration.conflicts.hasConflicts,
      );
      if (hasConflict && res.guestMigration) {
        setPendingGuestConflict(res.guestMigration.conflicts);
      } else if (hasGuestActivity) {
        clearGuestWatchlistAfterMigration();
      }

      setAuthModalOpen(false);
      setAuthModalContextMessage(null);
      return { user: res.user, hasConflict };
    },
    [clearGuestWatchlistAfterMigration],
  );

  const resolvePendingGuestConflict = useCallback(
    async (strategy: GuestMergeStrategy) => {
      const res = await resolveGuestMigration({
        guestData: guestSnapshotRef.current,
        strategy,
      });
      setUser(res.user);
      setPendingGuestConflict(null);
      clearGuestWatchlistAfterMigration();
    },
    [clearGuestWatchlistAfterMigration],
  );

  const dismissGuestConflict = useCallback(() => {
    setPendingGuestConflict(null);
    clearGuestWatchlistAfterMigration();
  }, [clearGuestWatchlistAfterMigration]);

  const signOut = useCallback(async () => {
    const currentCity = user?.preferredCity ?? guestSnapshotRef.current.preferredCity;
    const currentTheme = user?.theme ?? guestSnapshotRef.current.theme;
    await logoutAccount();
    setUser(null);
    setStatus('guest');
    setLastVerificationDelivery(null);
    setPendingGuestConflict(null);
    setProfileCompletionOpen(false);
    setGuestState((prev) => ({
      ...prev,
      preferredCity: currentCity,
      theme: currentTheme,
    }));
  }, [user?.preferredCity, user?.theme]);

  const signOutEverywhere = useCallback(async () => {
    const currentCity = user?.preferredCity ?? guestSnapshotRef.current.preferredCity;
    const currentTheme = user?.theme ?? guestSnapshotRef.current.theme;
    await logoutAllSessions();
    setUser(null);
    setStatus('guest');
    setLastVerificationDelivery(null);
    setPendingGuestConflict(null);
    setProfileCompletionOpen(false);
    setGuestState((prev) => ({
      ...prev,
      preferredCity: currentCity,
      theme: currentTheme,
    }));
  }, [user?.preferredCity, user?.theme]);

  const updateAccountProfile = useCallback(async (updates: Partial<AuthUser>) => {
    const res = await patchUserProfile(updates);
    setUser(res.user);
    return res.user;
  }, []);

  const resendVerification = useCallback(async () => {
    const res = await resendVerificationEmail();
    setLastVerificationDelivery(res.verificationDelivery);
    return res.verificationDelivery;
  }, []);

  const changeUnverifiedEmail = useCallback(async (newEmail: string) => {
    const res = await updateUnverifiedSignupEmail(newEmail);
    setUser(res.user);
    setLastVerificationDelivery(res.verificationDelivery);
    return res.verificationDelivery;
  }, []);

  const deleteAccount = useCallback(async (currentPassword: string, confirmPhrase: string) => {
    const res = await deleteAccountPermanently({ currentPassword, confirmPhrase });
    setUser(null);
    setStatus('guest');
    setLastVerificationDelivery(null);
    setPendingGuestConflict(null);
    setProfileCompletionOpen(false);
    return res.message;
  }, []);

  const applyVerifiedUser = useCallback((verifiedUser: AuthUser) => {
    setUser((prev) => (prev && prev.id === verifiedUser.id ? verifiedUser : prev));
  }, []);

  const recordRecentlyViewed = useCallback(
    (movie: DistrictMovie) => {
      if (status === 'authenticated' && user) {
        const nextRecent = [
          movie,
          ...user.recentlyViewed.filter((m) => m.districtMovieId !== movie.districtMovieId),
        ].slice(0, 20);
        setUser((prev) => (prev ? { ...prev, recentlyViewed: nextRecent } : prev));
        void patchUserProfile({ recentlyViewed: nextRecent }).catch(() => {});
      } else {
        setGuestState((prev) => ({
          ...prev,
          recentlyViewed: [
            movie,
            ...prev.recentlyViewed.filter((m) => m.districtMovieId !== movie.districtMovieId),
          ].slice(0, 20),
        }));
      }
    },
    [status, user],
  );

  const recordMoodVisit = useCallback(
    (moodId: string) => {
      if (!moodId) return;
      if (status === 'authenticated' && user) {
        const nextMoods = [moodId, ...user.moodHistory.filter((m) => m !== moodId)].slice(0, 12);
        setUser((prev) => (prev ? { ...prev, moodHistory: nextMoods } : prev));
        void patchUserProfile({ moodHistory: nextMoods }).catch(() => {});
      } else {
        setGuestState((prev) => ({
          ...prev,
          moodHistory: [moodId, ...prev.moodHistory.filter((m) => m !== moodId)].slice(0, 12),
        }));
      }
    },
    [status, user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      isAuthenticated: status === 'authenticated' && Boolean(user),
      googleOAuthConfigured,
      guestState,
      updateGuestState,
      recordRecentlyViewed,
      recordMoodVisit,
      authModalOpen,
      authModalMode,
      authModalContextMessage,
      pendingRedirectPath,
      lastVerificationDelivery,
      openAuthModal,
      closeAuthModal,
      setAuthModalMode,
      profileCompletionOpen,
      setProfileCompletionOpen,
      pendingGuestConflict,
      resolvePendingGuestConflict,
      dismissGuestConflict,
      refreshSession,
      signUp,
      signIn,
      signOut,
      signOutEverywhere,
      updateAccountProfile,
      resendVerification,
      changeUnverifiedEmail,
      deleteAccount,
      applyVerifiedUser,
      consumePendingRedirect,
    }),
    [
      status,
      user,
      googleOAuthConfigured,
      guestState,
      updateGuestState,
      recordRecentlyViewed,
      recordMoodVisit,
      authModalOpen,
      authModalMode,
      authModalContextMessage,
      pendingRedirectPath,
      lastVerificationDelivery,
      openAuthModal,
      closeAuthModal,
      profileCompletionOpen,
      pendingGuestConflict,
      resolvePendingGuestConflict,
      dismissGuestConflict,
      refreshSession,
      signUp,
      signIn,
      signOut,
      signOutEverywhere,
      updateAccountProfile,
      resendVerification,
      changeUnverifiedEmail,
      deleteAccount,
      applyVerifiedUser,
      consumePendingRedirect,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
