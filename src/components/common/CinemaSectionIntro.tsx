import React from 'react';

interface CinemaSectionIntroProps {
  marqueeLabel: string;
  headline: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

/**
 * Restrained marquee-inspired editorial section introduction.
 * Uses antique gold hairline framing and Playfair Display serif hierarchy
 * without flashing or noisy continuous animation.
 */
export const CinemaSectionIntro: React.FC<CinemaSectionIntroProps> = ({
  marqueeLabel,
  headline,
  subtitle,
  rightSlot,
}) => {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-[#9C7A42] dark:text-[#C6A36A]">
          <span className="w-5 h-px bg-[#C6A36A]/75 shrink-0" aria-hidden="true" />
          <span>{marqueeLabel}</span>
          <span className="w-5 h-px bg-[#C6A36A]/35 shrink-0" aria-hidden="true" />
        </div>
        <h2 className="font-display text-xl sm:text-2xl lg:text-[26px] font-semibold text-zinc-900 dark:text-[#F1E9DC] leading-tight">
          {headline}
        </h2>
        {subtitle && (
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
            {subtitle}
          </p>
        )}
      </div>

      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
};
