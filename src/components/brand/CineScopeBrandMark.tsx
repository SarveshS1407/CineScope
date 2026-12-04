import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  type BrandConceptId,
  resolveBrandPalette,
} from '../../domain/brandIdentity';

export type BrandLogoVariant =
  | 'primary'
  | 'horizontal'
  | 'symbol'
  | 'icon'
  | 'app-icon'
  | 'favicon'
  | 'monochrome'
  | 'stacked'
  | 'loading'
  | 'splash';
export type BrandLogoTone = 'auto' | 'dark' | 'light' | 'monochrome-dark' | 'monochrome-light';

interface CineScopeBrandMarkProps {
  conceptId: BrandConceptId;
  variant?: BrandLogoVariant;
  tone?: BrandLogoTone;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  showTagline?: boolean;
  className?: string;
}

function getIconPx(size: CineScopeBrandMarkProps['size']): number {
  switch (size) {
    case 'xs':
      return 18;
    case 'sm':
      return 26;
    case 'lg':
      return 48;
    case 'xl':
      return 72;
    case 'md':
    default:
      return 34;
  }
}

export const BrandSymbolSvg: React.FC<{
  conceptId: BrandConceptId;
  sizePx: number;
  tone: Exclude<BrandLogoTone, 'auto'>;
  animated?: boolean;
  simplifiedFavicon?: boolean;
  squareAppIcon?: boolean;
  splashReveal?: boolean;
}> = ({
  conceptId,
  sizePx,
  tone,
  animated = false,
  simplifiedFavicon = false,
  squareAppIcon = false,
  splashReveal = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimateSplash = splashReveal && !prefersReducedMotion;
  const p = resolveBrandPalette(tone);
  const isMono = tone === 'monochrome-dark' || tone === 'monochrome-light';
  const animClass = animated ? 'transition-transform duration-300 ease-out' : '';

  if (conceptId === 'cinematic-c') {
    const perfFill = p.bg;
    const gradId = `cs-gold-${tone}-${simplifiedFavicon ? 'fav' : 'full'}`;
    const sheenId = `cs-velvet-${tone}-${simplifiedFavicon ? 'fav' : 'full'}`;
    return (
      <svg
        width={sizePx}
        height={sizePx}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${animClass}`}
      >
        {!isMono && (
          <defs>
            <linearGradient id={gradId} x1="8" y1="7" x2="31" y2="33" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F0DBA8" />
              <stop offset="52%" stopColor="#D9B779" />
              <stop offset="100%" stopColor="#B8904C" />
            </linearGradient>
            <radialGradient id={sheenId} cx="32%" cy="22%" r="78%">
              <stop offset="0%" stopColor="#9E2A3B" stopOpacity="0.46" />
              <stop offset="65%" stopColor="#7C1D2E" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0B0C10" stopOpacity="0" />
            </radialGradient>
          </defs>
        )}

        {/* Deep obsidian theatrical cinema tile */}
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx={squareAppIcon ? '11' : '10'}
          fill={p.bg}
          stroke={p.border}
          strokeWidth={simplifiedFavicon ? '2' : '1.4'}
        />

        {/* Rich burgundy velvet depth halo inside the frame */}
        {!isMono && (
          <rect
            x="3.2"
            y="3.2"
            width="33.6"
            height="33.6"
            rx={squareAppIcon ? '9.8' : '8.8'}
            fill={`url(#${sheenId})`}
          />
        )}

        {/* Sculpted geometric C — champagne gold film-strip arc */}
        <motion.path
          d="M27.4 10.7A11.4 11.4 0 1 0 27.4 29.3"
          stroke={isMono ? p.primary : `url(#${gradId})`}
          strokeWidth={simplifiedFavicon ? '5.2' : '4.8'}
          strokeLinecap="round"
          initial={shouldAnimateSplash ? { pathLength: 0, opacity: 0.2 } : false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={
            shouldAnimateSplash
              ? { duration: 0.72, delay: 0.14, ease: [0.22, 1, 0.36, 1] }
              : { duration: 0 }
          }
        />

        {/* Inner theatrical burgundy cinema-frame arc */}
        {!simplifiedFavicon && (
          <motion.path
            d="M25.2 13.8A7.6 7.6 0 1 0 25.2 26.2"
            stroke={isMono ? p.burgundy : p.crimson}
            strokeWidth="1.35"
            strokeLinecap="round"
            initial={shouldAnimateSplash ? { pathLength: 0, opacity: 0 } : false}
            animate={{ pathLength: 1, opacity: isMono ? 0.55 : 0.95 }}
            transition={
              shouldAnimateSplash
                ? { duration: 0.55, delay: 0.36, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />
        )}

        {/* Four 35mm film-strip sprocket perforations carved along the spine of the C */}
        {!simplifiedFavicon && (
          <motion.g
            initial={shouldAnimateSplash ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={
              shouldAnimateSplash
                ? { duration: 0.32, delay: 0.58, ease: 'easeOut' }
                : { duration: 0 }
            }
          >
            <rect x="7.3" y="12.7" width="2.1" height="2.2" rx="0.55" fill={perfFill} />
            <rect x="6.4" y="16.9" width="2.1" height="2.2" rx="0.55" fill={perfFill} />
            <rect x="6.4" y="20.9" width="2.1" height="2.2" rx="0.55" fill={perfFill} />
            <rect x="7.3" y="25.1" width="2.1" height="2.2" rx="0.55" fill={perfFill} />
          </motion.g>
        )}

        {/* Subtle integrated play-button aperture centered cleanly inside the C */}
        <motion.path
          d="M18.9 15.6L27.7 20L18.9 24.4Z"
          fill={p.primary}
          stroke={p.primary}
          strokeWidth="1.1"
          strokeLinejoin="round"
          initial={shouldAnimateSplash ? { opacity: 0, scale: 0.6 } : false}
          animate={{ opacity: 1, scale: 1 }}
          style={{ transformOrigin: '22px 20px' }}
          transition={
            shouldAnimateSplash
              ? { duration: 0.42, delay: 0.48, ease: [0.22, 1, 0.36, 1] }
              : { duration: 0 }
          }
        />

        {/* Recessed burgundy jewel facet inside play triangle */}
        {!simplifiedFavicon && !isMono && (
          <motion.path
            d="M20.3 17.6L25.2 20L20.3 22.4Z"
            fill={p.burgundy}
            initial={shouldAnimateSplash ? { opacity: 0 } : false}
            animate={{ opacity: 0.58 }}
            transition={
              shouldAnimateSplash
                ? { duration: 0.36, delay: 0.64, ease: 'easeOut' }
                : { duration: 0 }
            }
          />
        )}
      </svg>
    );
  }

  return (
    <svg
      width={sizePx}
      height={sizePx}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${animClass}`}
    >
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx={squareAppIcon ? '10.5' : '9.5'}
        fill={p.bg}
        stroke={p.border}
        strokeWidth={simplifiedFavicon ? '2' : '1.4'}
      />

      {conceptId === 'perspective-frame' && (
        <>
          <path
            d="M8 10L32 10L28.5 23.5L11.5 23.5Z"
            stroke={p.primary}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 13.5L27.5 13.5L25.5 20.5L14.5 20.5Z"
            fill={p.crimson}
            opacity="0.92"
          />
          <path
            d="M6.5 31L11.5 23.5M33.5 31L28.5 23.5"
            stroke={p.accent}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path d="M14 29.5H26" stroke={p.accent} strokeWidth="2" strokeLinecap="round" />
        </>
      )}

      {conceptId === 'cinema-arch' && (
        <>
          <path
            d="M9.5 31V18.5C9.5 12.1 14.2 8 20 8C25.8 8 30.5 12.1 30.5 18.5V31"
            stroke={p.accent}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M13 31V19.5C13 15.2 16.1 12 20 12C23.9 12 27 15.2 27 19.5V31"
            stroke={p.subtle}
            strokeWidth="1"
            opacity="0.7"
          />
          <rect x="13.5" y="18.5" width="13" height="6.8" rx="1.6" fill={p.primary} />
          <rect x="15.5" y="27.8" width="9" height="2" rx="1" fill={p.crimson} />
        </>
      )}

      {conceptId === 'optical-signature' && (
        <>
          <path
            d="M7.5 20C11.2 13.2 15.4 10.5 20 10.5C24.6 10.5 28.8 13.2 32.5 20C28.8 26.8 24.6 29.5 20 29.5C15.4 29.5 11.2 26.8 7.5 20Z"
            stroke={p.primary}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <ellipse cx="20" cy="20" rx="6.2" ry="4.2" stroke={p.accent} strokeWidth="1.6" />
          <line x1="6.5" y1="20" x2="12.5" y2="20" stroke={p.crimson} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="27.5" y1="20" x2="33.5" y2="20" stroke={p.crimson} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="20" cy="20" r="2.1" fill={p.primary} />
        </>
      )}

      {conceptId === 'cine-monogram' && (
        <>
          <path
            d="M22.5 11.5H14.5C11.2 11.5 9 14.1 9 17.5V22.5C9 25.9 11.2 28.5 14.5 28.5H22.5"
            stroke={p.primary}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M30.5 14.2C29.4 12.6 27.6 11.8 25.2 11.8C22.4 11.8 20.6 13.2 20.6 15.3C20.6 17.6 22.7 18.4 25.6 19.3C28.5 20.2 30.8 21.2 30.8 24.1C30.8 26.8 28.5 28.6 24.9 28.6C22.1 28.6 20.1 27.5 19 25.9"
            stroke={p.accent}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect x="13.5" y="18.6" width="4.4" height="2.8" rx="0.8" fill={p.crimson} />
        </>
      )}

      {conceptId === 'screen-portal' && (
        <>
          <rect x="7" y="9" width="26" height="22" rx="3.2" stroke={p.subtle} strokeWidth="1.2" />
          <rect x="10.8" y="12.2" width="18.4" height="15.6" rx="2.4" stroke={p.accent} strokeWidth="1.55" />
          <rect x="14.6" y="15.4" width="10.8" height="9.2" rx="1.5" fill={p.primary} />
          <rect x="16.8" y="18.4" width="6.4" height="3.2" rx="0.8" fill={p.crimson} />
        </>
      )}

      {conceptId === 'signature-wordmark' && (
        <>
          <rect x="8.5" y="14.5" width="23" height="11" rx="5.5" stroke={p.primary} strokeWidth="2.1" />
          <line x1="13" y1="20" x2="27" y2="20" stroke={p.accent} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="20" cy="20" r="2.2" fill={p.crimson} />
        </>
      )}

      {conceptId === 'legacy' && (
        <>
          <rect
            x="2.5"
            y="2.5"
            width="35"
            height="35"
            rx={squareAppIcon ? '10' : '9'}
            fill={p.bg}
            stroke={p.border}
            strokeWidth={simplifiedFavicon ? '2' : '1.3'}
          />
          <path
            d="M26.5 12.8A9.5 9.5 0 1 0 26.5 27.2"
            stroke={p.primary}
            strokeWidth={simplifiedFavicon ? '3' : '2.4'}
            strokeLinecap="round"
          />
          <rect
            x="17"
            y="16.8"
            width="13.5"
            height="6.4"
            rx="1.8"
            fill={p.crimson}
            fillOpacity={isMono ? '0.15' : '0.22'}
            stroke={p.accent}
            strokeWidth="1.9"
          />
          <circle cx="29.5" cy="11" r="2.2" fill={p.crimson} />
        </>
      )}
    </svg>
  );
};

/**
 * Custom typographic Signature Wordmark — stands alone without an icon,
 * featuring a panoramic 2.39:1 wide-screen O aperture.
 */
const SignatureWordmarkSvg: React.FC<{
  tone: BrandLogoTone;
  size: CineScopeBrandMarkProps['size'];
}> = ({ tone, size }) => {
  const height = size === 'xl' ? 36 : size === 'lg' ? 28 : size === 'sm' ? 18 : size === 'xs' ? 14 : 22;
  const textTone =
    tone === 'monochrome-dark'
      ? 'text-[#F5F1E9]'
      : tone === 'monochrome-light'
        ? 'text-[#0B0C10]'
        : tone === 'dark'
          ? 'text-[#F5F1E9]'
          : tone === 'light'
            ? 'text-[#0B0C10]'
            : 'text-[#1A1C22] dark:text-[#F5F1E9]';

  const accentTone =
    tone === 'monochrome-dark'
      ? 'text-[#F5F1E9]'
      : tone === 'monochrome-light'
        ? 'text-[#0B0C10]'
        : 'text-[#F16B61]';

  return (
    <span
      className={`cinema-logo-gleam inline-flex items-center font-bold tracking-[-0.02em] leading-none select-none ${textTone}`}
      style={{
        fontFamily: "'Playfair Display', Georgia, serif",
        fontSize: `${Math.round(height * 0.92)}px`,
      }}
    >
      <span>Cine</span>
      <span className={`ml-[0.02em] ${accentTone}`}>Sc</span>
      <svg
        width={Math.round(height * 1.18)}
        height={Math.round(height * 0.72)}
        viewBox="0 0 30 18"
        fill="none"
        aria-hidden="true"
        className="mx-[0.04em] inline-block align-middle"
      >
        <rect
          x="1.5"
          y="2"
          width="27"
          height="14"
          rx="7"
          stroke="currentColor"
          strokeWidth="2.4"
          className={accentTone}
        />
        <line
          x1="7.5"
          y1="9"
          x2="22.5"
          y2="9"
          stroke={
            tone === 'monochrome-dark'
              ? '#F5F1E9'
              : tone === 'monochrome-light'
                ? '#0B0C10'
                : '#D8B56D'
          }
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span className={accentTone}>pe</span>
    </span>
  );
};

export const CineScopeBrandMark: React.FC<CineScopeBrandMarkProps> = ({
  conceptId,
  variant = 'horizontal',
  tone = 'auto',
  size = 'md',
  animated = false,
  showTagline = false,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const iconPx = getIconPx(size);
  const effectiveTone: BrandLogoTone =
    variant === 'monochrome'
      ? tone === 'light' || tone === 'monochrome-light'
        ? 'monochrome-light'
        : 'monochrome-dark'
      : tone;

  const resolvedSvgTone: Exclude<BrandLogoTone, 'auto'> =
    effectiveTone === 'auto' ? 'dark' : effectiveTone;

  const textClass =
    size === 'xl'
      ? 'text-4xl sm:text-5xl tracking-[-0.035em]'
      : size === 'lg'
        ? 'text-2xl sm:text-3xl tracking-[-0.03em]'
        : size === 'sm'
          ? 'text-[15px] tracking-[-0.025em]'
          : size === 'xs'
            ? 'text-[13px] tracking-[-0.02em]'
            : 'text-[19px] sm:text-[20px] tracking-[-0.03em]';

  const primaryTextColor =
    effectiveTone === 'monochrome-dark'
      ? 'text-[#F5EFE4]'
      : effectiveTone === 'monochrome-light'
        ? 'text-[#0B0C10]'
        : effectiveTone === 'dark'
          ? 'text-[#F5EFE4]'
          : effectiveTone === 'light'
            ? 'text-[#14161D]'
            : 'text-[#14161D] dark:text-[#F5EFE4]';

  const accentTextColor =
    effectiveTone === 'monochrome-dark'
      ? 'text-[#F5EFE4]/85'
      : effectiveTone === 'monochrome-light'
        ? 'text-[#0B0C10]/85'
        : effectiveTone === 'dark'
          ? 'text-[#D9B779]'
          : effectiveTone === 'light'
            ? 'text-[#8C1D30]'
            : 'text-[#8C1D30] dark:text-[#D9B779]';

  const wordmarkStyle: React.CSSProperties = {
    fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
  };

  if (variant === 'icon' || variant === 'symbol' || variant === 'app-icon' || variant === 'favicon') {
    return (
      <span
        data-brand-variant={variant}
        className={`inline-flex items-center justify-center select-none ${animated ? 'cinescope-brand-reveal' : ''} ${className}`}
      >
        <BrandSymbolSvg
          conceptId={conceptId}
          sizePx={variant === 'favicon' ? Math.min(20, iconPx) : iconPx}
          tone={resolvedSvgTone}
          animated={animated}
          simplifiedFavicon={variant === 'favicon'}
          squareAppIcon={variant === 'app-icon'}
        />
      </span>
    );
  }

  if (variant === 'splash') {
    const animateSplash = animated && !prefersReducedMotion;
    return (
      <div
        data-brand-variant="splash"
        className={`inline-flex flex-col items-center gap-4 select-none text-center ${className}`}
      >
        <motion.div
          initial={animateSplash ? { scale: 0.88, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={
            animateSplash ? { duration: 0.55, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }
          }
          className="relative"
        >
          <BrandSymbolSvg
            conceptId={conceptId}
            sizePx={Math.max(76, iconPx)}
            tone={resolvedSvgTone}
            splashReveal={animateSplash}
            squareAppIcon
          />
        </motion.div>

        <motion.div
          initial={animateSplash ? { opacity: 0, y: 10 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={
            animateSplash
              ? { duration: 0.48, delay: 0.66, ease: [0.22, 1, 0.36, 1] }
              : { duration: 0 }
          }
          className="flex flex-col items-center gap-2"
        >
          <span
            className={`font-bold leading-none ${primaryTextColor} ${textClass}`}
            style={wordmarkStyle}
          >
            Cine<span className={`font-semibold ${accentTextColor}`}>Scope</span>
          </span>
          {showTagline && (
            <motion.span
              initial={animateSplash ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={
                animateSplash
                  ? { duration: 0.44, delay: 0.94, ease: [0.22, 1, 0.36, 1] }
                  : { duration: 0 }
              }
              className="text-[10px] sm:text-xs font-medium tracking-[0.12em] sm:tracking-[0.22em] uppercase text-[#9DA3AD] whitespace-nowrap"
            >
              Your Seat. Your Perspective. Your Cinema.
            </motion.span>
          )}
        </motion.div>
      </div>
    );
  }

  if (variant === 'primary' || variant === 'stacked' || variant === 'loading') {
    return (
      <span
        data-brand-variant={variant}
        className={`inline-flex flex-col items-center gap-2.5 select-none ${animated ? 'cinescope-brand-reveal' : ''} ${className}`}
      >
        {conceptId !== 'signature-wordmark' || variant === 'loading' ? (
          <BrandSymbolSvg
            conceptId={conceptId}
            sizePx={variant === 'loading' ? Math.max(54, iconPx) : iconPx}
            tone={resolvedSvgTone}
            animated={animated}
          />
        ) : null}
        {conceptId === 'signature-wordmark' ? (
          <SignatureWordmarkSvg tone={tone} size={size} />
        ) : (
          <span
            className={`font-bold leading-none ${primaryTextColor} ${textClass}`}
            style={wordmarkStyle}
          >
            Cine<span className={`font-semibold ${accentTextColor}`}>Scope</span>
          </span>
        )}
        {(variant === 'loading' || showTagline) && (
          <span className="text-[11px] font-medium tracking-[0.16em] uppercase text-[#5E6272] dark:text-[#9DA3AD]">
            Your Seat · Your Perspective · Your Cinema
          </span>
        )}
      </span>
    );
  }

  // Horizontal lockup
  if (conceptId === 'signature-wordmark') {
    return (
      <span
        data-brand-variant="horizontal"
        className={`inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 ${animated ? 'cinescope-brand-reveal' : ''} ${className}`}
      >
        <SignatureWordmarkSvg tone={tone} size={size} />
      </span>
    );
  }

  return (
    <span
      data-brand-variant="horizontal"
      className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${animated ? 'cinescope-brand-reveal' : ''} ${className}`}
    >
      <BrandSymbolSvg
        conceptId={conceptId}
        sizePx={size === 'md' ? 32 : iconPx}
        tone={resolvedSvgTone}
        animated={animated}
      />
      <span className="inline-flex flex-col leading-none">
        <span
          className={`font-bold leading-none ${primaryTextColor} ${textClass}`}
          style={wordmarkStyle}
        >
          Cine<span className={`font-semibold ${accentTextColor}`}>Scope</span>
        </span>
        {showTagline && (
          <span className="mt-1 text-[10px] text-[#5E6272] dark:text-[#9DA3AD] hidden sm:inline">
            Your seat. Your perspective.
          </span>
        )}
      </span>
    </span>
  );
};
