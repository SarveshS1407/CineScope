import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Clock, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { confirmAccountEmailChange, verifyEmailWithToken } from '../../services/authApi';
import { CineScopeLogo } from '../common/CineScopeLogo';

interface EmailVerificationPageProps {
  mode: 'verify_email' | 'confirm_email_change';
  token: string;
  onReturnHome: () => void;
  onOpenProfileSettings: () => void;
}

export const EmailVerificationPage: React.FC<EmailVerificationPageProps> = ({
  mode,
  token,
  onReturnHome,
  onOpenProfileSettings,
}) => {
  const { isAuthenticated, applyVerifiedUser, resendVerification, setProfileCompletionOpen } =
    useAuth();
  const [state, setState] = useState<
    'loading' | 'verified' | 'already_verified' | 'expired' | 'invalid'
  >('loading');
  const [message, setMessage] = useState('Validating your verification token…');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const ranRef = useRef<string | null>(null);

  useEffect(() => {
    const key = `${mode}:${token}`;
    if (ranRef.current === key) return;
    ranRef.current = key;

    if (!token) {
      setState('invalid');
      setMessage('Verification token is missing from the link.');
      return;
    }

    const run = async () => {
      try {
        if (mode === 'confirm_email_change') {
          const res = await confirmAccountEmailChange(token);
          if (res.status === 'confirmed') {
            if (res.user) applyVerifiedUser(res.user);
            setState('verified');
            setMessage(res.message);
          } else if (res.status === 'expired') {
            setState('expired');
            setMessage(res.message);
          } else {
            setState('invalid');
            setMessage(res.message);
          }
        } else {
          const res = await verifyEmailWithToken(token);
          if (res.user) applyVerifiedUser(res.user);
          setState(res.status);
          setMessage(res.message);
        }
      } catch {
        setState('invalid');
        setMessage('Could not verify this link right now. Please try again.');
      }
    };

    void run();
  }, [mode, token, applyVerifiedUser]);

  const handleResend = async () => {
    setResending(true);
    setResendMessage(null);
    try {
      const delivery = await resendVerification();
      setResendMessage(
        delivery.actionUrl
          ? 'A new verification link was generated in Account Settings.'
          : 'A fresh verification email has been dispatched.',
      );
    } catch (err) {
      setResendMessage(err instanceof Error ? err.message : 'Unable to resend verification.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div
      data-testid="email-verification-page"
      className="max-w-lg mx-auto my-12 rounded-3xl bg-white dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] shadow-2xl overflow-hidden"
    >
      <div className="h-1 bg-gradient-to-r from-[#FF6B61] via-[#D9B779] to-[#71B8A4]" />
      <div className="p-7 sm:p-8 space-y-5 text-center">
        <div className="flex justify-center">
          <CineScopeLogo size="md" variant="horizontal" />
        </div>

        <div className="flex justify-center pt-2">
          {state === 'loading' && (
            <div className="w-14 h-14 rounded-2xl bg-[#D9B779]/15 text-[#D9B779] flex items-center justify-center">
              <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
            </div>
          )}
          {(state === 'verified' || state === 'already_verified') && (
            <div
              data-testid="verify-status-success"
              className="w-14 h-14 rounded-2xl bg-[#71B8A4]/18 text-[#71B8A4] flex items-center justify-center"
            >
              <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
            </div>
          )}
          {state === 'expired' && (
            <div className="w-14 h-14 rounded-2xl bg-[#D9B779]/18 text-[#D9B779] flex items-center justify-center">
              <Clock className="w-7 h-7" aria-hidden="true" />
            </div>
          )}
          {state === 'invalid' && (
            <div className="w-14 h-14 rounded-2xl bg-[#FF6B61]/15 text-[#FF6B61] flex items-center justify-center">
              <AlertCircle className="w-7 h-7" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
            {state === 'loading'
              ? 'Verifying Your Link'
              : state === 'verified'
                ? mode === 'confirm_email_change'
                  ? 'Email Address Updated'
                  : 'Email Verified'
                : state === 'already_verified'
                  ? 'Already Verified'
                  : state === 'expired'
                    ? 'Verification Link Expired'
                    : 'Invalid Verification Link'}
          </h1>
          <p
            data-testid="verify-result-message"
            className="text-sm text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed"
          >
            {message}
          </p>
        </div>

        {resendMessage && (
          <p className="text-xs text-[#71B8A4] bg-[#71B8A4]/10 border border-[#71B8A4]/30 rounded-xl px-3.5 py-2">
            {resendMessage}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
          {(state === 'verified' || state === 'already_verified') && (
            <>
              <button
                type="button"
                data-testid="verify-done-home-btn"
                onClick={onReturnHome}
                className="cinema-btn min-h-[44px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>Continue to CineScope</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              {isAuthenticated && mode === 'verify_email' && (
                <button
                  type="button"
                  data-testid="verify-done-setup-btn"
                  onClick={() => {
                    onReturnHome();
                    setProfileCompletionOpen(true);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#EAE6DC] dark:bg-[#242831] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Complete Profile
                </button>
              )}
              {isAuthenticated && mode === 'confirm_email_change' && (
                <button
                  type="button"
                  onClick={onOpenProfileSettings}
                  className="min-h-[44px] px-4 rounded-xl bg-[#EAE6DC] dark:bg-[#242831] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  View Security Settings
                </button>
              )}
            </>
          )}

          {(state === 'expired' || state === 'invalid') && (
            <>
              {isAuthenticated && mode === 'verify_email' && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="cinema-btn min-h-[44px] px-5 rounded-xl bg-[#D9B779] text-[#15171C] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{resending ? 'Sending…' : 'Resend Verification Email'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onReturnHome}
                className="min-h-[44px] px-5 rounded-xl bg-[#EAE6DC] dark:bg-[#242831] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
              >
                Return to Home
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
