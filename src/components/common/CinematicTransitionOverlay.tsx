import React from 'react';
import { CineScopeLogo } from './CineScopeLogo';

interface CinematicTransitionOverlayProps {
  /** Verified poster/backdrop URL of the movie being opened — NEVER pass previous or fabricated artwork */
  artworkUrl?: string | null;
  movieTitle?: string | null;
  caption?: string;
  fullscreen?: boolean;
}

/**
 * Branded CineScope movie-navigation and loading transition.
 * Renders a dark cinema backdrop with subtle film grain, optional blurred artwork
 * of the selected movie (only when verified and available), a film-frame loading bar,
 * and the active CineScope brand identity.
 */
export const CinematicTransitionOverlay: React.FC<CinematicTransitionOverlayProps> = ({
  artworkUrl,
  movieTitle,
  caption = 'Preparing your movie experience…',
  fullscreen = false,
}) => {
  const safeArt =
    typeof artworkUrl === 'string' &&
    artworkUrl.trim().length > 0 &&
    (artworkUrl.startsWith('http') || artworkUrl.startsWith('/'))
      ? artworkUrl
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="cinescope-transition-overlay"
      className={`${
        fullscreen
          ? 'fixed inset-0 z-50'
          : 'relative rounded-3xl min-h-[340px] border border-[#826747]/35'
      } overflow-hidden bg-[#0B0A09] text-[#F1E9DC] flex flex-col items-center justify-center px-6 py-16 cinema-spotlight cinema-film-grain`}
    >
      {/* Blurred selected movie artwork ONLY when verified & available */}
      {safeArt && (
        <img
          src={safeArt}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-25 blur-2xl scale-110 pointer-events-none select-none"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0B0A09]/70 via-[#0B0A09]/80 to-[#0B0A09]/95 pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center text-center max-w-md space-y-5 cinema-frame-enter">
        <CineScopeLogo size="md" tone="dark" animated />

        {/* Subtle Film-Frame Sprocket Loading Bar */}
        <div className="w-56 space-y-1.5" aria-hidden="true">
          <div className="flex justify-between px-1 opacity-45">
            {Array.from({ length: 8 }).map((_, idx) => (
              <span key={idx} className="w-2.5 h-1 rounded-[1px] bg-[#C6A36A]/65" />
            ))}
          </div>
          <div className="relative h-1 w-full rounded-full bg-[#211E1A] overflow-hidden border border-[#826747]/35">
            <div className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-gradient-to-r from-[#922E3A] via-[#C6A36A] to-[#E0C99D] cinema-sprocket-runner" />
          </div>
          <div className="flex justify-between px-1 opacity-45">
            {Array.from({ length: 8 }).map((_, idx) => (
              <span key={idx} className="w-2.5 h-1 rounded-[1px] bg-[#C6A36A]/65" />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <p className="font-display text-lg sm:text-xl text-[#F1E9DC] tracking-wide">
            {caption}
          </p>
          {movieTitle && (
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#C6A36A]">
              {movieTitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
