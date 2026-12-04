import React, { useEffect, useRef, useState } from 'react';
import type { CityLandmarkInfo } from '../../data/cityLandmarks';

/**
 * Shared SVG architectural filter definitions mounted once per screen.
 * Extracts fine-line architectural edge-trace etchings in warm champagne ivory
 * from verified Wikimedia Commons landmark photographs.
 */
export const CityLandmarkSvgFilters: React.FC = () => (
  <svg
    aria-hidden="true"
    focusable="false"
    className="pointer-events-none fixed w-0 h-0 overflow-hidden"
  >
    <defs>
      {/* Fine-line architectural edge-trace etching in warm champagne ivory */}
      <filter id="cinescope-arch-edge" colorInterpolationFilters="sRGB">
        <feColorMatrix type="saturate" values="0" result="gray" />
        <feConvolveMatrix
          in="gray"
          order="3"
          kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1"
          divisor="1"
          bias="0"
          preserveAlpha="true"
          result="edges"
        />
        <feComponentTransfer in="edges" result="crispEdges">
          <feFuncR type="gamma" amplitude="1.65" exponent="0.82" offset="0" />
          <feFuncG type="gamma" amplitude="1.42" exponent="0.84" offset="0" />
          <feFuncB type="gamma" amplitude="1.05" exponent="0.92" offset="0" />
        </feComponentTransfer>
      </filter>
    </defs>
  </svg>
);

interface CityLandmarkArtworkProps {
  info: CityLandmarkInfo;
  active?: boolean;
  hovered?: boolean;
  reducedMotion?: boolean;
  variant?: 'card' | 'compact' | 'arrival';
}

export const CityLandmarkArtwork: React.FC<CityLandmarkArtworkProps> = ({
  info,
  active = false,
  hovered = false,
  reducedMotion = false,
  variant = 'card',
}) => {
  const illuminated = active || hovered;
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [info.imageUrl]);

  const framingOffsetClass =
    info.composition === 'arch'
      ? 'scale-[1.03]'
      : info.composition === 'skyline'
        ? 'scale-[1.04]'
        : 'scale-[1.02]';

  // Pure hardware-accelerated CSS filters guarantee crisp first-frame painting
  // on every browser with zero SVG-filter compositor stalls.
  const baseFilter = illuminated
    ? 'grayscale(0.38) sepia(0.24) contrast(1.12) brightness(0.84)'
    : 'grayscale(1) sepia(0.32) contrast(1.22) brightness(0.68)';

  return (
    <div
      data-testid={`city-landmark-art-${info.slug}`}
      data-landmark-source={info.attribution.source}
      data-landmark-name={info.landmark}
      className="relative w-full h-full overflow-hidden bg-[#12141B]"
    >
      {/* Layer 1: Authentic Wikimedia Commons landmark in obsidian-champagne architectural plate */}
      <img
        ref={imgRef}
        src={info.imageUrl}
        alt={`${info.landmark}, ${info.city}`}
        loading="eager"
        decoding="async"
        onLoad={() => setImgLoaded(true)}
        style={{
          objectPosition: info.objectPosition,
          filter: baseFilter,
        }}
        className={`w-full h-full object-cover transition-transform duration-500 ease-out ${
          reducedMotion
            ? ''
            : illuminated
              ? 'scale-[1.07] -translate-y-0.5'
              : framingOffsetClass
        }`}
      />

      {/* Layer 2: Real-time Laplacian fine-line architectural sketch tracing (mounts after decode for 100% reliable painting) */}
      {imgLoaded && (
        <img
          src={info.imageUrl}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          style={{
            objectPosition: info.objectPosition,
            filter: 'url(#cinescope-arch-edge)',
          }}
          className={`pointer-events-none absolute inset-0 w-full h-full object-cover mix-blend-screen transition-transform duration-500 ease-out ${
            reducedMotion
              ? ''
              : illuminated
                ? 'scale-[1.07] -translate-y-0.5'
                : framingOffsetClass
          } ${
            variant === 'arrival'
              ? 'opacity-55'
              : illuminated
                ? 'opacity-65'
                : 'opacity-45'
          }`}
        />
      )}

      {/* Layer 3: Subtle ambient architectural light matching each city's editorial tone */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: illuminated ? 0.85 : 0.4,
          background:
            info.composition === 'coastal'
              ? `radial-gradient(ellipse 85% 65% at 50% 85%, ${info.accent}30 0%, transparent 70%)`
              : info.composition === 'skyline'
                ? `linear-gradient(180deg, rgba(11,12,16,0.12) 0%, ${info.accent}22 62%, rgba(11,12,16,0.92) 100%)`
                : `radial-gradient(ellipse 75% 65% at 50% 25%, ${info.accent}24 0%, transparent 68%)`,
        }}
      />

      {/* Layer 4: Architectural readability scrim preserving crisp top silhouette & bottom typography contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            variant === 'arrival'
              ? 'radial-gradient(ellipse 70% 62% at 50% 48%, rgba(11,12,16,0.52) 0%, rgba(11,12,16,0.88) 100%)'
              : variant === 'compact'
                ? 'linear-gradient(90deg, rgba(11,12,16,0.18) 0%, rgba(11,12,16,0.72) 100%)'
                : 'linear-gradient(180deg, rgba(11,12,16,0.18) 0%, rgba(11,12,16,0.38) 48%, rgba(11,12,16,0.95) 100%)',
        }}
      />

      {/* Subtle architectural drafting corner hairlines */}
      {variant === 'card' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-2.5 border transition-colors duration-200 rounded-xl ${
            active
              ? 'border-[#D8B56D]/55'
              : hovered
                ? 'border-white/24'
                : 'border-white/10'
          }`}
        />
      )}
    </div>
  );
};
