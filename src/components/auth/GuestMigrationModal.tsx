import React, { useState } from 'react';
import { GitMerge, Loader2, ShieldAlert } from 'lucide-react';
import type { GuestMergeStrategy } from '../../domain/authTypes';
import { useAuth } from '../../context/AuthContext';

export const GuestMigrationModal: React.FC = () => {
  const { pendingGuestConflict, resolvePendingGuestConflict, dismissGuestConflict } = useAuth();
  const [busy, setBusy] = useState<GuestMergeStrategy | null>(null);

  if (!pendingGuestConflict) return null;

  const choose = async (strategy: GuestMergeStrategy) => {
    setBusy(strategy);
    try {
      await resolvePendingGuestConflict(strategy);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-migration-heading"
      data-testid="guest-migration-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] shadow-2xl overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-[#D9B779] to-[#71B8A4]" />
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D9B779]/15 text-[#D9B779] flex items-center justify-center shrink-0">
              <GitMerge className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="guest-migration-heading"
                className="font-display text-xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]"
              >
                Sync your guest browsing data?
              </h2>
              <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] mt-1 leading-relaxed">
                Your guest session has preferences that differ from your saved account. Choose how
                you&apos;d like to reconcile them.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] p-3.5 space-y-2 text-xs">
            {pendingGuestConflict.cityConflict && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6A6E7A] dark:text-[#858B96]">Preferred city</span>
                <span className="font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                  Guest: {pendingGuestConflict.cityConflict.guestCity} · Account:{' '}
                  {pendingGuestConflict.cityConflict.accountCity}
                </span>
              </div>
            )}
            {pendingGuestConflict.themeConflict && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6A6E7A] dark:text-[#858B96]">Theme</span>
                <span className="font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                  Guest: {pendingGuestConflict.themeConflict.guestTheme} · Account:{' '}
                  {pendingGuestConflict.themeConflict.accountTheme}
                </span>
              </div>
            )}
            {pendingGuestConflict.newWatchlistCount > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6A6E7A] dark:text-[#858B96]">Guest watchlist films</span>
                <span className="font-mono font-semibold text-[#71B8A4]">
                  +{pendingGuestConflict.newWatchlistCount} to merge
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => choose('merge')}
              data-testid="guest-merge-btn"
              className="cinema-btn w-full min-h-[42px] px-4 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold flex items-center justify-center gap-2"
            >
              {busy === 'merge' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Keep Account City &amp; Merge Guest Watchlist</span>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => choose('prefer_guest')}
              data-testid="guest-prefer-btn"
              className="w-full min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#242831] border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] flex items-center justify-center gap-2"
            >
              {busy === 'prefer_guest' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Use Guest City/Theme &amp; Merge Watchlist</span>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => choose('keep_account')}
              data-testid="guest-keep-account-btn"
              className="w-full min-h-[38px] px-4 rounded-xl text-xs font-medium text-[#6A6E7A] dark:text-[#858B96] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
            >
              Keep Account Data Only (Discard Guest Session)
            </button>
          </div>

          <button
            type="button"
            onClick={dismissGuestConflict}
            className="w-full text-[11px] text-[#858B96] inline-flex items-center justify-center gap-1 hover:underline"
          >
            <ShieldAlert className="w-3 h-3" aria-hidden="true" />
            <span>Decide later</span>
          </button>
        </div>
      </div>
    </div>
  );
};
