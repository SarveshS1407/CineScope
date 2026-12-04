import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { EmailDeliveryInfo } from '../../domain/authTypes';
import { useAuth, type AuthModalMode } from '../../context/AuthContext';
import { AuthApiError, requestPasswordReset } from '../../services/authApi';
import { evaluatePasswordStrength, isValidEmail } from '../../utils/passwordPolicy';
import { CineScopeLogo } from '../common/CineScopeLogo';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

interface AuthModalProps {
  onNavigateInternalUrl: (url: string) => void;
  onAuthComplete?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onNavigateInternalUrl,
  onAuthComplete,
}) => {
  const {
    authModalOpen,
    authModalMode,
    authModalContextMessage,
    closeAuthModal,
    setAuthModalMode,
    user,
    googleOAuthConfigured,
    lastVerificationDelivery,
    signIn,
    signUp,
    resendVerification,
    changeUnverifiedEmail,
    setProfileCompletionOpen,
  } = useAuth();

  // Shared email preserved across Sign In / Sign Up / Forgot Password transitions
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [forgotDelivery, setForgotDelivery] = useState<EmailDeliveryInfo | null>(null);

  // Verification pending controls
  const [resendCooldown, setResendCooldown] = useState(0);
  const [editingSignupEmail, setEditingSignupEmail] = useState(false);
  const [nextSignupEmail, setNextSignupEmail] = useState('');

  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authModalOpen) {
      setError(null);
      setInfoMessage(null);
      setPassword('');
      setConfirmPassword('');
      setForgotDelivery(null);
      setEditingSignupEmail(false);
    }
  }, [authModalOpen]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setError(null);
    setInfoMessage(null);
    setForgotDelivery(null);
    setPassword('');
    setConfirmPassword('');
    setAuthModalMode(nextMode);
  };

  const handleOpenPreviewActionUrl = (actionUrl: string) => {
    try {
      const parsed = new URL(actionUrl);
      const internalPath = `${parsed.pathname}${parsed.search}`;
      closeAuthModal();
      onNavigateInternalUrl(internalPath);
    } catch {
      closeAuthModal();
      onNavigateInternalUrl(actionUrl);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password, rememberMe });
      onAuthComplete?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedName = displayName.trim();
    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    const strength = evaluatePasswordStrength(password, { email, displayName: trimmedName });
    if (!strength.isAcceptable) {
      setError(`Choose a stronger password (${strength.label}). ${strength.guidance[0] || ''}`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await signUp({
        displayName: trimmedName,
        email: email.trim(),
        password,
        rememberMe,
      });
      setResendCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setInfoMessage(null);

    if (!isValidEmail(email)) {
      setError('Please enter the email address associated with your account.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setInfoMessage(res.message);
      setForgotDelivery(res.resetDelivery ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (submitting || resendCooldown > 0) return;
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      await resendVerification();
      setInfoMessage('A new verification link has been generated.');
      setResendCooldown(60);
    } catch (err) {
      if (err instanceof AuthApiError && err.retryAfterSeconds) {
        setResendCooldown(err.retryAfterSeconds);
      }
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateSignupEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (!isValidEmail(nextSignupEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      await changeUnverifiedEmail(nextSignupEmail.trim());
      setEmail(nextSignupEmail.trim());
      setEditingSignupEmail(false);
      setInfoMessage(`Updated to ${nextSignupEmail.trim()} and sent a fresh verification link.`);
      setResendCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update email address.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cinescope-auth-heading"
      data-testid="auth-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div
        ref={modalRef}
        className="relative w-full max-w-md my-auto rounded-3xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85)] overflow-hidden"
      >
        {/* Top Cinema Accent Hairline */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#FF6B61] via-[#D9B779] to-[#71B8A4]"
        />

        <div className="p-6 sm:p-7 space-y-5">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <CineScopeLogo size="sm" variant="horizontal" />
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close authentication modal"
              data-testid="auth-modal-close"
              className="w-8 h-8 rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] flex items-center justify-center text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {authModalContextMessage && authModalMode !== 'verify_pending' && (
            <div className="rounded-xl bg-[#D9B779]/12 border border-[#D9B779]/35 px-3.5 py-2.5 text-xs text-[#6B5020] dark:text-[#EED39C]">
              {authModalContextMessage}
            </div>
          )}

          {/* Mode Tabs (Sign In / Create Account) */}
          {(authModalMode === 'signin' || authModalMode === 'signup') && (
            <div
              className="grid grid-cols-2 p-1 rounded-xl bg-[#EAE6DC] dark:bg-[#15171C] border border-[#E2DFD7] dark:border-[#2A2F38]"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authModalMode === 'signin'}
                data-testid="auth-tab-signin"
                onClick={() => switchMode('signin')}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  authModalMode === 'signin'
                    ? 'bg-white dark:bg-[#242831] text-[#1A1C22] dark:text-[#F3EEE5] shadow-xs'
                    : 'text-[#5A5E6B] dark:text-[#858B96] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authModalMode === 'signup'}
                data-testid="auth-tab-signup"
                onClick={() => switchMode('signup')}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  authModalMode === 'signup'
                    ? 'bg-white dark:bg-[#242831] text-[#1A1C22] dark:text-[#F3EEE5] shadow-xs'
                    : 'text-[#5A5E6B] dark:text-[#858B96] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              data-testid="auth-error-banner"
              className="rounded-xl bg-[#FF6B61]/12 border border-[#FF6B61]/40 px-3.5 py-2.5 text-xs text-[#B42D24] dark:text-[#FFA29B] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Info Banner */}
          {infoMessage && (
            <div
              role="status"
              data-testid="auth-info-banner"
              className="rounded-xl bg-[#71B8A4]/14 border border-[#71B8A4]/40 px-3.5 py-2.5 text-xs text-[#236352] dark:text-[#9FD8C8] flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{infoMessage}</span>
            </div>
          )}

          {/* ===================== SIGN IN ===================== */}
          {authModalMode === 'signin' && (
            <form onSubmit={handleSignInSubmit} className="space-y-4" noValidate>
              <div>
                <h2
                  id="cinescope-auth-heading"
                  className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Welcome back
                </h2>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] mt-1">
                  Sign in to sync your watchlist, cinema passport, bookings, and seat preferences.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-signin-email"
                  className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
                >
                  Email address
                </label>
                <input
                  id="auth-signin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  data-testid="auth-signin-email"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#FF6B61] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-signin-password"
                    className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    data-testid="auth-forgot-link"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-[#C9382F] dark:text-[#D9B779] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="auth-signin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    data-testid="auth-signin-password"
                    className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#FF6B61] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6A6E7A] dark:text-[#858B96] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#4D515E] dark:text-[#B1B4BC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded accent-[#FF6B61]"
                />
                <span>Keep me signed in on this device (30 days)</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                data-testid="auth-signin-submit"
                className="cinema-btn cinema-cta-sweep w-full min-h-[46px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
              </button>
            </form>
          )}

          {/* ===================== CREATE ACCOUNT ===================== */}
          {authModalMode === 'signup' && (
            <form onSubmit={handleSignUpSubmit} className="space-y-3.5" noValidate>
              <div>
                <h2
                  id="cinescope-auth-heading"
                  className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Create your CineScope account
                </h2>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] mt-1">
                  Save films, track your Cinema Passport, and keep preferences across sessions.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-signup-name"
                  className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
                >
                  Full name
                </label>
                <input
                  id="auth-signup-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Aarav Menon"
                  data-testid="auth-signup-name"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#FF6B61] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-signup-email"
                  className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
                >
                  Email address
                </label>
                <input
                  id="auth-signup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  data-testid="auth-signup-email"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#FF6B61] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-signup-password"
                  className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    data-testid="auth-signup-password"
                    className="w-full min-h-[42px] pl-3.5 pr-10 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#FF6B61] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6A6E7A] dark:text-[#858B96]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter
                  password={password}
                  email={email}
                  displayName={displayName}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-signup-confirm"
                  className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    id="auth-signup-confirm"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    data-testid="auth-signup-confirm"
                    className="w-full min-h-[42px] pl-3.5 pr-10 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#FF6B61] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((p) => !p)}
                    aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6A6E7A] dark:text-[#858B96]"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#4D515E] dark:text-[#B1B4BC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded accent-[#FF6B61]"
                />
                <span>Keep me signed in on this device</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                data-testid="auth-signup-submit"
                className="cinema-btn cinema-cta-sweep w-full min-h-[46px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{submitting ? 'Creating account…' : 'Create Account'}</span>
              </button>
            </form>
          )}

          {/* ===================== FORGOT PASSWORD ===================== */}
          {authModalMode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to Sign In</span>
              </button>

              <div>
                <h2
                  id="cinescope-auth-heading"
                  className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Reset your password
                </h2>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] mt-1">
                  Enter your email address and we&apos;ll prepare a single-use password reset link.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-forgot-email"
                  className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
                >
                  Email address
                </label>
                <input
                  id="auth-forgot-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  data-testid="auth-forgot-email"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#D9B779] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="auth-forgot-submit"
                className="cinema-btn w-full min-h-[46px] rounded-xl bg-[#D9B779] hover:bg-[#e3c58a] disabled:opacity-60 text-[#15171C] text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{submitting ? 'Preparing reset link…' : 'Send Reset Link'}</span>
              </button>

              {forgotDelivery?.actionUrl && (
                <div
                  data-testid="forgot-local-preview-box"
                  className="rounded-2xl bg-[#15171C] border border-[#D9B779]/40 p-3.5 space-y-2.5 text-xs"
                >
                  <p className="text-[#D9B779] font-semibold">Local Email Preview Mode</p>
                  <p className="text-[#B1B4BC] leading-relaxed">{forgotDelivery.notice}</p>
                  <button
                    type="button"
                    data-testid="forgot-open-reset-link"
                    onClick={() => handleOpenPreviewActionUrl(forgotDelivery.actionUrl!)}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-[#D9B779] text-[#15171C] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Open Password Reset Link</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </form>
          )}

          {/* ===================== VERIFICATION PENDING ===================== */}
          {authModalMode === 'verify_pending' && (
            <div className="space-y-4" data-testid="auth-verify-pending">
              <div className="w-12 h-12 rounded-2xl bg-[#71B8A4]/15 border border-[#71B8A4]/35 text-[#71B8A4] flex items-center justify-center">
                <Mail className="w-6 h-6" aria-hidden="true" />
              </div>

              <div>
                <h2
                  id="cinescope-auth-heading"
                  className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Verify your email
                </h2>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] mt-1 leading-relaxed">
                  We created your CineScope account for{' '}
                  <strong className="text-[#1A1C22] dark:text-[#F3EEE5]">
                    {user?.email || email}
                  </strong>
                  . Verify your email address using the single-use link to secure your account.
                </p>
              </div>

              {lastVerificationDelivery?.actionUrl && (
                <div
                  data-testid="verify-local-preview-box"
                  className="rounded-2xl bg-[#15171C] border border-[#71B8A4]/40 p-3.5 space-y-2.5 text-xs"
                >
                  <p className="text-[#71B8A4] font-semibold">Local Email Preview Mode</p>
                  <p className="text-[#B1B4BC] leading-relaxed">
                    {lastVerificationDelivery.notice}
                  </p>
                  <button
                    type="button"
                    data-testid="verify-open-preview-link"
                    onClick={() =>
                      handleOpenPreviewActionUrl(lastVerificationDelivery.actionUrl!)
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#71B8A4] hover:bg-[#82c5b2] text-[#15171C] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Open Verification Link</span>
                  </button>
                </div>
              )}

              {editingSignupEmail ? (
                <form onSubmit={handleUpdateSignupEmail} className="space-y-2.5">
                  <input
                    type="email"
                    required
                    value={nextSignupEmail}
                    onChange={(e) => setNextSignupEmail(e.target.value)}
                    placeholder="Enter corrected email address"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-xs text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 min-h-[38px] rounded-xl bg-[#FF6B61] text-white text-xs font-semibold"
                    >
                      Save &amp; Resend
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSignupEmail(false)}
                      className="min-h-[38px] px-3 rounded-xl border border-[#DDD9CE] dark:border-[#333946] text-xs text-[#4D515E] dark:text-[#B1B4BC]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting || resendCooldown > 0}
                    data-testid="verify-resend-btn"
                    onClick={handleResendVerification}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#242831] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] disabled:opacity-55 inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : 'Resend Verification'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNextSignupEmail(user?.email || email);
                      setEditingSignupEmail(true);
                    }}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#C9382F] dark:text-[#D9B779] hover:underline"
                  >
                    Change email
                  </button>
                </div>
              )}

              <div className="pt-2 border-t border-[#E2DFD7] dark:border-[#2A2F38] flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="verify-continue-setup-btn"
                  onClick={() => {
                    closeAuthModal();
                    setProfileCompletionOpen(true);
                  }}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold"
                >
                  Customize Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeAuthModal();
                    onAuthComplete?.();
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#242831] border border-[#DDD9CE] dark:border-[#333946] text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]"
                >
                  Browse for now
                </button>
              </div>
            </div>
          )}

          {/* Footer: Honest Google OAuth status + Guest Continuation */}
          {(authModalMode === 'signin' || authModalMode === 'signup') && (
            <div className="pt-3 border-t border-[#E2DFD7] dark:border-[#2A2F38] space-y-3">
              {!googleOAuthConfigured && (
                <p
                  data-testid="google-oauth-status-note"
                  className="text-[11px] text-[#6A6E7A] dark:text-[#858B96] text-center"
                >
                  Google Sign-In is unavailable until{' '}
                  <code className="font-mono text-[10px]">GOOGLE_CLIENT_ID</code> is configured on
                  the server.
                </p>
              )}

              <button
                type="button"
                data-testid="auth-continue-guest-btn"
                onClick={closeAuthModal}
                className="w-full min-h-[40px] rounded-xl bg-transparent hover:bg-black/5 dark:hover:bg-white/5 border border-[#DDD9CE] dark:border-[#333946] text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]"
              >
                Continue browsing as Guest
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
