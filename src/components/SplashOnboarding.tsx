import React, { useState } from 'react';
import { ArrowRight, Check, Mail, User, X } from 'lucide-react';
import { CineScopeLogo, PosterImage } from './common/CineScopeLogo';
import { ASSETS } from '../data/catalog';

interface SplashOnboardingProps {
  onCompleteAsGuest: () => void;
  onCompleteSignIn: (name: string, email: string) => void;
  onClose?: () => void;
  isModal?: boolean;
  artworkUrl?: string | null;
  currentName?: string;
  currentEmail?: string;
}

export const SplashOnboarding: React.FC<SplashOnboardingProps> = ({
  onCompleteAsGuest,
  onCompleteSignIn,
  onClose,
  isModal = false,
  artworkUrl,
  currentName = '',
  currentEmail = '',
}) => {
  const [name, setName] = useState(currentName === 'Guest Moviegoer' ? '' : currentName);
  const [email, setEmail] = useState(currentEmail);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !email.includes('@')) {
      setFormError('Enter your name and a valid email address to continue.');
      return;
    }
    setFormError(null);
    onCompleteSignIn(name.trim(), email.trim());
  };

  const content = (
    <div
      data-testid="welcome-signin-view"
      data-trail-zone="disabled"
      className={`w-full bg-white dark:bg-[#242831] text-[#1A1C22] dark:text-[#F3EEE5] grid grid-cols-1 lg:grid-cols-2 overflow-hidden ${
        isModal
          ? 'max-w-4xl rounded-3xl border border-[#E6E3DC] dark:border-[#333946] shadow-2xl cinema-modal-enter max-h-[92vh]'
          : 'min-h-screen'
      }`}
    >
      {/* Left Cinema Midnight Visual Panel */}
      <div className="relative min-h-[220px] lg:min-h-[520px] overflow-hidden flex flex-col justify-between p-6 sm:p-10 bg-[#15171C] text-[#F3EEE5]">
        <PosterImage
          src={artworkUrl || ASSETS.heroAuditorium}
          alt="CineScope Cinema Auditorium"
          title="CineScope Cinema"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#15171C]/92 via-[#242831]/65 to-[#15171C]/92"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#FF6B61] via-[#D9B779] to-[#71B8A4]"
        />

        <div className="relative z-10">
          <CineScopeLogo size="md" variant="horizontal" tone="dark" />
        </div>

        <div className="relative z-10 max-w-md mt-8 lg:mt-0 space-y-3">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3EEE5] leading-snug">
            Your films, your venues, and your seat perspective.
          </h1>
          <p className="text-sm text-[#B1B4BC] leading-relaxed">
            Sign in to save your watchlist, track your Cinema Passport, and coordinate Squad rooms —
            or continue directly as a guest.
          </p>
          <div className="pt-2 space-y-1.5 text-xs text-[#F3EEE5]/90">
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#D9B779] shrink-0" aria-hidden="true" />
              <span>Live showtimes with synchronized 2D and 3D seat views</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#71B8A4] shrink-0" aria-hidden="true" />
              <span>Personal Cinema Passport and saved city preference</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In & Guest Access Panel */}
      <div className="relative flex flex-col justify-center p-6 sm:p-10 bg-white dark:bg-[#242831] border-t lg:border-t-0 lg:border-l border-[#E6E3DC] dark:border-[#333946] overflow-y-auto">
        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="absolute top-4 right-4 min-h-[36px] min-w-[36px] rounded-xl hover:bg-[#F6F4EF] dark:hover:bg-[#2A2F38] flex items-center justify-center text-[#555A68] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="w-full max-w-sm mx-auto space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
              Sign in
            </h2>
            <p className="text-xs text-[#555A68] dark:text-[#B1B4BC]">
              Enter your details to personalise CineScope, or continue immediately as a guest.
            </p>
          </div>

          <form onSubmit={handleSignInSubmit} className="space-y-4">
            {formError && (
              <p
                role="alert"
                className="text-xs font-medium text-[#B83A32] dark:text-[#E87878] bg-[#E87878]/12 border border-[#E87878]/40 rounded-xl px-3.5 py-2.5"
              >
                {formError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="cinescope-signin-name"
                  className="block text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] mb-1.5"
                >
                  Full name
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-[#858B96] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="cinescope-signin-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="w-full min-h-[42px] rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] pl-10 pr-3.5 text-sm text-[#1A1C22] dark:text-[#F3EEE5] placeholder:text-[#858B96] focus:outline-none focus:border-[#FF6B61] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cinescope-signin-email"
                  className="block text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] mb-1.5"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#858B96] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="cinescope-signin-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav@example.com"
                    className="w-full min-h-[42px] rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] pl-10 pr-3.5 text-sm text-[#1A1C22] dark:text-[#F3EEE5] placeholder:text-[#858B96] focus:outline-none focus:border-[#FF6B61] transition-colors"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              data-testid="welcome-signin-submit"
              className="cinema-btn cinema-cta-sweep w-full min-h-[44px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-[#FFFFFF] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_10px_24px_-12px_rgba(255,107,97,0.7)]"
            >
              <span>Sign in and continue</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-[#E6E3DC] dark:border-[#333946]" />
            <span className="px-3 text-xs text-[#858B96]">or</span>
            <div className="flex-1 border-t border-[#E6E3DC] dark:border-[#333946]" />
          </div>

          <button
            type="button"
            onClick={onCompleteAsGuest}
            data-testid="welcome-continue-guest"
            className="cinema-btn w-full min-h-[44px] rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] hover:border-[#FF6B61] border border-[#E6E3DC] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Continue as guest</span>
            <ArrowRight className="w-4 h-4 text-[#D9B779]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        data-trail-zone="disabled"
        className="fixed inset-0 z-50 bg-[#15171C]/78 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label="Sign in to CineScope"
      >
        {content}
      </div>
    );
  }

  return content;
};
