import React, { useEffect, useState } from 'react';
import { Lock, Palette, Sparkles, Unlock, X } from 'lucide-react';
import {
  pickCinemaCraftFact,
  type SessionAccentTheme,
} from '../../utils/cinemaMotionEngine';
import { FilmReelIcon } from '../icons/CineScopeIcons';
import { CineScopeLogo } from '../common/CineScopeLogo';

interface DirectorsCutModalProps {
  open: boolean;
  accentTheme: SessionAccentTheme;
  dynamicAccentEnabled: boolean;
  onCycleAccent: () => void;
  onToggleDynamicAccent: () => void;
  onClose: () => void;
}

/**
 * Playful, optional, easily dismissible "Director's Cut" easter egg unlocked by
 * tapping the CineScope logo 5 times quickly. Never triggers during normal navigation.
 */
export const DirectorsCutModal: React.FC<DirectorsCutModalProps> = ({
  open,
  accentTheme,
  dynamicAccentEnabled,
  onCycleAccent,
  onToggleDynamicAccent,
  onClose,
}) => {
  const [factOffset, setFactOffset] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const craftFact = pickCinemaCraftFact(factOffset);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="directors-cut-title"
      data-testid="directors-cut-easter-egg"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0D0F14]/70 backdrop-blur-[3px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cinema-modal-enter relative w-full max-w-sm rounded-[24px] overflow-hidden bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] shadow-2xl">
        <div
          aria-hidden="true"
          className="h-1.5 w-full"
          style={{
            background: `linear-gradient(90deg, ${accentTheme.accent} 0%, #D9B779 55%, #71B8A4 100%)`,
          }}
        />

        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* Animated SVG Clapperboard */}
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border border-black/5 dark:border-white/10"
                style={{
                  backgroundColor: accentTheme.darkSoftBg,
                  color: accentTheme.accent,
                }}
              >
                <svg
                  viewBox="0 0 28 28"
                  className="w-6 h-6 overflow-visible"
                  fill="none"
                  aria-hidden="true"
                >
                  <g className="cinema-clapper-arm">
                    <path
                      d="M4 11L22.5 5.5L24 9.5L5.5 15L4 11Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <line x1="9.5" y1="9.4" x2="11" y2="13.2" stroke="currentColor" strokeWidth="1.6" />
                    <line x1="15.5" y1="7.6" x2="17" y2="11.4" stroke="currentColor" strokeWidth="1.6" />
                  </g>
                  <rect
                    x="4"
                    y="12"
                    width="20"
                    height="12"
                    rx="2.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <line x1="8" y1="17" x2="15" y2="17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <line x1="8" y1="20.5" x2="12" y2="20.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] font-semibold text-[#727786] dark:text-[#D9B779]">
                  Take 05 · Secret Reel
                </div>
                <h2
                  id="directors-cut-title"
                  className="font-display text-lg font-bold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Director’s Cut Unlocked
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Director's Cut easter egg"
              data-testid="directors-cut-close-btn"
              className="w-8 h-8 rounded-xl bg-[#F6F4EF] dark:bg-[#2A2F38] text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-2xl p-3.5 bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="font-semibold text-[#C9382F] dark:text-[#D9B779]">
                PROJECTION NOTE · {craftFact.tag}
              </span>
              <button
                type="button"
                onClick={() => setFactOffset((n) => n + 1)}
                className="text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] underline underline-offset-2"
              >
                Next note
              </button>
            </div>
            <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
              {craftFact.fact}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onCycleAccent}
                data-testid="directors-cut-accent-btn"
                className="cinema-btn min-h-[38px] px-3 rounded-xl border border-[#E2DFD7] dark:border-[#333946] bg-white dark:bg-[#2A2F38] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5 hover:border-[#FF6B61]/60"
              >
                <Palette className="w-3.5 h-3.5" style={{ color: accentTheme.accent }} aria-hidden="true" />
                <span>{accentTheme.name}</span>
              </button>

              <button
                type="button"
                onClick={onToggleDynamicAccent}
                data-testid="directors-cut-dynamic-toggle"
                className="cinema-btn min-h-[38px] px-2.5 rounded-xl border border-[#E2DFD7] dark:border-[#333946] bg-white dark:bg-[#2A2F38] text-[11px] font-medium text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] inline-flex items-center gap-1"
                title={dynamicAccentEnabled ? 'Lock current accent theme' : 'Enable subtle accent drift'}
              >
                {dynamicAccentEnabled ? (
                  <Unlock className="w-3 h-3 text-[#71B8A4]" aria-hidden="true" />
                ) : (
                  <Lock className="w-3 h-3 text-[#D9B779]" aria-hidden="true" />
                )}
                <span>{dynamicAccentEnabled ? 'Dynamic' : 'Stable'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="cinema-btn cinema-cta-sweep min-h-[38px] px-4 rounded-xl text-xs font-semibold"
              style={{
                backgroundColor: accentTheme.accent,
                color: accentTheme.inkOnAccent,
              }}
            >
              Back to films
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CinemaCraftTriviaFooterProps {
  accentTheme: SessionAccentTheme;
  dynamicAccentEnabled: boolean;
  onCycleAccent: () => void;
  onToggleDynamicAccent: () => void;
}

/**
 * Whisper-quiet cinema craft strip at the bottom of primary views.
 * Lets film lovers inspect projection trivia, cycle between the 4 curated Cinema Midnight
 * accent modes, or lock a stable accent theme.
 */
export const CinemaCraftTriviaFooter: React.FC<CinemaCraftTriviaFooterProps> = ({
  accentTheme,
  dynamicAccentEnabled,
  onCycleAccent,
  onToggleDynamicAccent,
}) => {
  const [factIndex, setFactIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const current = pickCinemaCraftFact(factIndex);

  return (
    <footer
      data-testid="cinema-craft-footer"
      className="max-w-6xl mx-auto px-4 sm:px-6 pb-24 md:pb-10 pt-2"
    >
      <div className="pt-5 border-t border-[#E2DFD7] dark:border-[#2A2F38] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#727786] dark:text-[#858B96]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="cinema-trivia-trigger"
            onMouseEnter={() => setExpanded(true)}
            onClick={() => {
              if (!expanded) setExpanded(true);
              else setFactIndex((i) => i + 1);
            }}
            aria-label="Reveal cinema craft trivia"
            className="group inline-flex items-center gap-2.5 text-left hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] transition-colors"
          >
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border border-black/5 dark:border-white/10 cinema-reel-spin-hover"
              style={{
                backgroundColor: accentTheme.darkSoftBg,
                color: accentTheme.accent,
              }}
            >
              <FilmReelIcon className="w-3.5 h-3.5" />
            </span>
            {expanded ? (
              <span data-testid="cinema-trivia-fact" className="leading-snug text-[#4D515E] dark:text-[#B1B4BC]">
                <strong className="font-mono text-[11px] mr-1.5 text-[#1A1C22] dark:text-[#D9B779]">
                  {current.tag}
                </strong>
                <span>{current.fact}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-2">
                <CineScopeLogo size="xs" variant="horizontal" />
                <span className="text-[#858B96] dark:text-[#666C7A]" aria-hidden="true">·</span>
                <Sparkles className="w-3 h-3 shrink-0" style={{ color: accentTheme.accent }} aria-hidden="true" />
                <span>Hover or tap the reel for projection craft trivia</span>
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={onCycleAccent}
            data-testid="footer-accent-cycle-btn"
            title="Cycle Cinema Midnight accent mode"
            className="cinema-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#D9B779]/60 text-[11px] font-medium text-[#4D515E] dark:text-[#F3EEE5] transition-colors"
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-black/10 dark:ring-white/15"
              style={{ backgroundColor: accentTheme.accent }}
              aria-hidden="true"
            />
            <span>{accentTheme.name}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDynamicAccent}
            data-testid="footer-dynamic-accent-toggle"
            aria-pressed={!dynamicAccentEnabled}
            title={
              dynamicAccentEnabled
                ? 'Dynamic accents are subtly shifting over time — click to lock a stable theme'
                : 'Theme accent is locked — click to enable subtle dynamic accent variation'
            }
            className="cinema-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] hover:border-[#71B8A4]/60 text-[11px] font-medium text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] transition-colors"
          >
            {dynamicAccentEnabled ? (
              <Unlock className="w-3 h-3 text-[#71B8A4]" aria-hidden="true" />
            ) : (
              <Lock className="w-3 h-3 text-[#D9B779]" aria-hidden="true" />
            )}
            <span>{dynamicAccentEnabled ? 'Auto-shift: On' : 'Stable theme'}</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
