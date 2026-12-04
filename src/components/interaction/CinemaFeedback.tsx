import React from 'react';
import { Clapperboard, Film, RefreshCw, Sparkles, Ticket } from 'lucide-react';
import { emitParticleReformation } from './CinemaDisintegrationCanvas';

interface CinemaLoaderProps {
  label?: string;
  variant?: 'posters' | 'compact' | 'strip';
  count?: number;
  testId?: string;
}

/**
 * Cinema-inspired loading indicator featuring a gentle rotating film reel,
 * filmstrip sprockets, and poster-aspect shimmer frames (zero harsh flashing,
 * strictly respects prefers-reduced-motion via CSS).
 */
export const CinemaLoader: React.FC<CinemaLoaderProps> = ({
  label = 'Cueing cinema reel…',
  variant = 'compact',
  count = 10,
  testId = 'cinema-loader',
}) => {
  if (variant === 'posters') {
    return (
      <div data-testid={testId} className="space-y-5" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-xl bg-[#242831] border border-[#333946] flex items-center justify-center shrink-0">
            <Film className="w-4 h-4 text-[#D9B779] cinema-reel-spin" aria-hidden="true" />
          </span>
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">{label}</p>
            <div className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <span
                  key={i}
                  className="h-1 w-3 rounded-full bg-[#D9B779]/35"
                  style={{ opacity: 0.35 + ((i % 3) * 0.25) }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 sm:gap-x-5 gap-y-7">
          {Array.from({ length: count }).map((_, idx) => (
            <div key={idx} className="space-y-2.5">
              <div className="cinema-shimmer aspect-[2/3] rounded-2xl bg-[#ECE9E1] dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946]" />
              <div className="cinema-shimmer h-4 w-3/4 rounded-lg bg-[#ECE9E1] dark:bg-[#242831]" />
              <div className="cinema-shimmer h-3 w-1/2 rounded-lg bg-[#ECE9E1] dark:bg-[#1C1F25]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      role="status"
      aria-live="polite"
      className="py-10 px-6 rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] flex flex-col items-center justify-center gap-3 text-center"
    >
      <div className="relative w-12 h-12 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] flex items-center justify-center shadow-xs">
        <Film className="w-5 h-5 text-[#FF6B61] cinema-reel-spin" aria-hidden="true" />
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#D9B779]/30 border border-[#D9B779]"
        />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">{label}</p>
        {variant === 'strip' && (
          <div className="flex items-center justify-center gap-1.5 pt-1" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <span
                key={i}
                className="w-3.5 h-2 rounded-[3px] border border-[#D9B779]/45 bg-[#1C1F25] cinema-shimmer"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

interface CinemaEmptyStateProps {
  title: string;
  description?: string;
  icon?: 'reel' | 'clapper' | 'ticket' | 'sparkles';
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  testId?: string;
}

/**
 * Interactive cinema-themed empty state with subtle icon motion and clear recovery actions.
 */
export const CinemaEmptyState: React.FC<CinemaEmptyStateProps> = ({
  title,
  description,
  icon = 'clapper',
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  testId,
}) => {
  const IconComp =
    icon === 'reel'
      ? Film
      : icon === 'ticket'
        ? Ticket
        : icon === 'sparkles'
          ? Sparkles
          : Clapperboard;

  return (
    <div
      data-testid={testId}
      className="group py-12 px-6 rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-center space-y-3.5 shadow-[0_12px_32px_-26px_rgba(0,0,0,0.45)]"
    >
      <button
        type="button"
        aria-label="Replay cinema emblem shimmer"
        onClick={(e) => {
          emitParticleReformation({
            element: e.currentTarget,
            colors: ['#D9B779', '#FF6B61', '#71B8A4'],
            count: 14,
          });
        }}
        className="w-12 h-12 mx-auto rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#D9B779]/70 flex items-center justify-center transition-all active:scale-95"
      >
        <IconComp
          className="w-5 h-5 text-[#D9B779] cinema-icon-react"
          aria-hidden="true"
        />
      </button>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-base font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
          {title}
        </h3>
        {description && (
          <p className="text-xs sm:text-sm text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {(primaryActionLabel || secondaryActionLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="cinema-btn cinema-cta-sweep min-h-[40px] px-4 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              {icon === 'reel' && <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{primaryActionLabel}</span>
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="cinema-btn min-h-[40px] px-4 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#D9B779]/65 text-xs sm:text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
