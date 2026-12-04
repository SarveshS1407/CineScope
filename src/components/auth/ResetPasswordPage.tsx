import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from 'lucide-react';
import { confirmPasswordReset, validateResetToken } from '../../services/authApi';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy';
import { CineScopeLogo } from '../common/CineScopeLogo';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

interface ResetPasswordPageProps {
  token: string;
  onSuccessOpenSignIn: () => void;
  onRequestNewReset: () => void;
  onReturnHome: () => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({
  token,
  onSuccessOpenSignIn,
  onRequestNewReset,
  onReturnHome,
}) => {
  const [tokenState, setTokenState] = useState<'loading' | 'valid' | 'invalid' | 'done'>('loading');
  const [tokenMessage, setTokenMessage] = useState('Validating your reset link…');
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!token) {
      setTokenState('invalid');
      setTokenMessage('Reset token is missing from this link.');
      return;
    }

    validateResetToken(token)
      .then((res) => {
        if (!active) return;
        if (res.valid) {
          setTokenState('valid');
          setMaskedEmail(res.maskedEmail ?? null);
        } else {
          setTokenState('invalid');
          setTokenMessage(res.message);
        }
      })
      .catch(() => {
        if (!active) return;
        setTokenState('invalid');
        setTokenMessage('Could not validate this reset link. Please request a new one.');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isAcceptable) {
      setError(`Choose a stronger password (${strength.label}). ${strength.guidance[0] || ''}`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await confirmPasswordReset({ token, newPassword });
      setTokenState('done');
      setTokenMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset your password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="reset-password-page"
      className="max-w-md mx-auto my-12 rounded-3xl bg-white dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] shadow-2xl overflow-hidden"
    >
      <div className="h-1 bg-gradient-to-r from-[#FF6B61] via-[#D9B779] to-[#71B8A4]" />
      <div className="p-7 sm:p-8 space-y-5">
        <CineScopeLogo size="sm" variant="horizontal" />

        {tokenState === 'loading' && (
          <div className="py-8 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#D9B779] animate-spin mx-auto" aria-hidden="true" />
            <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC]">{tokenMessage}</p>
          </div>
        )}

        {tokenState === 'invalid' && (
          <div className="space-y-4 text-center py-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FF6B61]/15 text-[#FF6B61] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
              Reset Link Unavailable
            </h1>
            <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC]">{tokenMessage}</p>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              <button
                type="button"
                onClick={onRequestNewReset}
                className="cinema-btn min-h-[42px] px-4 rounded-xl bg-[#D9B779] text-[#15171C] text-xs font-semibold"
              >
                Request New Reset Link
              </button>
              <button
                type="button"
                onClick={onReturnHome}
                className="min-h-[42px] px-4 rounded-xl border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
              >
                Back to Home
              </button>
            </div>
          </div>
        )}

        {tokenState === 'valid' && (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                Choose a new password
              </h1>
              <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] mt-1">
                {maskedEmail
                  ? `Resetting password for ${maskedEmail}. Existing sessions will be signed out.`
                  : 'Create a strong new password for your CineScope account.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-[#FF6B61]/12 border border-[#FF6B61]/40 px-3.5 py-2.5 text-xs text-[#B42D24] dark:text-[#FFA29B]"
              >
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="reset-new-password"
                className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
              >
                New password
              </label>
              <div className="relative">
                <input
                  id="reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  data-testid="reset-new-password"
                  placeholder="Enter new password"
                  className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#D9B779] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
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
              <PasswordStrengthMeter password={newPassword} />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reset-confirm-password"
                className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]"
              >
                Confirm new password
              </label>
              <input
                id="reset-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                data-testid="reset-confirm-password"
                placeholder="Re-enter new password"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] focus:border-[#D9B779] focus:outline-none text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              data-testid="reset-password-submit"
              className="cinema-btn w-full min-h-[46px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{submitting ? 'Updating password…' : 'Update Password'}</span>
            </button>
          </form>
        )}

        {tokenState === 'done' && (
          <div className="space-y-4 text-center py-3" data-testid="reset-password-success">
            <div className="w-12 h-12 rounded-2xl bg-[#71B8A4]/18 text-[#71B8A4] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
              Password Updated
            </h1>
            <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC]">{tokenMessage}</p>
            <button
              type="button"
              data-testid="reset-success-signin-btn"
              onClick={onSuccessOpenSignIn}
              className="cinema-btn w-full min-h-[44px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-sm font-semibold"
            >
              Sign In with New Password
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
