import React from 'react';

interface FloatingCinemaMotifsProps {
  variant?: 'hero' | 'mood' | 'dna' | 'detail';
  accentColor?: string;
  secondaryColor?: string;
}

/**
 * Subtle, tasteful continuously moving cinema-inspired decorative elements.
 * - Pure CSS compositor transforms (translate3d / rotate / scale) — zero JS loop cost.
 * - Strictly pointer-events-none and aria-hidden so they never obstruct interaction.
 * - Automatically paused by CSS `@media (prefers-reduced-motion: reduce)`.
 */
export const FloatingCinemaMotifs: React.FC<FloatingCinemaMotifsProps> = ({
  variant = 'hero',
  accentColor = '#526BFF',
  secondaryColor = '#FF655B',
}) => {
  if (variant === 'mood') {
    return (
      <div
        aria-hidden="true"
        data-testid="floating-cinema-motifs-mood"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        {/* Slow rotating aperture ring top-right */}
        <svg
          width="84"
          height="84"
          viewBox="0 0 84 84"
          fill="none"
          className="hidden sm:block absolute -top-4 right-8 opacity-25 cinema-motif-spin"
        >
          <circle cx="42" cy="42" r="34" stroke={accentColor} strokeWidth="1.5" strokeDasharray="8 6" />
          <circle cx="42" cy="42" r="18" stroke={secondaryColor} strokeWidth="1.5" />
          <path d="M42 8V22M42 62V76M8 42H22M62 42H76" stroke={accentColor} strokeWidth="1.2" strokeLinecap="round" />
        </svg>

        {/* Floating cinema spark bottom-left */}
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          fill="none"
          className="hidden md:block absolute bottom-4 left-6 opacity-35 cinema-motif-float"
        >
          <path
            d="M16 2L19 13L30 16L19 19L16 30L13 19L2 16L13 13L16 2Z"
            fill="#FF9A3D"
          />
        </svg>
      </div>
    );
  }

  if (variant === 'dna') {
    return (
      <div
        aria-hidden="true"
        data-testid="floating-cinema-motifs-dna"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        {/* Drifting film-frame bracket */}
        <svg
          width="74"
          height="52"
          viewBox="0 0 74 52"
          fill="none"
          className="hidden md:block absolute top-5 right-6 opacity-25 cinema-motif-drift"
        >
          <rect x="2" y="2" width="70" height="48" rx="8" stroke="#8761F5" strokeWidth="1.5" strokeDasharray="5 5" />
          <circle cx="13" cy="13" r="3" fill="#42C7B7" />
          <circle cx="61" cy="39" r="3" fill="#FF655B" />
        </svg>
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div
        aria-hidden="true"
        data-testid="floating-cinema-motifs-detail"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        <svg
          width="68"
          height="68"
          viewBox="0 0 68 68"
          fill="none"
          className="hidden sm:block absolute top-5 right-6 opacity-25 cinema-motif-spin"
        >
          <circle cx="34" cy="34" r="28" stroke={accentColor} strokeWidth="1.5" strokeDasharray="7 5" />
          <circle cx="34" cy="34" r="7" fill={secondaryColor} fillOpacity="0.6" />
        </svg>
      </div>
    );
  }

  // Hero variant: curated set of 4 balanced cinema motifs (film strip, ticket, aperture, 4-point spark)
  return (
    <div
      aria-hidden="true"
      data-testid="floating-cinema-motifs-hero"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* 1. Floating film-strip perforation pill — top right */}
      <svg
        width="104"
        height="34"
        viewBox="0 0 104 34"
        fill="none"
        className="hidden md:block absolute top-5 right-10 opacity-30 cinema-motif-drift"
      >
        <rect x="1" y="1" width="102" height="32" rx="7" stroke={accentColor} strokeWidth="1.5" />
        <rect x="9" y="7" width="8" height="5" rx="1.5" fill={accentColor} />
        <rect x="25" y="7" width="8" height="5" rx="1.5" fill={accentColor} />
        <rect x="41" y="7" width="8" height="5" rx="1.5" fill={accentColor} />
        <rect x="57" y="7" width="8" height="5" rx="1.5" fill={accentColor} />
        <rect x="73" y="7" width="8" height="5" rx="1.5" fill={accentColor} />
        <rect x="87" y="7" width="8" height="5" rx="1.5" fill={accentColor} />
        <rect x="9" y="22" width="8" height="5" rx="1.5" fill={secondaryColor} />
        <rect x="25" y="22" width="8" height="5" rx="1.5" fill={secondaryColor} />
        <rect x="41" y="22" width="8" height="5" rx="1.5" fill={secondaryColor} />
        <rect x="57" y="22" width="8" height="5" rx="1.5" fill={secondaryColor} />
        <rect x="73" y="22" width="8" height="5" rx="1.5" fill={secondaryColor} />
        <rect x="87" y="22" width="8" height="5" rx="1.5" fill={secondaryColor} />
      </svg>

      {/* 2. Slow-rotating film reel / aperture — bottom left */}
      <svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        className="hidden sm:block absolute -bottom-3 left-6 opacity-25 cinema-motif-spin"
      >
        <circle cx="32" cy="32" r="27" stroke={secondaryColor} strokeWidth="1.5" />
        <circle cx="32" cy="18" r="4.5" stroke={secondaryColor} strokeWidth="1.4" />
        <circle cx="44" cy="39" r="4.5" stroke={secondaryColor} strokeWidth="1.4" />
        <circle cx="20" cy="39" r="4.5" stroke={secondaryColor} strokeWidth="1.4" />
        <circle cx="32" cy="32" r="4" fill={accentColor} />
      </svg>

      {/* 3. Cinema ticket notch shape — mid-top left */}
      <svg
        width="46"
        height="26"
        viewBox="0 0 46 26"
        fill="none"
        className="hidden lg:block absolute top-6 left-[46%] opacity-35 cinema-motif-float"
      >
        <path
          d="M5 2H41C42.6 2 44 3.4 44 5V9.5C42 9.5 40.5 11 40.5 13C40.5 15 42 16.5 44 16.5V21C44 22.6 42.6 24 41 24H5C3.4 24 2 22.6 2 21V16.5C4 16.5 5.5 15 5.5 13C5.5 11 4 9.5 2 9.5V5C2 3.4 3.4 2 5 2Z"
          stroke="#42C7B7"
          strokeWidth="1.5"
        />
        <line x1="16" y1="6" x2="16" y2="20" stroke="#42C7B7" strokeWidth="1.2" strokeDasharray="2.5 2.5" />
      </svg>

      {/* 4. Subtle cinema star spark — bottom right */}
      <svg
        width="26"
        height="26"
        viewBox="0 0 26 26"
        fill="none"
        className="absolute bottom-6 right-5 opacity-45 cinema-motif-float-delayed"
      >
        <path
          d="M13 1L15.6 10.4L25 13L15.6 15.6L13 25L10.4 15.6L1 13L10.4 10.4L13 1Z"
          fill="#B9E85A"
        />
      </svg>
    </div>
  );
};
