import React, { useState } from 'react';
import { Film } from 'lucide-react';
import {
  CineScopeBrandMark,
  type BrandLogoTone,
  type BrandLogoVariant,
} from '../brand/CineScopeBrandMark';
import { useBrandIdentity } from '../brand/BrandIdentityContext';
import type { BrandConceptId } from '../../domain/brandIdentity';

export function CineScopeLogo({
  size = 'md',
  showWordmark = true,
  variant,
  tone = 'auto',
  conceptOverride,
  animated = false,
  showTagline = false,
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  variant?: BrandLogoVariant;
  tone?: BrandLogoTone;
  conceptOverride?: BrandConceptId;
  animated?: boolean;
  showTagline?: boolean;
  className?: string;
}) {
  const { effectiveConcept } = useBrandIdentity();
  const conceptId = conceptOverride ?? effectiveConcept;
  const resolvedVariant: BrandLogoVariant = variant ?? (showWordmark ? 'horizontal' : 'icon');

  return (
    <CineScopeBrandMark
      conceptId={conceptId}
      variant={resolvedVariant}
      tone={tone}
      size={size}
      animated={animated}
      showTagline={showTagline}
      className={className}
    />
  );
}

export function PosterImage({
  src,
  alt,
  title,
  className = '',
}: {
  src: string;
  alt: string;
  title: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#20283B] via-[#17181C] to-[#2B234D] text-center p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Film className="w-7 h-7 text-[#FF655B] mb-2" aria-hidden="true" />
        <span className="font-display text-xs font-semibold text-[#F6F7FA] line-clamp-2">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function QrTicketSvg({ code, size = 132 }: { code: string; size?: number }) {
  // Deterministic 21x21 QR-style matrix generated from booking reference
  const grid = 21;
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= grid - 7) || (r >= grid - 7 && c < 7);

  const cells: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      if (isFinder(r, c)) {
        const lr = r >= grid - 7 ? r - (grid - 7) : r;
        const lc = c >= grid - 7 ? c - (grid - 7) : c;
        const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
        const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
        if (border || center) cells.push({ r, c });
      } else {
        const bit = ((hash >>> ((r * 5 + c * 3) % 24)) ^ (r * 31 + c * 17)) & 1;
        if (bit === 1 && (r + c) % 3 !== 0) {
          cells.push({ r, c });
        }
      }
    }
  }

  const cellSize = 100 / grid;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="rounded-lg bg-white p-2"
      role="img"
      aria-label={`QR ticket code for ${code}`}
    >
      <rect width="100" height="100" fill="#FFFFFF" />
      {cells.map(({ r, c }) => (
        <rect
          key={`${r}-${c}`}
          x={c * cellSize}
          y={r * cellSize}
          width={cellSize + 0.12}
          height={cellSize + 0.12}
          fill="#0A0A0C"
        />
      ))}
    </svg>
  );
}
