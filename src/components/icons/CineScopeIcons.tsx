import React from 'react';

export interface CineIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
}

const base = (className?: string) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
  className: className ?? 'w-4 h-4 shrink-0',
});

/** Home & Screen format: curved cinema projection screen with subtle spotlight frame */
export const CinemaScreenIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M3 7.2C8.2 5.4 15.8 5.4 21 7.2v9.6c-5.2-1.4-12.8-1.4-18 0V7.2Z" />
    <path d="M8 19.5h8" opacity="0.6" />
    <path d="M12 16v3.5" opacity="0.6" />
  </svg>
);

/** Explore / Search / Loading: vintage cinema film reel */
export const FilmReelIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
    <circle cx="12" cy="6.8" r="1.35" />
    <circle cx="16.5" cy="14.5" r="1.35" />
    <circle cx="7.5" cy="14.5" r="1.35" />
    <path d="M18.5 18.5 21 21" />
  </svg>
);

/** Favourites: cinema ticket notched frame enclosing a heart */
export const TicketHeartIcon: React.FC<CineIconProps & { filled?: boolean }> = ({
  className,
  filled = false,
  ...props
}) => (
  <svg {...base(className)} {...props}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4V7.5Z" />
    <path
      d="M12 15.1s-3.3-2.05-3.3-4.05a1.9 1.9 0 0 1 3.3-1.26 1.9 1.9 0 0 1 3.3 1.26c0 2-3.3 4.05-3.3 4.05Z"
      fill={filled ? 'currentColor' : 'none'}
    />
  </svg>
);

/** Profile: iconic director's chair silhouette */
export const DirectorChairIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M5 4.5v15" />
    <path d="M19 4.5v15" />
    <rect x="5" y="5.5" width="14" height="4" rx="0.8" />
    <path d="M5 13h14" />
    <path d="M6.5 13 17.5 19.5" />
    <path d="M17.5 13 6.5 19.5" />
  </svg>
);

/** Movie details & loading: cinema clapperboard */
export const ClapperboardIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M4 10.5h16v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-8Z" />
    <path d="M3.5 7.8 19.2 4.2l.8 3.4L4.3 11.2l-.8-3.4Z" />
    <path d="M8.5 6.7 7 10.2" />
    <path d="M13.5 5.5 12 9" />
    <path d="M10.2 13.5v3.6l3.2-1.8-3.2-1.8Z" fill="currentColor" stroke="none" />
  </svg>
);

/** Official trailer action: film-framed play button */
export const PlayReelIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 8.8 15.8 12 10 15.2V8.8Z" fill="currentColor" stroke="none" />
  </svg>
);

/** Promotional gallery: cinema film strip */
export const FilmStripIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M7.5 5v14" />
    <path d="M16.5 5v14" />
    <path d="M3 9h4.5M16.5 9H21M3 15h4.5M16.5 15H21" />
    <path d="M7.5 12h9" />
  </svg>
);

/** Cinema listings: architectural theatre marquee building */
export const TheatreBuildingIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M3 20h18" />
    <path d="M5 20V8.5L12 4l7 4.5V20" />
    <path d="M8 9.5h8" />
    <path d="M9.5 20v-5a2.5 2.5 0 0 1 5 0v5" />
    <circle cx="12" cy="7" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

/** City / locality selector: cinema location pin */
export const LocationPinIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0c0 5.4 6.5 11 6.5 11Z" />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
);

/** Showtimes / Day-part groups: cinema countdown clock */
export const CinemaClockIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.2V12l3.4 2.1" />
    <path d="M12 3.5v1.2M12 19.3v1.2M3.5 12h1.2M19.3 12h1.2" opacity="0.55" />
  </svg>
);

/** IMAX Spotlight & IMAX format: widescreen large-format frame with corner brackets */
export const ImaxFrameIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M3 8.5V6a1.5 1.5 0 0 1 1.5-1.5h3" />
    <path d="M21 8.5V6a1.5 1.5 0 0 0-1.5-1.5h-3" />
    <path d="M3 15.5V18a1.5 1.5 0 0 0 1.5 1.5h3" />
    <path d="M21 15.5V18a1.5 1.5 0 0 1-1.5 1.5h-3" />
    <rect x="6" y="8" width="12" height="8" rx="1.2" />
  </svg>
);

/** 2D Seat Map / Seat availability / Empty state: sculpted theatre seat */
export const CinemaSeatIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M6.5 12V6.8A2.3 2.3 0 0 1 8.8 4.5h6.4a2.3 2.3 0 0 1 2.3 2.3V12" />
    <path d="M4.5 10.5v5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-5" />
    <path d="M6.5 13.5h11" />
    <path d="M7.5 17v2.5M16.5 17v2.5" />
  </svg>
);

/** 3D Auditorium: iconic anaglyph / cinema 3D glasses */
export const ThreeDGlassesIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M2.5 10.5 5 7h3" />
    <path d="M21.5 10.5 19 7h-3" />
    <path d="M2.5 10.5h19v5.2a1.8 1.8 0 0 1-1.8 1.8h-4.7a1.8 1.8 0 0 1-1.7-1.2l-.7-1.9a.7.7 0 0 0-1.2 0l-.7 1.9a1.8 1.8 0 0 1-1.7 1.2H4.3a1.8 1.8 0 0 1-1.8-1.8v-5.2Z" />
    <rect x="5" y="12.5" width="4.2" height="2.6" rx="0.6" fill="currentColor" opacity="0.28" stroke="none" />
    <rect x="14.8" y="12.5" width="4.2" height="2.6" rx="0.6" fill="currentColor" opacity="0.55" stroke="none" />
  </svg>
);

/** Screen View: cinema lens aperture */
export const ApertureIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m14.31 8 5.74 9.94" />
    <path d="M9.69 8h11.48" />
    <path d="m7.38 12 5.74-9.94" />
    <path d="M9.69 16 3.95 6.06" />
    <path d="M14.31 16H2.83" />
    <path d="m16.62 12-5.74 9.94" />
  </svg>
);

/** 360° View: panoramic orbit camera */
export const Orbit360Icon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <ellipse cx="12" cy="12" rx="9" ry="4.2" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M12 3.5v2.3M12 18.2v2.3" opacity="0.55" />
    <path d="m15.2 15.8 2.2 1.2-1.8 1.7" />
  </svg>
);

/** Auditorium controls / Ambience / Refresh: vintage cinema projector */
export const ProjectorIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <circle cx="8" cy="7.5" r="2.8" />
    <circle cx="14.5" cy="7.5" r="2.2" />
    <rect x="4.5" y="10.5" width="12" height="7" rx="1.5" />
    <path d="M16.5 12.2 21 10.5v7l-4.5-1.7" />
    <path d="M8.5 17.5 7 20.5M12.5 17.5 14 20.5" />
  </svg>
);

/** Pricing / Seat quantity / Booking summary: perforated ticket stub */
export const TicketStubIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4V7.5Z" />
    <path d="M15 6.5v11" strokeDasharray="2 2" />
    <path d="M7.5 10.5h4.5M7.5 13.5h3" />
  </svg>
);

/** Language: cinema subtitles frame */
export const SubtitlesIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <rect x="3" y="5.5" width="18" height="13" rx="2" />
    <path d="M7 13h4M13.5 13H17M7 15.8h6M15.5 15.8H17" />
  </svg>
);

/** Audio format: acoustic speaker cone with sound waves */
export const SpeakerWaveIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M4.5 9.5h3.2L12 6v12l-4.3-3.5H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" />
    <path d="M15.5 9.2a4.2 4.2 0 0 1 0 5.6" />
    <path d="M18.2 6.8a7.4 7.4 0 0 1 0 10.4" opacity="0.65" />
  </svg>
);

/** Back navigation: clean arrow with film-frame notch */
export const FilmBackArrowIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M19 12H6" />
    <path d="m11.5 6.5-5.5 5.5 5.5 5.5" />
    <path d="M19 8.5v7" opacity="0.45" />
  </svg>
);

/** Error state: snapped cinema film strip */
export const BrokenFilmIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M3 6.5h6.5l1.5 3-2 2.5 1.5 2.5-1 3H3v-11Z" />
    <path d="M21 6.5h-6.5l1.5 3-2 2.5 1.5 2.5-1 3H21v-11Z" />
    <path d="M5.5 9.5h1.5M5.5 14.5h1.5M17 9.5h1.5M17 14.5h1.5" opacity="0.65" />
  </svg>
);

/** Confirmed / Success state: ticket with checkmark */
export const TicketCheckIcon: React.FC<CineIconProps> = ({ className, ...props }) => (
  <svg {...base(className)} {...props}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4V7.5Z" />
    <path d="m9.2 12.2 2 2 4-4.2" />
  </svg>
);

/** Subtle film-strip perforation divider used sparingly between major sections */
export const FilmStripDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`flex items-center gap-2 py-1 opacity-40 select-none ${className}`}
  >
    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-zinc-300 dark:via-white/15 to-transparent" />
    <div className="flex items-center gap-1.5">
      <span className="w-1.5 h-1 rounded-[1px] bg-[#D8B56D]/70" />
      <span className="w-2.5 h-1 rounded-[1px] bg-[#D8B56D]" />
      <span className="w-1.5 h-1 rounded-[1px] bg-[#D8B56D]/70" />
    </div>
    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-zinc-300 dark:via-white/15 to-transparent" />
  </div>
);

/** Tasteful clapperboard / film-reel loading indicator */
export const ClapperLoader: React.FC<{ label?: string; compact?: boolean }> = ({
  label = 'Loading…',
  compact = false,
}) => (
  <div
    role="status"
    aria-live="polite"
    className={`inline-flex items-center gap-2.5 text-zinc-600 dark:text-[#A5A5A5] ${
      compact ? 'text-xs' : 'text-sm'
    }`}
  >
    <FilmReelIcon
      className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-[#D8B56D] cinema-reel-spin`}
    />
    <span>{label}</span>
  </div>
);
