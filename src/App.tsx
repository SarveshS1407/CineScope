import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Building2, Compass, Heart, Moon, RotateCcw, Search, Sun, User, Users } from 'lucide-react';
import {
  CinemaScreenIcon,
  DirectorChairIcon,
  LocationPinIcon,
} from './components/icons/CineScopeIcons';
import { CinemaCursor, emitCinemaParticleBurst } from './components/interaction/CinemaCursor';
import {
  CinemaDisintegrationCanvas,
  emitParticleReformation,
} from './components/interaction/CinemaDisintegrationCanvas';
import {
  CinemaCraftTriviaFooter,
  DirectorsCutModal,
} from './components/interaction/CinemaEasterEggs';
import {
  CinematicPageFlythrough,
  MotionConfigProvider,
} from './components/motion/CinemaMotion';
import {
  advanceLogoTapSequence,
  getNextSessionAccentTheme,
  resolveSessionAccentTheme,
  shouldAdvanceDynamicAccent,
  type CinemaRouteContext,
  type LogoTapState,
  type SessionAccentTheme,
} from './utils/cinemaMotionEngine';
import type {
  AuditoriumSpec,
  Booking,
  Cinema,
  CityName,
  IngestionSnapshot,
  Movie,
  Show,
  UserProfile,
} from './domain/types';
import type {
  DistrictMovie,
  DistrictSeatMapResult,
} from './server/districtMcp/types';
import {
  cancelBookingOnServer,
  fetchBootstrap,
  triggerIngestionSync,
} from './services/providers';
import { AuthProvider, useAuth } from './context/AuthContext';
import { resolveNativeBackAction } from './utils/nativeBackNavigation';
import { CineScopeLogo } from './components/common/CineScopeLogo';
import { CitySelectorModal } from './components/common/CitySelectorModal';
import { CinematicSearchOverlay } from './components/common/CinematicSearchOverlay';
import { CinematicAppEntry } from './components/onboarding/CinematicAppEntry';
import {
  hasPersistedAppEntry,
  hasPersistedCitySelection,
  markAppEntryCompleted,
  markCitySelectionCompleted,
  resolveAppLaunchFlow,
  type AppLaunchFlow,
} from './utils/onboardingFlow';
import { AuthModal } from './components/auth/AuthModal';
import { EmailVerificationPage } from './components/auth/EmailVerificationPage';
import { ResetPasswordPage } from './components/auth/ResetPasswordPage';
import { ProfileCompletionModal } from './components/auth/ProfileCompletionModal';
import { GuestMigrationModal } from './components/auth/GuestMigrationModal';
import { UserAvatar } from './components/auth/UserAvatar';
import type { SeatBookingShowtimeContext } from './components/booking/SeatBookingPage';

const HomeView = lazy(() => import('./components/HomeView').then((module) => ({ default: module.HomeView })));
const DiscoverView = lazy(() => import('./components/discovery/DiscoverView').then((module) => ({ default: module.DiscoverView })));
const AuditoriumExplorerView = lazy(() => import('./components/cinemas/AuditoriumExplorerView').then((module) => ({ default: module.AuditoriumExplorerView })));
const SquadView = lazy(() => import('./components/squad/SquadView').then((module) => ({ default: module.SquadView })));
const MyCinemaView = lazy(() => import('./components/mycinema/MyCinemaView').then((module) => ({ default: module.MyCinemaView })));
const DistrictMovieView = lazy(() => import('./components/DistrictMovieView').then((module) => ({ default: module.DistrictMovieView })));
const SeatBookingPage = lazy(() => import('./components/booking/SeatBookingPage').then((module) => ({ default: module.SeatBookingPage })));
const BookingsView = lazy(() => import('./components/BookingsView').then((module) => ({ default: module.BookingsView })));

type PrimaryTab = 'home' | 'discover' | 'cinemas' | 'squad' | 'my_cinema';

type ActiveRoute =
  | { kind: 'tab'; tab: PrimaryTab }
  | { kind: 'movie'; movieId: string }
  | { kind: 'booking_seats'; showtimeId: string; viewMode: '2d' | '3d' }
  | { kind: 'bookings' }
  | { kind: 'verify_email'; token: string }
  | { kind: 'confirm_email_change'; token: string }
  | { kind: 'reset_password'; token: string };

const STORAGE_KEYS = {
  sessionAccent: 'cinescope_session_accent_v2',
  dynamicAccentEnabled: 'cinescope_dynamic_accent_v1',
};

const BOOKING_CTX_STORAGE_PREFIX = 'cinescope_booking_ctx_';

const RouteLoadingView = () => (
  <div
    role="status"
    aria-live="polite"
    className="min-h-[40vh] flex items-center justify-center text-sm text-[#727786] dark:text-[#B1B4BC]"
  >
    <span className="inline-flex items-center gap-3 rounded-2xl border border-[#E2DFD7] dark:border-[#333946] bg-white/70 dark:bg-[#1C1F25]/80 px-4 py-3 shadow-sm">
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#D9B779] animate-pulse" />
      Loading CineScope…
    </span>
  </div>
);

function parseRouteFromUrl(pathnameRaw: string, searchRaw: string): ActiveRoute {
  const path = pathnameRaw.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(searchRaw);

  if (path === '/verify-email') {
    return { kind: 'verify_email', token: params.get('token') || '' };
  }
  if (path === '/confirm-email-change') {
    return { kind: 'confirm_email_change', token: params.get('token') || '' };
  }
  if (path === '/reset-password') {
    return { kind: 'reset_password', token: params.get('token') || '' };
  }

  if (params.get('squad')) {
    return { kind: 'tab', tab: 'squad' };
  }

  const seatMatch = path.match(/^\/booking\/([^/]+)\/seats$/);
  if (seatMatch) {
    const showtimeId = decodeURIComponent(seatMatch[1]);
    const viewParam = params.get('view') === '3d' ? '3d' : '2d';
    return { kind: 'booking_seats', showtimeId, viewMode: viewParam };
  }

  const movieMatch = path.match(/^\/movie\/([^/]+)$/);
  if (movieMatch) {
    return { kind: 'movie', movieId: decodeURIComponent(movieMatch[1]) };
  }

  if (path === '/discover' || path === '/search') return { kind: 'tab', tab: 'discover' };
  if (path === '/cinemas') return { kind: 'tab', tab: 'cinemas' };
  if (path === '/squad') return { kind: 'tab', tab: 'squad' };
  if (path === '/my-cinema' || path === '/favourites' || path === '/profile') {
    return { kind: 'tab', tab: 'my_cinema' };
  }
  if (path === '/profile/bookings') return { kind: 'bookings' };

  return { kind: 'tab', tab: 'home' };
}

function parseRouteFromLocation(): ActiveRoute {
  if (typeof window === 'undefined') return { kind: 'tab', tab: 'home' };
  return parseRouteFromUrl(window.location.pathname, window.location.search);
}

function buildUrlForRoute(route: ActiveRoute): string {
  switch (route.kind) {
    case 'tab':
      if (route.tab === 'home') return '/';
      if (route.tab === 'my_cinema') return '/my-cinema';
      return `/${route.tab}`;
    case 'movie':
      return `/movie/${encodeURIComponent(route.movieId)}`;
    case 'booking_seats': {
      const base = `/booking/${encodeURIComponent(route.showtimeId)}/seats`;
      return route.viewMode === '3d' ? `${base}?view=3d` : base;
    }
    case 'bookings':
      return '/profile/bookings';
    case 'verify_email':
      return `/verify-email?token=${encodeURIComponent(route.token)}`;
    case 'confirm_email_change':
      return `/confirm-email-change?token=${encodeURIComponent(route.token)}`;
    case 'reset_password':
      return `/reset-password?token=${encodeURIComponent(route.token)}`;
  }
}

function saveBookingContext(ctx: SeatBookingShowtimeContext): void {
  try {
    sessionStorage.setItem(
      `${BOOKING_CTX_STORAGE_PREFIX}${ctx.showtimeId}`,
      JSON.stringify(ctx),
    );
  } catch {
    // ignore storage quota errors
  }
}

function loadBookingContext(showtimeId: string): SeatBookingShowtimeContext | null {
  try {
    const raw = sessionStorage.getItem(`${BOOKING_CTX_STORAGE_PREFIX}${showtimeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SeatBookingShowtimeContext;
    if (parsed && parsed.showtimeId && parsed.cinemaId && parsed.sessionId) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function CineScopeAppShell() {
  const {
    status: authStatus,
    user: authUser,
    isAuthenticated,
    guestState,
    updateGuestState,
    recordRecentlyViewed,
    openAuthModal,
    signOut,
    updateAccountProfile,
    consumePendingRedirect,
  } = useAuth();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    // Apply the dark-canvas status bar after Capacitor's system-bar inset setup,
    // which can otherwise leave dark glyphs over CineScope's dark launch screen.
    void StatusBar.setStyle({ style: Style.Dark });
  }, []);

  // Complete Cinematic Entry Flow:
  // - splash_to_auth_city: Splash (Collage A) -> Sign In / Sign Up / Guest (Collage B) -> City Selection -> Arrival -> Homepage
  // - splash_to_city: Short Splash -> City Selection -> Arrival -> Homepage
  // - returning_splash: Brief non-blocking Splash -> Existing Homepage directly
  // - direct: Deep links, ?autostart=1, or completed entry
  const [launchFlow, setLaunchFlow] = useState<AppLaunchFlow>(() => {
    try {
      return resolveAppLaunchFlow({
        pathname: window.location.pathname,
        search: window.location.search,
        hasPreviouslyEntered: hasPersistedAppEntry(),
        hasSelectedCity: hasPersistedCitySelection(),
      });
    } catch {
      return 'splash_to_auth_city';
    }
  });

  const isBlockingEntryFlow =
    launchFlow === 'splash_to_auth_city' || launchFlow === 'splash_to_city';
  const hasEnteredApp = !isBlockingEntryFlow;

  // Curated Cinema Midnight dynamic accent mode (persisted per session, subtle drift over time)
  const [sessionAccent, setSessionAccent] = useState<SessionAccentTheme>(() => {
    try {
      const storedId = sessionStorage.getItem(STORAGE_KEYS.sessionAccent);
      const resolved = resolveSessionAccentTheme(storedId, 0);
      sessionStorage.setItem(STORAGE_KEYS.sessionAccent, resolved.id);
      return resolved;
    } catch {
      return resolveSessionAccentTheme('cinema_coral', 0);
    }
  });

  const [dynamicAccentEnabled, setDynamicAccentEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.dynamicAccentEnabled);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const lastAccentShiftRef = useRef<number>(Date.now());
  const [directorsCutOpen, setDirectorsCutOpen] = useState(false);
  const logoTapStateRef = useRef<LogoTapState>({ timestamps: [] });

  const handleCycleAccent = useCallback(() => {
    lastAccentShiftRef.current = Date.now();
    setSessionAccent((prev) => {
      const next = getNextSessionAccentTheme(prev.id);
      try {
        sessionStorage.setItem(STORAGE_KEYS.sessionAccent, next.id);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleToggleDynamicAccent = useCallback(() => {
    setDynamicAccentEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.dynamicAccentEnabled, String(next));
      } catch {
        // ignore
      }
      if (next) lastAccentShiftRef.current = Date.now();
      return next;
    });
  }, []);

  useEffect(() => {
    if (!dynamicAccentEnabled || typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) return;

    const id = window.setInterval(() => {
      const now = Date.now();
      if (
        shouldAdvanceDynamicAccent({
          enabled: dynamicAccentEnabled,
          reducedMotion: reduced,
          nowMs: now,
          lastChangeMs: lastAccentShiftRef.current,
          intervalMs: 75_000,
        })
      ) {
        lastAccentShiftRef.current = now;
        setSessionAccent((prev) => {
          const next = getNextSessionAccentTheme(prev.id);
          try {
            sessionStorage.setItem(STORAGE_KEYS.sessionAccent, next.id);
          } catch {
            // ignore
          }
          return next;
        });
      }
    }, 15_000);

    return () => window.clearInterval(id);
  }, [dynamicAccentEnabled]);

  const [initialSquadCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const code = new URLSearchParams(window.location.search).get('squad');
    return code ? code.trim().toUpperCase() : null;
  });

  // Unified UserProfile view derived cleanly from AuthContext (authenticated user OR guest state)
  const profile = useMemo<UserProfile>(() => {
    if (isAuthenticated && authUser) {
      return {
        id: authUser.id,
        name: authUser.displayName,
        email: authUser.email,
        isGuest: false,
        preferredCity: authUser.preferredCity,
        preferredLanguage: authUser.preferredLanguages[0] || 'Tamil',
        notificationsEnabled: authUser.notifications.bookingUpdates,
        bookingReminders: authUser.notifications.bookingUpdates,
        theme: authUser.theme,
      };
    }
    return {
      id: 'guest-default',
      name: 'Guest Moviegoer',
      email: '',
      isGuest: true,
      preferredCity: guestState.preferredCity,
      preferredLanguage: 'Tamil',
      notificationsEnabled: false,
      bookingReminders: false,
      theme: guestState.theme,
    };
  }, [isAuthenticated, authUser, guestState.preferredCity, guestState.theme]);

  const savedMovies = useMemo<DistrictMovie[]>(
    () => (isAuthenticated && authUser ? authUser.watchlist : guestState.watchlist),
    [isAuthenticated, authUser, guestState.watchlist],
  );

  const [route, setRoute] = useState<ActiveRoute>(() => parseRouteFromLocation());
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [searchOverlayOpen, setSearchOverlayOpen] = useState(false);
  const [locality, setLocality] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [preciseLocation, setPreciseLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [exploreInitialQuery, setExploreInitialQuery] = useState('');

  // Global Cmd/Ctrl+K shortcut opens the Cinematic Search Overlay
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOverlayOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  const [knownMoviesById, setKnownMoviesById] = useState<Record<string, DistrictMovie>>({});
  const [activeBookingContext, setActiveBookingContext] =
    useState<SeatBookingShowtimeContext | null>(() => {
      const initial = parseRouteFromLocation();
      return initial.kind === 'booking_seats' ? loadBookingContext(initial.showtimeId) : null;
    });
  const [prefetchedSeatMap, setPrefetchedSeatMap] = useState<DistrictSeatMapResult | null>(null);

  const [movies, setMovies] = useState<Movie[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [auditoriums, setAuditoriums] = useState<AuditoriumSpec[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ingestionSnapshot, setIngestionSnapshot] = useState<IngestionSnapshot | null>(null);

  const knownMoviesList = useMemo(() => Object.values(knownMoviesById), [knownMoviesById]);

  const pushRoute = useCallback((next: ActiveRoute, replace = false) => {
    setRoute(next);
    if (typeof window !== 'undefined') {
      const url = buildUrlForRoute(next);
      if (window.location.pathname + window.location.search !== url) {
        if (replace) {
          window.history.replaceState(null, '', url);
        } else {
          window.history.pushState(null, '', url);
        }
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const navigateInternalUrl = useCallback(
    (internalUrl: string) => {
      try {
        const parsed = new URL(internalUrl, window.location.origin);
        const nextRoute = parseRouteFromUrl(parsed.pathname, parsed.search);
        setLaunchFlow('direct');
        pushRoute(nextRoute);
      } catch {
        pushRoute({ kind: 'tab', tab: 'home' });
      }
    },
    [pushRoute],
  );

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromLocation();
      setRoute(parsed);
      if (parsed.kind === 'booking_seats') {
        setActiveBookingContext((prev) =>
          prev?.showtimeId === parsed.showtimeId ? prev : loadBookingContext(parsed.showtimeId),
        );
        setPrefetchedSeatMap(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let listener: Awaited<ReturnType<typeof CapacitorApp.addListener>> | undefined;
    void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      const action = resolveNativeBackAction({
        pathname: window.location.pathname,
        historyLength: window.history.length,
        webViewCanGoBack: canGoBack,
      });
      if (action === 'back') {
        window.history.back();
      } else if (action === 'home') {
        window.history.replaceState(null, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      } else {
        void CapacitorApp.exitApp();
      }
    }).then((handle) => {
      if (active) listener = handle;
      else void handle.remove();
    });
    return () => {
      active = false;
      void listener?.remove();
    };
  }, []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (profile.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile.theme]);

  // Sync dynamic Cinema Midnight accent CSS custom properties onto :root
  useEffect(() => {
    const root = document.documentElement;
    const isDark = profile.theme === 'dark';
    root.style.setProperty('--cs-session-accent', sessionAccent.accent);
    root.style.setProperty('--cs-session-accent-hover', sessionAccent.accentHover);
    root.style.setProperty('--cs-session-accent-ink', sessionAccent.inkOnAccent);
    root.style.setProperty(
      '--cs-session-accent-text',
      isDark ? sessionAccent.accentDarkText : sessionAccent.accentText,
    );
    root.style.setProperty('--cs-session-accent-dark-text', sessionAccent.accentDarkText);
    root.style.setProperty(
      '--cs-session-accent-soft',
      isDark ? sessionAccent.darkSoftBg : sessionAccent.softBg,
    );
    root.style.setProperty('--cs-session-accent-secondary', sessionAccent.secondary);
    root.dataset.sessionAccent = sessionAccent.id;
  }, [sessionAccent, profile.theme]);

  useEffect(() => {
    let active = true;
    fetchBootstrap(profile.id)
      .then((data) => {
        if (!active) return;
        setMovies(data.movies);
        setCinemas(data.cinemas);
        setAuditoriums(data.auditoriums);
        setShows(data.shows);
        setBookings(data.bookings);
        if (data.ingestion) setIngestionSnapshot(data.ingestion);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const handleTriggerSync = async () => {
    const synced = await triggerIngestionSync();
    setIngestionSnapshot(synced.snapshot);
    setMovies(synced.movies);
    setCinemas(synced.cinemas);
    setAuditoriums(synced.auditoriums);
    setShows(synced.shows);
  };

  const handleUpdateProfile = useCallback(
    (next: Partial<UserProfile>) => {
      if (isAuthenticated && authUser) {
        const patch: Partial<typeof authUser> = {};
        if (next.preferredCity) patch.preferredCity = next.preferredCity;
        if (next.theme) patch.theme = next.theme;
        if (next.name) patch.displayName = next.name;
        if (next.preferredLanguage) {
          patch.preferredLanguages = [
            next.preferredLanguage,
            ...authUser.preferredLanguages.filter((l) => l !== next.preferredLanguage),
          ];
        }
        if (Object.keys(patch).length > 0) {
          void updateAccountProfile(patch).catch(() => {});
        }
      } else {
        updateGuestState((prev) => ({
          ...prev,
          preferredCity: next.preferredCity ?? prev.preferredCity,
          theme: next.theme ?? prev.theme,
        }));
      }
    },
    [isAuthenticated, authUser, updateAccountProfile, updateGuestState],
  );

  const handleSelectCity = useCallback(
    (city: CityName) => {
      markCitySelectionCompleted();
      handleUpdateProfile({ preferredCity: city });
      setLocality(null);
      setCoords(null);
      setPreciseLocation(false);
      setLocationNotice(null);
      setCityPickerOpen(false);
    },
    [handleUpdateProfile],
  );

  const handleCompleteAppEntry = useCallback(
    (chosenCity?: CityName) => {
      markAppEntryCompleted();
      if (chosenCity) {
        handleSelectCity(chosenCity);
      }
      setLaunchFlow('direct');
      if (
        window.location.search.includes('signin=1') ||
        window.location.search.includes('splash=1') ||
        window.location.search.includes('onboarding=1') ||
        window.location.search.includes('city=1')
      ) {
        pushRoute({ kind: 'tab', tab: 'home' }, true);
      }
    },
    [handleSelectCity, pushRoute],
  );

  const handleUseDeviceLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice('Location access is not supported in this browser.');
      return;
    }
    setLocationNotice('Checking your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setPreciseLocation(true);
        setLocationNotice('Showing nearby cinemas and showtimes.');
      },
      () => {
        setLocationNotice(
          `Location permission declined. Showing listings for ${profile.preferredCity}.`,
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  const [watchlistToast, setWatchlistToast] = useState<{
    movie: DistrictMovie;
    action: 'added' | 'removed';
    id: number;
  } | null>(null);
  const watchlistToastTimerRef = useRef<number | null>(null);

  const showWatchlistFeedback = useCallback(
    (movie: DistrictMovie, action: 'added' | 'removed') => {
      if (watchlistToastTimerRef.current) {
        window.clearTimeout(watchlistToastTimerRef.current);
      }
      setWatchlistToast({ movie, action, id: Date.now() });
      watchlistToastTimerRef.current = window.setTimeout(() => {
        setWatchlistToast(null);
      }, 3600);
    },
    [],
  );

  const persistWatchlist = useCallback(
    (nextList: DistrictMovie[]) => {
      if (isAuthenticated && authUser) {
        void updateAccountProfile({ watchlist: nextList }).catch(() => {});
      } else {
        updateGuestState((prev) => ({ ...prev, watchlist: nextList }));
      }
    },
    [isAuthenticated, authUser, updateAccountProfile, updateGuestState],
  );

  const handleToggleFavourite = (movie: DistrictMovie) => {
    const exists = savedMovies.some((m) => m.districtMovieId === movie.districtMovieId);
    if (!exists) {
      emitCinemaParticleBurst({
        kind: 'star',
        color: '#D9B779',
        x: typeof window !== 'undefined' ? window.innerWidth * 0.8 : 600,
        y: 88,
        count: 2,
      });
    }
    const nextList = exists
      ? savedMovies.filter((m) => m.districtMovieId !== movie.districtMovieId)
      : [movie, ...savedMovies];
    persistWatchlist(nextList);
    showWatchlistFeedback(movie, exists ? 'removed' : 'added');
  };

  const handleUndoWatchlistToast = () => {
    if (!watchlistToast) return;
    const { movie, action } = watchlistToast;
    const exists = savedMovies.some((m) => m.districtMovieId === movie.districtMovieId);
    if (action === 'removed' && !exists) {
      persistWatchlist([movie, ...savedMovies]);
    } else if (action === 'added' && exists) {
      persistWatchlist(savedMovies.filter((m) => m.districtMovieId !== movie.districtMovieId));
    }
    setWatchlistToast(null);
  };

  const handleMoviesLoaded = useCallback((loaded: DistrictMovie[]) => {
    setKnownMoviesById((prev) => {
      const next = { ...prev };
      for (const m of loaded) {
        next[m.districtMovieId] = m;
      }
      return next;
    });
  }, []);

  const handleOpenMovie = (movie: DistrictMovie) => {
    setKnownMoviesById((prev) => ({ ...prev, [movie.districtMovieId]: movie }));
    recordRecentlyViewed(movie);
    pushRoute({ kind: 'movie', movieId: movie.districtMovieId });
  };

  const handleOpenShowtimeSeats = (
    ctx: SeatBookingShowtimeContext,
    initialViewMode: '2d' | '3d' = '2d',
    verifiedSeatMap?: DistrictSeatMapResult | null,
  ) => {
    saveBookingContext(ctx);
    setActiveBookingContext(ctx);
    setPrefetchedSeatMap(verifiedSeatMap ?? null);
    pushRoute({
      kind: 'booking_seats',
      showtimeId: ctx.showtimeId,
      viewMode: initialViewMode,
    });
  };

  const handleLogout = async () => {
    const currentCity = profile.preferredCity;
    updateGuestState((prev) => ({ ...prev, preferredCity: currentCity }));
    await signOut();
    pushRoute({ kind: 'tab', tab: 'home' }, true);
  };

  const handleCancelBooking = async (bookingId: string) => {
    const { booking } = await cancelBookingOnServer(bookingId);
    setBookings((prev) => prev.map((b) => (b.id === booking.id ? booking : b)));
  };

  const handleAuthFlowComplete = () => {
    markAppEntryCompleted();
    // During initial onboarding (splash_to_auth_city), CinematicAppEntry listens to
    // isAuthenticated and advances seamlessly into City Selection instead of skipping it.
    if (!isBlockingEntryFlow) {
      const redirectTarget = consumePendingRedirect();
      if (redirectTarget && redirectTarget !== '/' && redirectTarget !== window.location.pathname) {
        navigateInternalUrl(redirectTarget);
      }
    }
  };

  const favouriteMovieIds = useMemo(
    () => savedMovies.map((m) => m.districtMovieId),
    [savedMovies],
  );

  const confirmedVisitCount = useMemo(
    () =>
      bookings.filter((b) => b.bookingStatus === 'UPCOMING' || b.bookingStatus === 'PAST')
        .length,
    [bookings],
  );

  const isBookingSeatsRoute = route.kind === 'booking_seats';
  const isDedicatedAuthRoute =
    route.kind === 'verify_email' ||
    route.kind === 'confirm_email_change' ||
    route.kind === 'reset_password';
  const isDarkTheme = profile.theme === 'dark';
  const prefersReducedMotion = useReducedMotion();

  // Rare ambient cinema cameo on active views
  useEffect(() => {
    if (!hasEnteredApp || isBookingSeatsRoute || isDedicatedAuthRoute || prefersReducedMotion) {
      return;
    }
    const cameos = ['reel', 'projector', 'clapper', 'star'] as const;
    let cameoIdx = 0;
    const id = window.setInterval(() => {
      if (document.hidden || document.querySelector('[role="dialog"]')) return;
      const kind = cameos[cameoIdx % cameos.length];
      cameoIdx += 1;
      emitCinemaParticleBurst({
        kind,
        color: sessionAccent.secondary,
        x: window.innerWidth - 46,
        y: 88,
        count: 1,
      });
    }, 52_000);
    return () => window.clearInterval(id);
  }, [
    hasEnteredApp,
    isBookingSeatsRoute,
    isDedicatedAuthRoute,
    prefersReducedMotion,
    sessionAccent.secondary,
  ]);

  // Complete Cinematic Entry: Splash (Collage A) -> Sign-In/Sign-Up/Guest (Collage B) -> City Selection -> City Arrival -> Homepage
  if (isBlockingEntryFlow && !isDedicatedAuthRoute) {
    return (
      <>
        <CinematicAppEntry
          mode={launchFlow}
          initialCity={profile.preferredCity}
          authResolved={authStatus !== 'loading'}
          isAuthenticated={isAuthenticated}
          onEnterApp={handleCompleteAppEntry}
        />
        <AuthModal
          onNavigateInternalUrl={navigateInternalUrl}
          onAuthComplete={handleAuthFlowComplete}
        />
        <ProfileCompletionModal />
        <GuestMigrationModal />
      </>
    );
  }

  const navItems: Array<{
    id: PrimaryTab;
    label: string;
    accent: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Home', accent: '#FF6B61', icon: CinemaScreenIcon },
    { id: 'discover', label: 'Discover', accent: '#D9B779', icon: Compass },
    { id: 'cinemas', label: 'Cinemas', accent: '#71B8A4', icon: Building2 },
    { id: 'squad', label: 'Squad', accent: '#8295D8', icon: Users },
    { id: 'my_cinema', label: 'My Cinema', accent: '#FF6B61', icon: DirectorChairIcon },
  ];

  const routeKey =
    route.kind === 'tab'
      ? `tab-${route.tab}`
      : route.kind === 'movie'
        ? `movie-${route.movieId}`
        : route.kind === 'booking_seats'
          ? `booking-${route.showtimeId}`
          : route.kind;

  const activeRouteContext: CinemaRouteContext =
    route.kind === 'tab'
      ? route.tab
      : route.kind === 'movie'
        ? 'movie'
        : route.kind === 'booking_seats'
          ? 'booking'
          : route.kind === 'bookings'
            ? 'my_cinema'
            : 'other';

  const handleBrandLogoClick = () => {
    const nextTap = advanceLogoTapSequence(logoTapStateRef.current, Date.now());
    logoTapStateRef.current = nextTap.nextState;
    if (nextTap.triggered) {
      setDirectorsCutOpen(true);
      return;
    }
    pushRoute({ kind: 'tab', tab: 'home' });
  };

  return (
    <div className="min-h-[100dvh] bg-[#F6F4EF] dark:bg-[#15171C] text-[#1A1C22] dark:text-[#F3EEE5] transition-colors duration-300">
      <CinemaDisintegrationCanvas />
      <CinemaCursor
        accentTheme={sessionAccent}
        routeContext={activeRouteContext}
        disabled={isBookingSeatsRoute}
      />

      {/* Brief Non-Blocking Splash Overlay for Returning Users */}
      {launchFlow === 'returning_splash' && !isDedicatedAuthRoute && (
        <CinematicAppEntry
          mode="returning_splash"
          initialCity={profile.preferredCity}
          authResolved={authStatus !== 'loading'}
          isAuthenticated={isAuthenticated}
          onEnterApp={handleCompleteAppEntry}
        />
      )}

      {/* CineScope Cinema Midnight Sticky Header */}
      <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[#F6F4EF]/92 dark:bg-[#15171C]/92 backdrop-blur-md border-b border-[#E2DFD7] dark:border-[#2A2F38]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            data-testid="header-brand-logo"
            onClick={handleBrandLogoClick}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61] rounded-lg py-1 shrink-0 transition-transform duration-200 hover:scale-[1.015]"
            aria-label="CineScope Home"
          >
            <CineScopeLogo size="md" variant="horizontal" />
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 lg:gap-7"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                (route.kind === 'tab' && route.tab === item.id) ||
                (route.kind === 'bookings' && item.id === 'my_cinema');
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-tab-${item.id}`}
                  onClick={() => pushRoute({ kind: 'tab', tab: item.id })}
                  className={`group relative py-2 text-sm whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all duration-200 active:scale-[0.97] ${
                    active
                      ? 'text-[#1A1C22] dark:text-[#F3EEE5] font-semibold'
                      : 'text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] font-medium'
                  }`}
                >
                  <span
                    className="cinema-icon-react inline-flex"
                    style={active ? { color: item.accent } : undefined}
                  >
                    <Icon className="w-3.5 h-3.5 opacity-85 group-hover:opacity-100" />
                  </span>
                  <span>{item.label}</span>
                  {item.id === 'my_cinema' && savedMovies.length > 0 && (
                    <span
                      data-testid="nav-watchlist-count"
                      className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#FF6B61]/18 text-[#C9382F] dark:text-[#FF867E] tabular-nums"
                    >
                      {savedMovies.length}
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      aria-hidden="true"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 460, damping: 34 }
                      }
                      className="absolute left-0 right-0 -bottom-[1px] h-[2.5px] rounded-full"
                      style={{ backgroundColor: item.accent }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOverlayOpen(true)}
              aria-label="Search movies and cinemas"
              title="Search (⌘K)"
              data-testid="header-search-btn"
              className="group cinema-btn h-9 w-9 lg:w-auto lg:px-3 rounded-xl bg-white dark:bg-[#1C2029] border border-[#E2DFD7] dark:border-white/[0.09] hover:border-[#D9B779]/60 text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] inline-flex items-center justify-center gap-2"
            >
              <Search className="w-3.5 h-3.5 cinema-icon-react" aria-hidden="true" />
              <span className="hidden lg:inline text-xs font-medium text-[#727786] dark:text-[#8E95A5]">
                Search
              </span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-[#F6F4EF] dark:bg-white/[0.06] border border-[#E2DFD7] dark:border-white/[0.08] font-mono text-[10px] text-[#727786] dark:text-[#9DA3B2] leading-none">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setCityPickerOpen(true)}
              data-testid="header-city-selector"
              aria-label={`Change city, currently ${profile.preferredCity}`}
              className="group cinema-btn h-9 px-2.5 sm:px-3 rounded-xl bg-white dark:bg-[#1C2029] border border-[#E2DFD7] dark:border-white/[0.09] hover:border-[#FF6B61]/60 text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LocationPinIcon className="w-3.5 h-3.5 text-[#FF6B61] shrink-0 cinema-icon-react" />
              <span className="max-w-[78px] sm:max-w-none truncate">{profile.preferredCity}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleUpdateProfile({ theme: isDarkTheme ? 'light' : 'dark' })
              }
              data-testid="header-theme-toggle"
              aria-label={
                isDarkTheme ? 'Switch to warm light mode' : 'Switch to Cinema Midnight dark mode'
              }
              title={isDarkTheme ? 'Warm light mode' : 'Cinema Midnight'}
              className="group cinema-btn h-9 w-9 rounded-xl bg-white dark:bg-[#1C2029] border border-[#E2DFD7] dark:border-white/[0.09] hover:border-[#D9B779]/60 text-[#4D515E] dark:text-[#F3EEE5] inline-flex items-center justify-center"
            >
              {isDarkTheme ? (
                <Sun className="w-4 h-4 text-[#D9B779] cinema-icon-react" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-[#8295D8] cinema-icon-react" aria-hidden="true" />
              )}
            </button>

            {/* Zero-flicker Account Button */}
            {authStatus === 'loading' ? (
              <div
                aria-label="Restoring session"
                className="h-9 w-20 rounded-xl bg-[#EAE6DC] dark:bg-[#242831] animate-pulse"
              />
            ) : isAuthenticated && authUser ? (
              <button
                type="button"
                onClick={() => pushRoute({ kind: 'tab', tab: 'my_cinema' })}
                data-testid="header-profile-btn"
                aria-label={`Account: ${authUser.displayName}`}
                className="cinema-btn h-9 pl-1.5 pr-2.5 sm:pr-3 rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#D9B779]/70 text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-2 whitespace-nowrap shadow-xs"
              >
                <UserAvatar
                  displayName={authUser.displayName}
                  avatarPreset={authUser.avatarPreset}
                  avatarDataUrl={authUser.avatarDataUrl}
                  verified={authUser.emailVerified}
                  size="xs"
                />
                <span className="hidden sm:inline max-w-[92px] truncate">
                  {authUser.displayName.split(' ')[0]}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal({ mode: 'signin' })}
                data-testid="header-profile-btn"
                aria-label="Sign in or create account"
                className="cinema-btn cinema-cta-sweep h-9 px-2.5 sm:px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm"
                style={{
                  backgroundColor: sessionAccent.accent,
                  color: sessionAccent.inkOnAccent,
                }}
              >
                <User className="w-3.5 h-3.5 opacity-90 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content with 3D Perspective Flythrough Route Transition */}
      <main
        className={`max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 ${
          isBookingSeatsRoute ? 'pb-12' : 'pb-24 md:pb-16'
        }`}
      >
        <CinematicPageFlythrough routeKey={routeKey} routeContext={activeRouteContext}>
          <Suspense fallback={<RouteLoadingView />}>
          {route.kind === 'verify_email' && (
            <EmailVerificationPage
              mode="verify_email"
              token={route.token}
              onReturnHome={() => {
                pushRoute({ kind: 'tab', tab: 'home' }, true);
                if (!hasPersistedCitySelection()) {
                  setLaunchFlow('splash_to_city');
                }
              }}
              onOpenProfileSettings={() => pushRoute({ kind: 'tab', tab: 'my_cinema' }, true)}
            />
          )}

          {route.kind === 'confirm_email_change' && (
            <EmailVerificationPage
              mode="confirm_email_change"
              token={route.token}
              onReturnHome={() => {
                pushRoute({ kind: 'tab', tab: 'home' }, true);
                if (!hasPersistedCitySelection()) {
                  setLaunchFlow('splash_to_city');
                }
              }}
              onOpenProfileSettings={() => pushRoute({ kind: 'tab', tab: 'my_cinema' }, true)}
            />
          )}

          {route.kind === 'reset_password' && (
            <ResetPasswordPage
              token={route.token}
              onSuccessOpenSignIn={() => {
                pushRoute({ kind: 'tab', tab: 'home' }, true);
                openAuthModal({ mode: 'signin' });
              }}
              onRequestNewReset={() => {
                pushRoute({ kind: 'tab', tab: 'home' }, true);
                openAuthModal({ mode: 'forgot' });
              }}
              onReturnHome={() => pushRoute({ kind: 'tab', tab: 'home' }, true)}
            />
          )}

          {route.kind === 'tab' && route.tab === 'home' && (
            <HomeView
              city={profile.preferredCity}
              locality={locality}
              coords={coords}
              preciseLocation={preciseLocation}
              onOpenCityPicker={() => setCityPickerOpen(true)}
              onUseDeviceLocation={handleUseDeviceLocation}
              onClearLocality={() => {
                setLocality(null);
                setCoords(null);
                setPreciseLocation(false);
                setLocationNotice(null);
              }}
              locationNotice={locationNotice}
              favouriteMovieIds={favouriteMovieIds}
              confirmedVisitCount={confirmedVisitCount}
              onToggleFavouriteMovie={handleToggleFavourite}
              onSelectMovie={handleOpenMovie}
              onSelectShowtime={handleOpenShowtimeSeats}
              onOpenExploreSearch={(q) => {
                setExploreInitialQuery(q ?? '');
                pushRoute({ kind: 'tab', tab: 'discover' });
              }}
              onNavigateTab={(tab) => pushRoute({ kind: 'tab', tab })}
              onMoviesLoaded={handleMoviesLoaded}
            />
          )}

          {route.kind === 'tab' && route.tab === 'discover' && (
            <DiscoverView
              initialQuery={exploreInitialQuery}
              city={profile.preferredCity}
              coords={coords}
              preciseLocation={preciseLocation}
              knownMovies={knownMoviesList}
              onSelectMovie={handleOpenMovie}
              onOpenCityPicker={() => setCityPickerOpen(true)}
              onMoviesLoaded={handleMoviesLoaded}
            />
          )}

          {route.kind === 'tab' && route.tab === 'cinemas' && (
            <AuditoriumExplorerView
              city={profile.preferredCity}
              onOpenCityPicker={() => setCityPickerOpen(true)}
              onOpenShowtimeSeats={handleOpenShowtimeSeats}
            />
          )}

          {route.kind === 'tab' && route.tab === 'squad' && (
            <SquadView
              city={profile.preferredCity}
              defaultUserName={profile.name}
              initialSquadCode={initialSquadCode}
              knownMovies={knownMoviesList}
              onOpenShowtimeSeats={handleOpenShowtimeSeats}
            />
          )}

          {route.kind === 'tab' && route.tab === 'my_cinema' && (
            <MyCinemaView
              profile={profile}
              bookings={bookings}
              savedMovies={savedMovies}
              auditoriums={auditoriums}
              movies={movies}
              cinemas={cinemas}
              shows={shows}
              ingestionSnapshot={ingestionSnapshot}
              onUpdateProfile={handleUpdateProfile}
              onTriggerSync={handleTriggerSync}
              onLogout={handleLogout}
              onCancelBooking={handleCancelBooking}
              onToggleFavourite={handleToggleFavourite}
              onSelectMovie={handleOpenMovie}
              onBrowseHome={() => pushRoute({ kind: 'tab', tab: 'home' })}
              onNavigateInternalUrl={navigateInternalUrl}
            />
          )}

          {route.kind === 'bookings' && (
            <BookingsView
              bookings={bookings}
              onCancelBooking={handleCancelBooking}
              onExploreMovies={() => pushRoute({ kind: 'tab', tab: 'home' })}
            />
          )}

          {route.kind === 'movie' && (
            <DistrictMovieView
              movieId={route.movieId}
              initialMovie={knownMoviesById[route.movieId] ?? null}
              city={profile.preferredCity}
              locality={locality}
              lat={coords?.lat ?? null}
              lng={coords?.lng ?? null}
              precise={preciseLocation}
              isFavourite={favouriteMovieIds.includes(route.movieId)}
              onToggleFavourite={handleToggleFavourite}
              onBack={() => pushRoute({ kind: 'tab', tab: 'home' })}
              onSelectShowtime={handleOpenShowtimeSeats}
              knownMovies={knownMoviesList}
              onSelectMovie={handleOpenMovie}
            />
          )}

          {route.kind === 'booking_seats' && (() => {
            const ctx =
              activeBookingContext?.showtimeId === route.showtimeId
                ? activeBookingContext
                : loadBookingContext(route.showtimeId);

            if (!ctx) {
              return (
                <div
                  data-testid="booking-context-missing"
                  className="max-w-lg mx-auto my-14 p-6 rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-center space-y-3"
                >
                  <h1 className="font-display text-lg font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                    Select a Showtime to Inspect Seats
                  </h1>
                  <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                    Please pick a movie, cinema, and showtime so we can load live seat availability
                    for that exact screening.
                  </p>
                  <button
                    type="button"
                    onClick={() => pushRoute({ kind: 'tab', tab: 'home' })}
                    className="cinema-btn cinema-cta-sweep min-h-[42px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold transition-colors"
                  >
                    Browse Now Showing
                  </button>
                </div>
              );
            }

            return (
              <SeatBookingPage
                context={ctx}
                initialViewMode={route.viewMode}
                initialSeatMap={
                  prefetchedSeatMap?.districtShowId === ctx.sessionId ? prefetchedSeatMap : null
                }
                onViewModeChange={(mode) => {
                  pushRoute(
                    { kind: 'booking_seats', showtimeId: ctx.showtimeId, viewMode: mode },
                    true,
                  );
                }}
                onBackToShowtimes={() => {
                  setPrefetchedSeatMap(null);
                  pushRoute({ kind: 'movie', movieId: ctx.movieId });
                }}
              />
            );
          })()}
          </Suspense>
        </CinematicPageFlythrough>
      </main>

      {/* Subtle Non-Intrusive Watchlist Feedback Toast with Undo */}
      <AnimatePresence>
        {watchlistToast && (
          <motion.div
            key={watchlistToast.id}
            role="status"
            aria-live="polite"
            data-testid="watchlist-toast"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-xs rounded-2xl bg-[#242831] text-[#F3EEE5] border border-[#3A4150] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.7)] px-3.5 py-2.5 flex items-center gap-3"
          >
            <span className="w-7 h-7 rounded-xl bg-[#FF6B61]/18 text-[#FF6B61] flex items-center justify-center shrink-0">
              <Heart
                className={`w-3.5 h-3.5 ${watchlistToast.action === 'added' ? 'fill-[#FF6B61] cinema-heart-pop' : ''}`}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-semibold truncate">{watchlistToast.movie.title}</p>
              <p className="text-[#B1B4BC]">
                {watchlistToast.action === 'added'
                  ? 'Saved to Watchlist'
                  : 'Removed from Watchlist'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleUndoWatchlistToast}
              className="cinema-btn px-2.5 py-1 rounded-lg bg-[#1C1F25] border border-[#333946] hover:border-[#D9B779] text-[11px] font-semibold text-[#D9B779] inline-flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Undo</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar */}
      {!isBookingSeatsRoute && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#1C1F25]/95 backdrop-blur-md border-t border-[#E2DFD7] dark:border-[#2A2F38]"
        >
          <div
            className="grid grid-cols-5 min-h-[60px]"
            style={{ height: 'calc(60px + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                (route.kind === 'tab' && route.tab === item.id) ||
                (route.kind === 'bookings' && item.id === 'my_cinema');
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`mobile-nav-${item.id}`}
                  onClick={() => pushRoute({ kind: 'tab', tab: item.id })}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-all active:scale-95 ${
                    active
                      ? 'text-[#1A1C22] dark:text-[#F3EEE5]'
                      : 'text-[#727786] dark:text-[#858B96] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-indicator"
                      aria-hidden="true"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 460, damping: 34 }
                      }
                      className="absolute top-0 left-4 right-4 h-[2.5px] rounded-b-full"
                      style={{ backgroundColor: item.accent }}
                    />
                  )}
                  <span
                    className={`relative transition-transform duration-200 ${active ? 'scale-110 -translate-y-0.5' : ''}`}
                    style={active ? { color: item.accent } : undefined}
                  >
                    <Icon className="w-4 h-4" />
                    {item.id === 'my_cinema' && savedMovies.length > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#FF6B61] text-[9px] font-mono font-bold text-white flex items-center justify-center">
                        {savedMovies.length}
                      </span>
                    )}
                  </span>
                  <span className={`text-[11px] ${active ? 'font-semibold' : 'font-medium'}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* City Picker Modal */}
      <CitySelectorModal
        open={cityPickerOpen}
        selectedCity={profile.preferredCity}
        cinemas={cinemas}
        onSelectCity={handleSelectCity}
        onClose={() => setCityPickerOpen(false)}
      />

      {/* Cinematic Search Overlay (Phase 13 — grounded in real loaded city movies) */}
      <CinematicSearchOverlay
        open={searchOverlayOpen}
        city={profile.preferredCity}
        movies={knownMoviesList}
        onClose={() => setSearchOverlayOpen(false)}
        onSelectMovie={(movie) => {
          emitParticleReformation({
            colors: sessionAccent.particleColors,
            count: 18,
          });
          handleOpenMovie(movie);
        }}
        onExploreSearch={(q) => {
          setExploreInitialQuery(q);
          pushRoute({ kind: 'tab', tab: 'discover' });
        }}
      />

      {/* Subtle Cinema Craft Trivia Footer & Session Accent Shifter */}
      {!isBookingSeatsRoute && (
        <CinemaCraftTriviaFooter
          accentTheme={sessionAccent}
          dynamicAccentEnabled={dynamicAccentEnabled}
          onCycleAccent={handleCycleAccent}
          onToggleDynamicAccent={handleToggleDynamicAccent}
        />
      )}

      {/* Discoverable 5-Tap Logo "Director's Cut" Easter Egg Modal */}
      <DirectorsCutModal
        open={directorsCutOpen}
        accentTheme={sessionAccent}
        dynamicAccentEnabled={dynamicAccentEnabled}
        onCycleAccent={handleCycleAccent}
        onToggleDynamicAccent={handleToggleDynamicAccent}
        onClose={() => setDirectorsCutOpen(false)}
      />

      {/* Global Authentication, Profile Setup & Guest Migration Modals */}
      <AuthModal
        onNavigateInternalUrl={navigateInternalUrl}
        onAuthComplete={handleAuthFlowComplete}
      />
      <ProfileCompletionModal />
      <GuestMigrationModal />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfigProvider>
      <AuthProvider>
        <CineScopeAppShell />
      </AuthProvider>
    </MotionConfigProvider>
  );
}
