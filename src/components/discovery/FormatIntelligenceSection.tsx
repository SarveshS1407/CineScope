import React, { useState } from 'react';
import { Monitor, Volume2 } from 'lucide-react';
import { SCREENING_FORMAT_GUIDES, type ScreeningFormatGuide } from '../../engine/movieIntelligence';

interface FormatIntelligenceSectionProps {
  availableFormatsInCity?: string[];
  onExploreFormat?: (formatId: ScreeningFormatGuide['id']) => void;
}

const FORMAT_ACCENTS: Record<string, { bg: string; fg: string; tint: string }> = {
  IMAX: { bg: '#D9B779', fg: '#15171C', tint: 'rgba(217, 183, 121, 0.16)' },
  DOLBY_ATMOS: { bg: '#8295D8', fg: '#15171C', tint: 'rgba(130, 149, 216, 0.16)' },
  FOUR_DX: { bg: '#FF6B61', fg: '#FFFFFF', tint: 'rgba(255, 107, 97, 0.16)' },
  SCREENX: { bg: '#71B8A4', fg: '#15171C', tint: 'rgba(113, 184, 164, 0.16)' },
  STANDARD_2D: { bg: '#E5B36B', fg: '#15171C', tint: 'rgba(229, 179, 107, 0.16)' },
};

export const FormatIntelligenceSection: React.FC<FormatIntelligenceSectionProps> = ({
  availableFormatsInCity = [],
  onExploreFormat,
}) => {
  const [selectedId, setSelectedId] = useState<ScreeningFormatGuide['id']>('IMAX');

  const activeGuide =
    SCREENING_FORMAT_GUIDES.find((g) => g.id === selectedId) ?? SCREENING_FORMAT_GUIDES[0];
  const activeStyle = FORMAT_ACCENTS[activeGuide.id] ?? FORMAT_ACCENTS.IMAX;

  return (
    <section
      data-testid="format-intelligence-section"
      aria-label="Screening format guide"
      className="space-y-5"
    >
      <div className="space-y-1">
        <p className="text-xs font-semibold text-[#D9B779]">Format Guide</p>
        <h2 className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-[#1A1C22] dark:text-[#F3EEE5]">
          Projection, Audio &amp; Seating Formats
        </h2>
        <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC]">
          Understand the difference between projection formats, spatial audio systems, and motion seating.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {SCREENING_FORMAT_GUIDES.map((guide) => {
          const active = guide.id === selectedId;
          const style = FORMAT_ACCENTS[guide.id] ?? FORMAT_ACCENTS.STANDARD_2D;
          const verifiedLocally = availableFormatsInCity.some((f) => guide.matchRegex.test(f));

          return (
            <button
              key={guide.id}
              type="button"
              data-testid={`format-card-${guide.id.toLowerCase()}`}
              onClick={() => {
                setSelectedId(guide.id);
                onExploreFormat?.(guide.id);
              }}
              style={
                active
                  ? { backgroundColor: style.bg, color: style.fg }
                  : ({ '--movie-card-accent': style.bg } as React.CSSProperties)
              }
              className={`cinema-card-hover rounded-2xl p-3.5 text-left border flex flex-col justify-between gap-2.5 ${
                active
                  ? 'border-transparent shadow-md'
                  : 'bg-white dark:bg-[#242831] border-[#E2DFD7] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                {guide.id === 'DOLBY_ATMOS' ? (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Monitor className="w-4 h-4" aria-hidden="true" />
                )}
                {verifiedLocally && (
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      active
                        ? 'bg-black/15'
                        : 'bg-[#65B995]/18 text-[#1E7150] dark:text-[#65B995]'
                    }`}
                  >
                    In city
                  </span>
                )}
              </div>
              <div>
                <div className="text-sm font-bold">{guide.name}</div>
                <div className={`text-xs mt-0.5 ${active ? 'opacity-80' : 'text-[#4D515E] dark:text-[#B1B4BC]'}`}>
                  {guide.category}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] p-5 space-y-2 relative overflow-hidden">
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 bottom-0 w-1.5"
          style={{ backgroundColor: activeStyle.bg }}
        />
        <div className="pl-2 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
              {activeGuide.name}
            </h3>
            <span
              className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
              style={{ backgroundColor: activeStyle.bg, color: activeStyle.fg }}
            >
              {activeGuide.category}
            </span>
          </div>
          <p className="text-sm font-medium text-[#1A1C22] dark:text-[#F3EEE5]">
            {activeGuide.tagline}
          </p>
          <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed max-w-3xl">
            {activeGuide.whatToExpect}
          </p>
        </div>
      </div>
    </section>
  );
};
