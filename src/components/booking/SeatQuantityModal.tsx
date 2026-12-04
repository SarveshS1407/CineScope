import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Minus, Plus, RefreshCw, X } from 'lucide-react';
import { formatINR } from '../../domain/bookingMath';
import { buildSeatGroupPreviewLayout } from '../../utils/cinemaMotionEngine';
import {
  BrokenFilmIcon,
  CinemaClockIcon,
  CinemaScreenIcon,
  FilmReelIcon,
  ImaxFrameIcon,
  TheatreBuildingIcon,
  TicketStubIcon,
} from '../icons/CineScopeIcons';

export interface SeatQuantityShowSummary {
  showtimeId: string;
  cinemaId: string;
  cinemaName: string;
  cinemaLocality?: string | null;
  movieId: string;
  movieTitle: string;
  moviePosterUrl?: string | null;
  date: string;
  startTime12: string;
  startTime24: string;
  language: string;
  format: string;
  screenName: string;
  minPrice: number | null;
  availableSeats: number | null;
}

interface SeatQuantityModalProps {
  open: boolean;
  show: SeatQuantityShowSummary | null;
  initialQuantity?: number;
  loading?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirmChooseSeats: (quantity: number) => void;
  onRetry?: (quantity: number) => void;
}

/**
 * Crisp miniature cinema armchair SVG for the interactive seat-group preview.
 */
const PreviewCinemaChair: React.FC<{
  index: number;
  size: 'lg' | 'md' | 'sm';
  paired?: boolean;
}> = ({ index, size, paired }) => {
  const dims =
    size === 'lg' ? 'w-10 h-10' : size === 'md' ? 'w-9 h-9' : 'w-7 h-7';

  return (
    <span
      data-testid="preview-seat-icon"
      data-seat-index={index}
      className={`relative inline-flex items-center justify-center ${dims} select-none`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="w-full h-full drop-shadow-xs" fill="none">
        {/* Backrest */}
        <rect
          x="6"
          y="4"
          width="24"
          height="20"
          rx="6"
          fill="var(--cs-session-accent, #FF6B61)"
        />
        {/* Subtle cushion highlight */}
        <rect
          x="10"
          y="7"
          width="16"
          height="4"
          rx="2"
          fill="#FFFFFF"
          fillOpacity="0.28"
        />
        {/* Armrests */}
        <rect
          x="3"
          y="15"
          width="4"
          height="12"
          rx="2"
          fill={paired ? '#D9B779' : '#242831'}
          className="dark:fill-[#D9B779]"
        />
        <rect
          x="29"
          y="15"
          width="4"
          height="12"
          rx="2"
          fill={paired ? '#D9B779' : '#242831'}
          className="dark:fill-[#D9B779]"
        />
        {/* Cushion seat base */}
        <rect
          x="7"
          y="25"
          width="22"
          height="6"
          rx="2.5"
          fill="#242831"
          className="dark:fill-[#F3EEE5]"
          fillOpacity="0.88"
        />
      </svg>
    </span>
  );
};

export const SeatQuantityModal: React.FC<SeatQuantityModalProps> = ({
  open,
  show,
  initialQuantity = 2,
  loading = false,
  errorMessage = null,
  onClose,
  onConfirmChooseSeats,
  onRetry,
}) => {
  const prefersReduced = useReducedMotion();

  const maxAllowed = Math.max(
    1,
    Math.min(
      10,
      show?.availableSeats !== null &&
        show?.availableSeats !== undefined &&
        show.availableSeats > 0
        ? show.availableSeats
        : 10,
    ),
  );

  const [quantity, setQuantity] = useState<number>(() =>
    Math.max(1, Math.min(maxAllowed, initialQuantity)),
  );

  useEffect(() => {
    if (open && show) {
      const boundedMax = Math.max(
        1,
        Math.min(
          10,
          show.availableSeats !== null && show.availableSeats > 0
            ? show.availableSeats
            : 10,
        ),
      );
      setQuantity(Math.max(1, Math.min(boundedMax, initialQuantity)));
    }
  }, [open, show?.showtimeId, initialQuantity, show?.availableSeats]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onClose]);

  const previewLayout = useMemo(
    () => buildSeatGroupPreviewLayout(quantity),
    [quantity],
  );

  if (!open || !show) return null;

  const isImax = /\bimax\b/i.test(show.format);
  const quickCounts = [1, 2, 3, 4, 5, 6].filter((n) => n <= maxAllowed);
  const estimatedStartingTotal =
    show.minPrice !== null && show.minPrice > 0 ? show.minPrice * quantity : null;

  const decrement = () => setQuantity((q) => Math.max(1, q - 1));
  const increment = () => setQuantity((q) => Math.min(maxAllowed, q + 1));

  const modalNode = (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#0D0F14]/72 backdrop-blur-[2px] p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seat-quantity-modal-title"
      data-testid="seat-quantity-modal"
      data-trail-zone="disabled"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="cinema-modal-enter w-full sm:max-w-md rounded-t-[26px] sm:rounded-[26px] bg-white dark:bg-[#242831] border-t sm:border border-[#E6E3DC] dark:border-[#333946] shadow-2xl overflow-hidden">
        {/* Cinema Midnight Accent Top Bar */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full"
          style={{
            background:
              'linear-gradient(90deg, var(--cs-session-accent, #FF6B61) 0%, #D9B779 65%, #71B8A4 100%)',
          }}
        />

        {/* Header */}
        <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--cs-session-accent-soft, rgba(255, 107, 97, 0.14))',
                color: 'var(--cs-session-accent, #FF6B61)',
              }}
            >
              <TicketStubIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="seat-quantity-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-[#1A1C22] dark:text-[#F3EEE5] leading-tight"
              >
                How many seats do you need?
              </h2>
              <p className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC] mt-0.5 truncate">
                {show.movieTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close seat quantity selector"
            className="w-8 h-8 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] flex items-center justify-center shrink-0 transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Compact Real Screening Summary */}
        <div className="mx-5 px-3.5 py-2.5 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] space-y-1 text-xs">
          <div className="flex items-center gap-2 text-[#1A1C22] dark:text-[#F3EEE5] font-semibold">
            <TheatreBuildingIcon className="w-3.5 h-3.5 text-[#D9B779] shrink-0" />
            <span className="truncate">{show.cinemaName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#4D515E] dark:text-[#B1B4BC]">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
              <CinemaClockIcon className="w-3.5 h-3.5 text-[#FF6B61]" />
              {show.startTime12} · {show.date}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                isImax
                  ? 'px-1.5 py-0.5 rounded bg-[#D9B779] text-[#15171C] font-mono text-[10px]'
                  : 'text-[#1A1C22] dark:text-[#F3EEE5]'
              }`}
            >
              {isImax ? (
                <ImaxFrameIcon className="w-3 h-3" />
              ) : (
                <CinemaScreenIcon className="w-3.5 h-3.5 text-[#71B8A4]" />
              )}
              {show.format}
            </span>
            <span>{show.language}</span>
            {show.screenName && (
              <span className="text-[11px] text-[#737887] dark:text-[#858B96]">
                · {show.screenName}
              </span>
            )}
          </div>
        </div>

        {/* Interactive Animated Visual Seat-Group Preview */}
        <div className="px-5 pt-4 pb-2 space-y-4">
          <div
            data-testid="seat-group-preview"
            data-seat-count={quantity}
            className="relative rounded-2xl px-4 pt-3 pb-3.5 bg-[#FAF9F5] dark:bg-[#15171C] border border-[#E6E3DC] dark:border-[#333946] flex flex-col items-center justify-between min-h-[126px] overflow-hidden"
          >
            {/* Subtle Miniature Cinema Screen Arc */}
            <div className="w-40 flex flex-col items-center gap-0.5" aria-hidden="true">
              <svg viewBox="0 0 180 16" className="w-full h-3.5" fill="none">
                <path
                  d="M12 12 Q90 2 168 12"
                  stroke="var(--cs-session-accent, #FF6B61)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  opacity="0.78"
                />
              </svg>
              <span className="text-[9px] font-mono uppercase tracking-[0.24em] text-[#737887] dark:text-[#858B96]">
                Screen
              </span>
            </div>

            {/* Deterministic Animated Cinema Chair Grouping */}
            <div className="py-2 flex flex-col items-center gap-1.5">
              {previewLayout.rows.map((row) => (
                <div
                  key={`preview-row-${row.rowLabel}`}
                  className="relative flex items-center justify-center gap-1.5"
                >
                  {row.paired && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-1 h-1 rounded-full bg-[#D9B779]/40"
                    />
                  )}
                  <AnimatePresence initial={false} mode="popLayout">
                    {row.seatIndices.map((seatIndex) => (
                      <motion.div
                        key={`chair-${seatIndex}`}
                        layout={!prefersReduced}
                        initial={
                          prefersReduced
                            ? { opacity: 1 }
                            : { opacity: 0, scale: 0.55, y: 10 }
                        }
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={
                          prefersReduced
                            ? { opacity: 0 }
                            : { opacity: 0, scale: 0.55, y: -8 }
                        }
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 26,
                        }}
                      >
                        <PreviewCinemaChair
                          index={seatIndex}
                          size={previewLayout.count <= 3 ? 'lg' : previewLayout.count <= 6 ? 'md' : 'sm'}
                          paired={row.paired}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              ))}
            </div>

            {/* Live Group Description */}
            <div className="flex items-center gap-2 text-[11px]">
              <span
                className="font-semibold"
                style={{ color: 'var(--cs-session-accent-text, #D9B779)' }}
              >
                {previewLayout.title}
              </span>
              <span className="text-[#858B96]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#4D515E] dark:text-[#B1B4BC]">
                {previewLayout.subtitle}
              </span>
            </div>
          </div>

          {/* Stepper Controls with Animated Count */}
          <div className="flex items-center justify-center gap-5">
            <button
              type="button"
              data-testid="seat-qty-minus"
              onClick={decrement}
              disabled={loading || quantity <= 1}
              aria-label="Decrease seat quantity"
              className="cinema-btn w-12 h-12 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#FF6B61] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center"
            >
              <Minus className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="min-w-[92px] text-center">
              <div className="h-9 flex items-center justify-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={quantity}
                    data-testid="seat-qty-value"
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.88 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.88 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="font-mono text-3xl font-bold text-[#1A1C22] dark:text-[#F3EEE5] tabular-nums"
                  >
                    {quantity}
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="text-[11px] font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                {quantity === 1 ? 'seat selected' : 'seats selected'}
              </div>
            </div>

            <button
              type="button"
              data-testid="seat-qty-plus"
              onClick={increment}
              disabled={loading || quantity >= maxAllowed}
              aria-label="Increase seat quantity"
              className="cinema-btn w-12 h-12 rounded-2xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#FF6B61] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Quick 1–6 Tactile Seat Count Buttons */}
          {quickCounts.length > 1 && (
            <div
              className="grid grid-cols-6 gap-1.5"
              role="group"
              aria-label="Quick seat quantity selection"
            >
              {quickCounts.map((n) => {
                const active = quantity === n;
                return (
                  <button
                    key={n}
                    type="button"
                    data-testid={`seat-qty-preset-${n}`}
                    aria-pressed={active}
                    disabled={loading}
                    onClick={() => setQuantity(n)}
                    className={`cinema-btn min-h-[46px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                      active
                        ? 'border-transparent shadow-sm'
                        : 'bg-[#F6F4EF] dark:bg-[#1C1F25] border-[#E6E3DC] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#FF6B61]/60'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                            color: 'var(--cs-session-accent-ink, #15171C)',
                          }
                        : undefined
                    }
                  >
                    <span className="font-mono text-xs font-bold leading-none">{n}</span>
                    <span className="flex items-center gap-[2px]" aria-hidden="true">
                      {Array.from({ length: Math.min(n, 4) }).map((_, dotIdx) => (
                        <span
                          key={dotIdx}
                          className={`w-1 h-1 rounded-full ${
                            active
                              ? 'bg-current opacity-85'
                              : 'bg-[#858B96] dark:bg-[#6E7585]'
                          }`}
                        />
                      ))}
                      {n > 4 && <span className="text-[8px] font-bold leading-none">+</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Real Availability & Actual Starting Price Note */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4D515E] dark:text-[#B1B4BC] pt-2.5 cinema-ticket-perforation">
            <span>
              {show.availableSeats !== null && show.availableSeats > 0
                ? `${show.availableSeats} seats open · max ${maxAllowed}`
                : `Up to ${maxAllowed} seats per order`}
            </span>
            {show.minPrice !== null && show.minPrice > 0 && estimatedStartingTotal !== null && (
              <span className="font-mono font-semibold tabular-nums text-[#1A1C22] dark:text-[#F3EEE5]">
                From {formatINR(show.minPrice)} · Est. {formatINR(estimatedStartingTotal)}+
              </span>
            )}
          </div>

          {/* Error / Unavailable State */}
          {errorMessage && (
            <div
              role="alert"
              data-testid="seat-qty-error"
              className="p-3 rounded-xl bg-[#E87878]/14 border border-[#E87878]/45 text-xs text-[#1A1C22] dark:text-[#F3EEE5] flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <BrokenFilmIcon className="w-4 h-4 text-[#E87878] shrink-0" />
                <span>{errorMessage}</span>
              </div>
              {onRetry && (
                <button
                  type="button"
                  data-testid="seat-qty-retry-btn"
                  disabled={loading}
                  onClick={() => onRetry(quantity)}
                  className="shrink-0 min-h-[30px] px-2.5 rounded-lg bg-white dark:bg-[#2A2F38] border border-[#E6E3DC] dark:border-[#333946] text-[11px] font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1 hover:border-[#FF6B61]"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        {/* Primary Action */}
        <div className="px-5 pt-2 pb-5">
          <button
            type="button"
            data-testid="choose-seats-btn"
            disabled={loading}
            onClick={() => onConfirmChooseSeats(quantity)}
            className="cinema-btn cinema-cta-sweep w-full min-h-[48px] rounded-xl disabled:opacity-65 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm hover:brightness-95 transition-all"
            style={{
              backgroundColor: 'var(--cs-session-accent, #FF6B61)',
              color: 'var(--cs-session-accent-ink, #15171C)',
            }}
          >
            {loading ? (
              <>
                <FilmReelIcon className="w-4 h-4 cinema-reel-spin" />
                <span>Opening live seat map…</span>
              </>
            ) : (
              <>
                <TicketStubIcon className="w-4 h-4" />
                <span>
                  Choose {quantity} {quantity === 1 ? 'Seat' : 'Seats'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalNode, document.body)
    : modalNode;
};
