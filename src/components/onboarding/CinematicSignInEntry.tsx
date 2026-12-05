import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
} from 'lucide-react';
import type { IconicFilmTile } from '../../server/cinemaCollage';
import { useAuth } from '../../context/AuthContext';
import { AuthApiError } from '../../services/authApi';
import { isValidEmail } from '../../utils/passwordPolicy';
import { CineScopeLogo } from '../common/CineScopeLogo';
import { ClassicFilmArtwork, SIGNIN_CLASSIC_ARTWORK } from './ClassicFilmArtwork';

interface CinematicSignInEntryProps {
  tiles: IconicFilmTile[];
  onContinueAsGuest: () => void;
  onAuthenticated: () => void;
}

/**
 * Collage Set B — Sign-In Screen (COMPLETELY DIFFERENT composition & films from Splash):
 * - Large crossfading iconic cinema backdrop still filling the canvas
 * - Staggered overlapping poster & frame fragments arranged artistically around the stage
 * - Restrained ambient spotlight & pointer parallax on desktop (touch-friendly on mobile)
 */
const DESKTOP_PERIPHERY_FRAMES: Array<{
  className: string;
  rotate: number;
  depth: number;
  useBackdrop?: boolean;
}> = [
  // Left editorial column cluster
  { className: 'left-[3%] top-[7%] w-[14%] aspect-[2/3]', rotate: -3.5, depth: 10 },
  { className: 'left-[18.5%] top-[12%] w-[16.5%] aspect-[16/10]', rotate: 2, depth: 7, useBackdrop: true },
  { className: 'left-[5%] top-[43%] w-[17%] aspect-[16/10]', rotate: 2.5, depth: 8, useBackdrop: true },
  { className: 'left-[23%] top-[40%] w-[12.5%] aspect-[2/3]', rotate: -2.2, depth: 12 },
  { className: 'left-[3.5%] bottom-[5%] w-[13%] aspect-[2/3]', rotate: 3, depth: 9 },
  { className: 'left-[19%] bottom-[6%] w-[17.5%] aspect-[16/9]', rotate: -1.8, depth: 6, useBackdrop: true },
  // Right subtle edge framing around the translucent sign-in card
  { className: 'right-[3%] top-[6%] w-[12%] aspect-[2/3]', rotate: 3.5, depth: 8 },
  { className: 'right-[2.5%] bottom-[6%] w-[13%] aspect-[2/3]', rotate: -3, depth: 10 },
];

export const CinematicSignInEntry: React.FC<CinematicSignInEntryProps> = ({
  tiles,
  onContinueAsGuest,
  onAuthenticated,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { signIn, openAuthModal, googleOAuthConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [heroIndex, setHeroIndex] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const validTiles = tiles.filter((t) => !failedImages[t.id]);
  const backdropCandidates = validTiles.filter((t) => Boolean(t.backdropUrl));
  const activeHero =
    backdropCandidates.length > 0
      ? backdropCandidates[heroIndex % backdropCandidates.length]
      : null;

  // Calm crossfade across iconic widescreen cinema stills from Collage Set B
  useEffect(() => {
    if (prefersReducedMotion || backdropCandidates.length <= 1) return;
    const id = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % backdropCandidates.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, backdropCandidates.length]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse') return;
    const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
    const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    setParallax({ x: nx, y: ny });
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn({
        email: trimmedEmail,
        password,
        rememberMe: true,
      });
      onAuthenticated();
    } catch (err) {
      if (err instanceof AuthApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const mobileStripEntries = Array.from({ length: 3 }, (_, idx) => ({
    tile: validTiles.length ? validTiles[idx % validTiles.length] : undefined,
    fallback: SIGNIN_CLASSIC_ARTWORK[idx],
  }));

  return (
    <motion.section
      data-testid="cinescope-signin-entry"
      data-collage-set="signin"
      aria-label="Sign in to CineScope"
      onPointerMove={handlePointerMove}
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.12 : 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-40 bg-[#0B0C10] text-[#F5F1E9] overflow-y-auto overflow-x-clip"
    >
      {/* Layer 1: Large crossfading iconic cinema backdrop still (Collage Set B) */}
      <div
        aria-hidden="true"
        data-testid="signin-collage-layer"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <AnimatePresence mode="wait">
          {activeHero ? (
            <motion.img
              key={`signin-hero-${activeHero.id}`}
              src={activeHero.backdropUrl}
              alt=""
              data-collage-film={activeHero.title}
              data-collage-industry={activeHero.industry}
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [activeHero.id]: true }))
              }
              initial={prefersReducedMotion ? { opacity: 0.52 } : { opacity: 0, scale: 1.07 }}
              animate={{
                opacity: 0.56,
                scale: 1.02,
                x: prefersReducedMotion ? 0 : parallax.x * -14,
                y: prefersReducedMotion ? 0 : parallax.y * -10,
              }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1 }}
              transition={{ duration: prefersReducedMotion ? 0.12 : 1.15, ease: [0.22, 1, 0.36, 1] }}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background:
                  'radial-gradient(ellipse 75% 60% at 35% 30%, rgba(116,59,70,0.32) 0%, #17191E 50%, #0B0C10 100%)',
              }}
            />
          )}
        </AnimatePresence>

        {/* Desktop Layer 2: Artistic overlapping poster & widescreen still fragments */}
        <div className="hidden lg:block absolute inset-0">
          {DESKTOP_PERIPHERY_FRAMES.map((frame, idx) => {
            const tile = validTiles[(idx + 1) % Math.max(1, validTiles.length)];
            const fallback = SIGNIN_CLASSIC_ARTWORK[idx];
            return (
              <motion.div
                key={`signin-frag-${tile?.id ?? fallback.title}-${idx}`}
                data-collage-film={tile?.title ?? fallback.title}
                data-collage-industry={tile?.industry ?? fallback.industry}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0.92, rotate: frame.rotate }
                    : { opacity: 0, y: 18, rotate: frame.rotate }
                }
                animate={{
                  opacity: 0.94,
                  y: prefersReducedMotion ? 0 : parallax.y * frame.depth,
                  x: prefersReducedMotion ? 0 : parallax.x * frame.depth,
                  rotate: frame.rotate,
                }}
                transition={{
                  opacity: { duration: 0.85, delay: 0.08 + idx * 0.05 },
                  x: { type: 'spring', stiffness: 70, damping: 22 },
                  y: { type: 'spring', stiffness: 70, damping: 22 },
                }}
                className={`absolute rounded-2xl overflow-hidden border border-white/18 bg-[#17191E] shadow-[0_24px_60px_-18px_rgba(0,0,0,0.88)] ${frame.className}`}
              >
                {tile ? (
                  <>
                    <img
                      src={frame.useBackdrop ? tile.backdropUrl : tile.posterUrl}
                      alt={tile.year ? `${tile.title} (${tile.year})` : tile.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [tile.id]: true }))}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C10]/32 via-transparent to-white/6" />
                  </>
                ) : (
                  <ClassicFilmArtwork film={fallback} index={idx + 5} />
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Balanced dark cinema vignette — lets iconic films glow vibrantly on the left while ensuring effortless form readability */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(115deg, rgba(11,12,16,0.28) 0%, rgba(11,12,16,0.52) 48%, rgba(11,12,16,0.84) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 72% 48%, rgba(216,181,109,0.11) 0%, rgba(116,59,70,0.12) 34%, transparent 66%)',
          }}
        />
      </div>

      {/* Main Responsive Stage */}
      <div className="relative z-10 min-h-screen w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-10 flex flex-col justify-center lg:grid lg:grid-cols-12 lg:items-center gap-4 lg:gap-10">
        {/* Mobile-first Composed Iconic Poster Strip (deliberately framed, never randomly cropped) */}
        {mobileStripEntries.length > 0 && (
          <div
            aria-hidden="true"
            className="lg:hidden w-full max-w-md mx-auto pt-1 flex items-center justify-center gap-2.5"
          >
            {mobileStripEntries.map(({ tile, fallback }, idx) => {
              const elevated = idx === 1;
              const side = !elevated;
              const title = tile?.title ?? fallback.title;
              return (
                <motion.div
                  key={`mobile-strip-${tile?.id ?? fallback.title}`}
                  data-collage-film={title}
                  data-collage-industry={tile?.industry ?? fallback.industry}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
                  animate={{ opacity: elevated ? 1 : side ? 0.92 : 0.72, y: elevated ? -4 : 0 }}
                  transition={{ duration: 0.45, delay: idx * 0.04 }}
                  className={`rounded-xl overflow-hidden border border-white/20 bg-[#17191E] shadow-xl shrink-0 ${
                    elevated
                    ? 'w-[74px] aspect-[2/3] ring-1 ring-[#D8B56D]/55'
                      : side
                        ? 'w-[62px] aspect-[2/3]'
                        : 'w-[62px] aspect-[2/3]'
                  }`}
                >
                  {tile ? (
                    <img
                      src={tile.posterUrl}
                      alt={tile.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [tile.id]: true }))}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ClassicFilmArtwork film={fallback} index={idx} compact />
                  )}
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Desktop Left Breathing Column — unobstructed showcase of Collage Set B */}
        <div className="hidden lg:block lg:col-span-6 min-h-[540px] pointer-events-none" aria-hidden="true" />

        {/* Right / Centered Minimal Translucent Sign-In Panel */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.46, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6 w-full max-w-[430px] mx-auto lg:ml-auto lg:mr-0"
        >
          <div className="rounded-3xl bg-[#12141B]/86 backdrop-blur-xl border border-white/15 p-5 sm:p-8 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.92)]">
            {/* Branding & Header */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-left mb-4 sm:mb-6">
              <CineScopeLogo size="sm" variant="horizontal" tone="dark" />
              <h1
                className="mt-3 sm:mt-5 text-xl sm:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F1E9] leading-tight"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Welcome to CineScope
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#B5BBC6] leading-relaxed">
                Discover cinema. Find your next favourite film.
              </p>
            </div>

            {/* Real Inline Email Sign-In Form */}
            <form onSubmit={handleSignInSubmit} className="space-y-3" noValidate>
              {error && (
                <div
                  role="alert"
                  data-testid="signin-entry-error"
                  className="rounded-xl bg-[#743B46]/35 border border-[#F16B61]/45 px-3.5 py-2.5 text-xs text-[#F5F1E9] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-[#F16B61] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="cinescope-entry-email"
                  className="block text-xs font-medium text-[#D2D6DE] mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="cinescope-entry-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  data-testid="signin-entry-email"
                  className="w-full min-h-[42px] rounded-xl bg-[#0B0C10]/80 border border-white/14 px-3.5 text-sm text-[#F5F1E9] placeholder:text-[#7E8594] focus:outline-none focus:border-[#F16B61] focus:ring-2 focus:ring-[#F16B61]/20 transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="cinescope-entry-password"
                    className="block text-xs font-medium text-[#D2D6DE]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    data-testid="signin-entry-forgot-btn"
                    onClick={() => openAuthModal({ mode: 'forgot' })}
                    className="text-xs font-medium text-[#D8B56D] hover:text-[#E8C985] transition-colors py-0.5"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="cinescope-entry-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    data-testid="signin-entry-password"
                    className="w-full min-h-[42px] rounded-xl bg-[#0B0C10]/80 border border-white/14 pl-3.5 pr-11 text-sm text-[#F5F1E9] placeholder:text-[#7E8594] focus:outline-none focus:border-[#F16B61] focus:ring-2 focus:ring-[#F16B61]/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-[#9DA3AD] hover:text-[#F5F1E9] transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="signin-entry-submit-btn"
                className="cinema-btn cinema-cta-sweep w-full min-h-[44px] px-5 rounded-xl bg-[#F16B61] hover:bg-[#E05A50] disabled:opacity-60 text-[#0B0C10] text-sm font-bold flex items-center justify-center gap-2 shadow-[0_12px_30px_-12px_rgba(241,107,97,0.55)] transition-all active:scale-[0.99]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            {/* Keep Google visible when unavailable so setup limitations are clear. */}
            <div className="mt-2 space-y-2">
              <button
                type="button"
                data-testid="signin-entry-create-account-btn"
                onClick={() => openAuthModal({ mode: 'signup' })}
                className="cinema-btn w-full min-h-[42px] px-5 rounded-xl bg-[#1D2028]/90 hover:bg-[#262A34] border border-white/12 hover:border-[#D8B56D]/55 text-[#F5F1E9] text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
              >
                <UserPlus className="w-4 h-4 text-[#D8B56D]" aria-hidden="true" />
                <span>Create account</span>
              </button>

              <button
                type="button"
                data-testid="signin-entry-google-btn"
                disabled={!googleOAuthConfigured}
                aria-disabled={!googleOAuthConfigured}
                onClick={() => openAuthModal({ mode: 'signin' })}
                className="cinema-btn w-full min-h-[42px] px-5 rounded-xl bg-[#F5F1E9] hover:bg-white disabled:bg-[#242730] disabled:text-[#858B96] disabled:cursor-not-allowed text-[#0B0C10] text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
              >
                <span>Continue with Google</span>
              </button>
              {!googleOAuthConfigured && (
                <p role="note" className="text-center text-[10px] leading-snug text-[#9DA3AD]">
                  Google sign-in needs owner setup.
                </p>
              )}
            </div>

            {/* Subtle Divider */}
            <div className="relative my-3 flex items-center">
              <div className="flex-1 border-t border-white/10" />
              <span className="px-3 text-[11px] uppercase tracking-[0.14em] text-[#9DA3AD]">
                or
              </span>
              <div className="flex-1 border-t border-white/10" />
            </div>

            {/* Prominent, Always-Visible Continue as Guest */}
            <button
              type="button"
              data-testid="signin-entry-guest-btn"
              onClick={onContinueAsGuest}
              className="cinema-btn w-full min-h-[44px] px-5 rounded-xl bg-transparent hover:bg-white/6 border border-[#D8B56D]/50 hover:border-[#D8B56D] text-[#F5F1E9] text-sm font-semibold flex items-center justify-between gap-2 transition-all active:scale-[0.99]"
            >
              <span className="inline-flex items-center gap-2.5">
                <Compass className="w-4 h-4 text-[#D8B56D]" aria-hidden="true" />
                <span>Continue as Guest</span>
              </span>
              <ArrowRight className="w-4 h-4 text-[#D8B56D]" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      </div>
    </motion.section>
  );
};
