import React, { useCallback, useEffect, useState } from 'react';
import { resolveApiUrl } from '../../services/apiClient';
import type { CityName } from '../../domain/types';
import type { CinemaCollagePayload, IconicFilmTile } from '../../server/cinemaCollage';
import { useAuth } from '../../context/AuthContext';
import {
  hasPersistedCitySelection,
  markAppEntryCompleted,
  resolvePostSplashPhase,
} from '../../utils/onboardingFlow';
import { CinematicSplash } from './CinematicSplash';
import { CinematicSignInEntry } from './CinematicSignInEntry';
import { CinematicCitySelection } from './CinematicCitySelection';
import { CityArrivalTransition } from './CityArrivalTransition';

export type AppEntryMode = 'splash_to_auth_city' | 'splash_to_city' | 'returning_splash';

interface CinematicAppEntryProps {
  /**
   * - 'splash_to_auth_city': Splash (Collage A) -> Sign-In/Sign-Up/Guest (Collage B) -> City Selection -> City Arrival -> App
   * - 'splash_to_city': Short Splash -> City Selection -> City Arrival -> App
   * - 'returning_splash': Brief non-blocking Splash -> Existing App directly (only when city is already confirmed)
   */
  mode: AppEntryMode;
  initialCity: CityName;
  authResolved: boolean;
  isAuthenticated: boolean;
  onEnterApp: (chosenCity?: CityName) => void;
}

const COLLAGE_SESSION_CACHE_KEY = 'cinescope_cinema_collage_cache_v1';

function preloadCollageArtwork(payload: CinemaCollagePayload): Promise<void> {
  const urls = Array.from(new Set(
    [...payload.splash, ...payload.signin]
      .flatMap((tile) => [tile.posterUrl, tile.backdropUrl])
      .filter((url) => url.startsWith('https://')),
  ));
  if (!urls.length) return Promise.resolve();

  const loaded = Promise.all(urls.map((url) => new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = url;
  }))).then(() => undefined);

  // Wait only for genuine artwork requests, and let onboarding continue after
  // this bound even if the provider image host is slow or unavailable.
  return Promise.race([
    loaded,
    new Promise<void>((resolve) => window.setTimeout(resolve, 1_500)),
  ]);
}

function readCachedCollage(): CinemaCollagePayload | null {
  try {
    const raw = sessionStorage.getItem(COLLAGE_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CinemaCollagePayload;
    if (Array.isArray(parsed.splash) && Array.isArray(parsed.signin)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export const CinematicAppEntry: React.FC<CinematicAppEntryProps> = ({
  mode,
  initialCity,
  authResolved,
  isAuthenticated,
  onEnterApp,
}) => {
  const { authModalOpen, profileCompletionOpen } = useAuth();
  const cached = readCachedCollage();
  const [phase, setPhase] = useState<'splash' | 'signin' | 'city' | 'arrival'>('splash');
  const [splashTiles, setSplashTiles] = useState<IconicFilmTile[]>(() => cached?.splash ?? []);
  const [signinTiles, setSigninTiles] = useState<IconicFilmTile[]>(() => cached?.signin ?? []);
  const [collageLoaded, setCollageLoaded] = useState<boolean>(() => Boolean(cached));
  const [confirmedCity, setConfirmedCity] = useState<CityName>(initialCity);

  // Fetch both distinct all-time iconic cinema collage sets once on launch
  useEffect(() => {
    let active = true;
    let collageUrl: string;
    try {
      collageUrl = resolveApiUrl(`/api/onboarding/cinema-collage?city=${encodeURIComponent(initialCity)}`);
    } catch {
      // A packaged offline build can still use the local splash treatment and
      // continue onboarding; missing backend configuration must not crash React.
      setCollageLoaded(true);
      return () => {
        active = false;
      };
    }

    fetch(collageUrl)
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: CinemaCollagePayload | null) => {
        if (!active || !data) return;
        if (Array.isArray(data.splash)) setSplashTiles(data.splash);
        if (Array.isArray(data.signin)) setSigninTiles(data.signin);
        try {
          sessionStorage.setItem(COLLAGE_SESSION_CACHE_KEY, JSON.stringify(data));
        } catch {
          // ignore storage quota errors
        }
        await preloadCollageArtwork(data);
      })
      .catch(() => {
        // Non-blocking fallback
      })
      .finally(() => {
        if (active) setCollageLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // When a user signs in or finishes account creation inside AuthModal, advance
  // straight into City Selection once the modal closes (never skipping City Selection).
  useEffect(() => {
    if (isAuthenticated && !authModalOpen && !profileCompletionOpen && phase === 'signin') {
      markAppEntryCompleted();
      setPhase('city');
    }
  }, [isAuthenticated, authModalOpen, profileCompletionOpen, phase]);

  const handleSplashComplete = useCallback(() => {
    const next = resolvePostSplashPhase({
      mode,
      isAuthenticated,
      hasSelectedCity: hasPersistedCitySelection(),
    });
    if (next === 'enter_app') {
      onEnterApp();
      return;
    }
    setPhase(next);
  }, [mode, isAuthenticated, onEnterApp]);

  const handleProceedToCity = useCallback(() => {
    markAppEntryCompleted();
    setPhase('city');
  }, []);

  const handleConfirmCity = useCallback((city: CityName) => {
    setConfirmedCity(city);
    setPhase('arrival');
  }, []);

  const handleArrivalComplete = useCallback(() => {
    onEnterApp(confirmedCity);
  }, [confirmedCity, onEnterApp]);

  if (phase === 'splash') {
    return (
      <CinematicSplash
        key="entry-splash"
        mode={mode === 'returning_splash' ? 'returning' : 'first_time'}
        tiles={splashTiles}
        ready={authResolved && collageLoaded}
        authResolved={authResolved}
        collageLoaded={collageLoaded}
        onComplete={handleSplashComplete}
      />
    );
  }

  if (phase === 'signin') {
    return (
      <CinematicSignInEntry
        key="entry-signin"
        tiles={signinTiles}
        onContinueAsGuest={handleProceedToCity}
        onAuthenticated={handleProceedToCity}
      />
    );
  }

  if (phase === 'city') {
    return (
      <CinematicCitySelection
        key="entry-city"
        initialCity={initialCity}
        onConfirmCity={handleConfirmCity}
      />
    );
  }

  return (
    <CityArrivalTransition
      key={`entry-arrival-${confirmedCity}`}
      city={confirmedCity}
      onComplete={handleArrivalComplete}
    />
  );
};
