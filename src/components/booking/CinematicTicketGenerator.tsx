import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  FastForward,
  Printer,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { formatINR } from '../../domain/bookingMath';
import { getMovieAccentPalette } from '../../utils/moviePalette';
import { PosterImage } from '../common/CineScopeLogo';
import {
  ImaxFrameIcon,
  TicketStubIcon,
} from '../icons/CineScopeIcons';
import { emitParticleReformation } from '../interaction/CinemaDisintegrationCanvas';
import { MagneticButton } from '../motion/CinemaMotion';

export interface TicketCategoryBreakdownItem {
  areaName: string;
  unitPrice: number;
  labels: string[];
  subtotal: number;
}

export interface TicketPreviewData {
  movieId: string;
  movieTitle: string;
  moviePosterUrl?: string | null;
  language: string;
  format: string;
  cinemaName: string;
  cinemaLocality?: string | null;
  screenName?: string | null;
  date: string;
  startTime12: string;
  seatLabels: string[];
  categoryGroups: TicketCategoryBreakdownItem[];
  ticketSubtotal: number;
}

interface CinematicTicketGeneratorProps {
  data: TicketPreviewData;
  onEditSeats: () => void;
  onContinueToPayment: () => void;
}

type GeneratorStage = 'warming' | 'printing' | 'cutting' | 'ready';

// Deterministic non-scannable preview barcode stripe widths (decorative preview pattern only)
const PREVIEW_BAR_WIDTHS = [
  2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 1,
  1, 3, 2, 1, 2, 1, 3, 1, 2, 2, 1, 2,
];

/**
 * CineScope Realistic Box-Office Thermal Ticket Dispenser & Printed Billing Slip.
 *
 * Physically models a cinema counter thermal kiosk:
 * - Brushed gunmetal dispenser head with recessed black paper mouth, metallic serrated
 *   tear bar, live spinning feed rollers, dot-matrix machine LCD readout, and status LED.
 * - Real warm-ivory thermal paper ticket + itemized billing receipt feeding step-by-step
 *   directly out of the dark slot mouth with realistic cast lip shadow, circular tear
 *   perforations, monospace tabular receipt rows, and zigzag serrated sawtooth tear edge.
 *
 * STRICT BOOKING HONESTY RULE:
 * - Clearly stamped `BOOKING PREVIEW · PAYMENT REQUIRED` before real payment succeeds.
 * - Never fabricates confirmed PNR/booking IDs or claims seats are held/paid.
 */
export const CinematicTicketGenerator: React.FC<CinematicTicketGeneratorProps> = ({
  data,
  onEditSeats,
  onContinueToPayment,
}) => {
  const prefersReduced = useReducedMotion();
  const isCompactViewport =
    typeof window !== 'undefined' ? window.innerWidth < 640 : false;

  const [printRunKey, setPrintRunKey] = useState<number>(0);
  const [stage, setStage] = useState<GeneratorStage>(() =>
    prefersReduced ? 'ready' : 'warming',
  );
  const [skipped, setSkipped] = useState<boolean>(Boolean(prefersReduced));
  const [printProgressPct, setPrintProgressPct] = useState<number>(() =>
    prefersReduced ? 100 : 0,
  );

  const palette = useMemo(
    () =>
      getMovieAccentPalette({
        districtMovieId: data.movieId,
        title: data.movieTitle,
        genres: [],
      }),
    [data.movieId, data.movieTitle],
  );

  const isImax = /\bimax\b/i.test(data.format);
  const ticketSurfaceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReduced || skipped) {
      setStage('ready');
      setPrintProgressPct(100);
      return;
    }

    setStage('warming');
    setPrintProgressPct(0);

    const tStartFeed = isCompactViewport ? 220 : 280;
    const tCut = isCompactViewport ? 1480 : 1960;
    const tReady = isCompactViewport ? 1820 : 2380;

    // Stepped thermal print-line cadence so the LCD progress matches the stepped paper feed
    const stepPercents = [18, 36, 55, 74, 92, 100];
    const stepTimers: number[] = [];

    const idStart = window.setTimeout(() => {
      setStage('printing');
      const feedSpan = tCut - tStartFeed;
      stepPercents.forEach((pct, idx) => {
        const delay = Math.round(((idx + 1) / stepPercents.length) * feedSpan);
        const tid = window.setTimeout(() => setPrintProgressPct(pct), delay);
        stepTimers.push(tid);
      });
    }, tStartFeed);

    const idCut = window.setTimeout(() => {
      setStage('cutting');
    }, tCut);

    const idReady = window.setTimeout(() => {
      setStage('ready');
      setPrintProgressPct(100);
      emitParticleReformation({
        element: ticketSurfaceRef.current,
        colors: [palette.accent, '#D9B779', '#71B8A4'],
        count: 18,
      });
    }, tReady);

    return () => {
      window.clearTimeout(idStart);
      window.clearTimeout(idCut);
      window.clearTimeout(idReady);
      stepTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [prefersReduced, skipped, isCompactViewport, printRunKey, palette.accent]);

  const handleSkip = () => {
    setSkipped(true);
    setStage('ready');
    setPrintProgressPct(100);
  };

  const handleReprint = () => {
    setSkipped(false);
    setPrintRunKey((k) => k + 1);
  };

  const isPrinting = stage === 'warming' || stage === 'printing' || stage === 'cutting';
  const rollersSpinning = stage === 'printing';

  const lcdMessage =
    stage === 'warming'
      ? 'THERMAL HEAD READY · LOADING STOCK'
      : stage === 'printing'
        ? `PRINTING SLIP · ${String(printProgressPct).padStart(3, '0')}%`
        : stage === 'cutting'
          ? 'PERFORATING · READY TO TEAR'
          : 'SLIP EJECTED · AWAITING PAYMENT';

  // Stepped mechanical thermal feed keyframes (mimics stepper-motor feed lines)
  const feedAnimateY =
    stage === 'warming'
      ? '-96%'
      : stage === 'printing'
        ? ['-96%', '-78%', '-75%', '-54%', '-51%', '-30%', '-27%', '-6%', '0%']
        : '0%';

  const slipNumber = useMemo(() => {
    let hash = 0;
    const raw = `${data.movieId}-${data.startTime12}-${data.seatLabels.join('')}`;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash * 31 + raw.charCodeAt(i)) % 9000;
    }
    return `PRV-${String(1000 + Math.abs(hash))}`;
  }, [data.movieId, data.startTime12, data.seatLabels]);

  return (
    <div
      ref={ticketSurfaceRef}
      data-testid="cinematic-ticket-generator"
      data-generator-stage={stage}
      data-trail-zone="disabled"
      className="max-w-2xl mx-auto py-2 sm:py-4 space-y-6"
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onEditSeats}
          data-testid="ticket-back-seats-top-btn"
          className="cinema-btn min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.1] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5 hover:border-[#FF6B61]/60"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Edit seats</span>
        </button>

        <div className="flex items-center gap-2">
          {isPrinting ? (
            <button
              type="button"
              onClick={handleSkip}
              data-testid="skip-ticket-animation-btn"
              className="cinema-btn min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.1] text-xs font-semibold text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] inline-flex items-center gap-1.5"
            >
              <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Skip print</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleReprint}
                data-testid="reprint-ticket-preview-btn"
                className="cinema-btn min-h-[34px] px-3 rounded-xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.1] text-[11px] font-semibold text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reprint</span>
              </button>
              <span
                data-testid="ticket-preview-status-badge"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E5B36B]/14 border border-[#E5B36B]/40 text-[11px] font-mono font-semibold text-[#945B13] dark:text-[#E5B36B]"
              >
                <span>BOOKING PREVIEW · PAYMENT REQUIRED</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* PHYSICAL CINEMA BOX-OFFICE THERMAL TICKET MACHINE */}
      <section
        data-testid={isPrinting ? 'ticket-dispenser-animation' : 'booking-ticket-preview'}
        aria-label="Cinema box-office thermal ticket dispenser and booking preview slip"
        className="flex flex-col items-center"
      >
        {/* 1. Brushed Anodized Gunmetal Ticket Dispenser Head */}
        <div className="thermal-machine-chassis relative z-20 w-full max-w-[490px] rounded-t-[24px] rounded-b-[16px] border border-white/[0.12] px-4 sm:px-6 pt-4 pb-5">
          {/* Corner brushed-steel mechanical hex fasteners */}
          <span
            aria-hidden="true"
            className="absolute top-3 left-3 w-2 h-2 rounded-full bg-[#3A404E] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]"
          />
          <span
            aria-hidden="true"
            className="absolute top-3 right-3 w-2 h-2 rounded-full bg-[#3A404E] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]"
          />

          {/* Machine Top Brand Plate + Dot-Matrix LCD Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="inline-flex items-center gap-2 text-[#E6E2D8]">
              <span className="w-6 h-6 rounded-md bg-white/[0.06] border border-white/[0.1] flex items-center justify-center">
                <Printer className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#F3EEE5]">
                  CINESCOPE POS · K-04
                </div>
                <div className="font-mono text-[9px] tracking-widest text-[#8E95A5]">
                  THERMAL BOX-OFFICE DISPENSER
                </div>
              </div>
            </div>

            {/* Hardware Status LED + Dot-Matrix LCD Screen */}
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full transition-colors duration-300 ${
                  stage === 'ready'
                    ? 'bg-[#65B995] shadow-[0_0_8px_rgba(101,185,149,0.8)]'
                    : 'bg-[#E5B36B] shadow-[0_0_8px_rgba(229,179,107,0.85)]'
                }`}
              />
              <div className="px-2.5 py-1 rounded-md bg-[#0B120E] border border-[#22342A] shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] font-mono text-[9.5px] font-semibold tracking-wider text-[#7EE2B8] tabular-nums">
                {lcdMessage}
              </div>
            </div>
          </div>

          {/* Recessed Matte-Black Paper Ejection Mouth with Feed Rollers & Serrated Tear Bar */}
          <div className="thermal-dispenser-mouth relative rounded-xl border border-white/[0.08] px-3 pt-2 pb-1.5 overflow-hidden">
            {/* Internal mechanical rubber feed roller bar */}
            <div
              aria-hidden="true"
              className={`h-2 w-full rounded-full opacity-75 ${
                rollersSpinning ? 'thermal-roller-active' : 'thermal-roller-idle'
              }`}
            />
            {/* Metallic serrated tear-off teeth along slot mouth */}
            <div aria-hidden="true" className="thermal-tear-bar mt-1 -mx-3" />
          </div>
        </div>

        {/* 2. Physical Paper Ejection Mask — Paper Physically Feeds Out From Inside the Slot */}
        <div className="relative z-10 w-full max-w-[438px] -mt-2.5 px-2 sm:px-3 overflow-hidden">
          <motion.div
            key={`thermal-paper-run-${printRunKey}`}
            initial={prefersReduced ? { y: '0%' } : { y: '-96%' }}
            animate={{ y: feedAnimateY }}
            transition={
              prefersReduced
                ? { duration: 0.01 }
                : stage === 'printing'
                  ? {
                      duration: isCompactViewport ? 1.24 : 1.66,
                      times: [0, 0.14, 0.19, 0.42, 0.48, 0.72, 0.78, 0.94, 1],
                      ease: 'linear',
                    }
                  : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            }
            className="will-change-transform pb-5"
          >
            {/* REAL THERMAL PAPER TICKET + ITEMIZED BILLING SLIP */}
            <article className="thermal-paper-slip border-x border-[#DED6C5]">
              {/* Top Slot Shadow Lip (casts depth from the metal dispenser mouth onto the paper) */}
              <div
                aria-hidden="true"
                className="h-4 w-full bg-gradient-to-b from-black/28 via-black/8 to-transparent"
              />

              {/* Thermal Receipt Masthead */}
              <div className="px-5 sm:px-6 pt-1 pb-3.5 text-center border-b border-dashed border-[#B7AEA0]">
                <div className="inline-flex items-center justify-center gap-1.5 font-mono text-xs font-extrabold tracking-[0.26em] text-[#15171C]">
                  <TicketStubIcon className="w-3.5 h-3.5 text-[#C9382F]" />
                  <span>CINESCOPE CINEMAS</span>
                </div>
                <p
                  data-testid="ticket-cinema-name"
                  className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#262932] mt-1"
                >
                  {data.cinemaName}
                </p>
                {(data.screenName || data.cinemaLocality) && (
                  <p className="font-mono text-[10px] text-[#5C606D] mt-0.5">
                    {[data.screenName, data.cinemaLocality].filter(Boolean).join(' · ')}
                  </p>
                )}
                <div className="mt-2 flex items-center justify-between font-mono text-[9.5px] text-[#6A6E7A] uppercase">
                  <span>SLIP #{slipNumber}</span>
                  <span>ADMIT {String(data.seatLabels.length).padStart(2, '0')}</span>
                  <span>{data.date}</span>
                </div>
              </div>

              {/* Upper Admit Stub: Crisp Poster + Movie Title + Showtime Stamp */}
              <div className="px-5 sm:px-6 py-4 flex items-start gap-4">
                <div className="w-[68px] sm:w-[76px] aspect-[2/3] rounded-md overflow-hidden bg-[#181A20] border border-[#D4CBB8] shadow-sm shrink-0">
                  <PosterImage
                    src={data.moviePosterUrl || ''}
                    alt={data.movieTitle}
                    title={data.movieTitle}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#6A6E7A]">
                        ADMIT TICKET
                      </span>
                      {isImax ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#181A20] text-[#E6C57A] font-mono text-[9px] font-bold tracking-wider">
                          <ImaxFrameIcon className="w-2.5 h-2.5" />
                          <span>{data.format}</span>
                        </span>
                      ) : (
                        data.format && (
                          <span className="px-1.5 py-0.5 rounded border border-[#BFB6A5] font-mono text-[9px] font-bold text-[#262932]">
                            {data.format}
                          </span>
                        )
                      )}
                      {data.language && (
                        <span className="font-mono text-[10px] font-semibold text-[#555966]">
                          · {data.language}
                        </span>
                      )}
                    </div>
                    <h1
                      data-testid="ticket-movie-title"
                      className="font-display text-lg sm:text-xl font-extrabold tracking-[-0.02em] leading-snug text-[#14161B]"
                    >
                      {data.movieTitle}
                    </h1>
                  </div>

                  {/* Date & Showtime Thermal Stamp Boxes */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div className="border border-[#CFC6B5] rounded px-2.5 py-1.5 bg-[#F5EFE2]/70">
                      <div className="font-mono text-[9px] uppercase tracking-wider text-[#6A6E7A]">
                        DATE
                      </div>
                      <div
                        data-testid="ticket-date"
                        className="font-mono text-xs font-bold text-[#15171C] tabular-nums"
                      >
                        {data.date}
                      </div>
                    </div>
                    <div className="border border-[#181A20] rounded px-2.5 py-1.5 bg-[#181A20] text-[#FAF6EC]">
                      <div className="font-mono text-[9px] uppercase tracking-wider text-[#D9B779]">
                        SHOWTIME
                      </div>
                      <div
                        data-testid="ticket-showtime"
                        className="font-mono text-xs font-bold tabular-nums"
                      >
                        {data.startTime12}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bold Stamped Seat Numbers Block */}
              <div className="px-5 sm:px-6 pb-4">
                <div className="rounded border border-[#CFC6B5] bg-[#F4EDE0]/80 px-3.5 py-2.5">
                  <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-wider text-[#5C606D] mb-1.5">
                    <span>
                      SEATS ASSIGNED ({data.seatLabels.length})
                    </span>
                    <span>{data.screenName || 'AUDITORIUM'}</span>
                  </div>
                  <div
                    data-testid="ticket-seat-list"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {data.seatLabels.map((label) => (
                      <span
                        key={label}
                        className="inline-flex items-center px-2.5 py-1 rounded bg-[#181A20] text-[#FAF6EC] font-mono text-xs font-bold tracking-wider"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Physical Circular Perforation Tear Line */}
              <div className="relative flex items-center my-0.5" aria-hidden="true">
                <span className="w-3.5 h-6 rounded-r-full bg-[#F6F4EF] dark:bg-[#15171C] border-y border-r border-[#D6CEBE] -ml-[1px] shrink-0" />
                <div className="flex-1 border-t-2 border-dashed border-[#B7AEA0] mx-1.5" />
                <span className="w-3.5 h-6 rounded-l-full bg-[#F6F4EF] dark:bg-[#15171C] border-y border-l border-[#D6CEBE] -mr-[1px] shrink-0" />
              </div>

              {/* Lower Itemized Thermal Billing Slip */}
              <div className="px-5 sm:px-6 py-4 font-mono text-[11px] text-[#22252E] space-y-2.5">
                <div className="flex items-center justify-between text-[9.5px] uppercase tracking-[0.16em] text-[#6A6E7A] pb-1 border-b border-[#D8D0C0]">
                  <span>ITEMIZED BILLING SLIP</span>
                  <span>AMT (INR)</span>
                </div>

                <div className="space-y-1.5">
                  {data.categoryGroups.map((grp) => (
                    <div
                      key={`${grp.areaName}-${grp.unitPrice}`}
                      className="flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#15171C] uppercase truncate">
                          {grp.labels.length}× {grp.areaName}
                        </div>
                        <div className="text-[10px] text-[#5C606D]">
                          @ {formatINR(grp.unitPrice)} · [{grp.labels.join(', ')}]
                        </div>
                      </div>
                      <span className="font-bold tabular-nums shrink-0 text-[#15171C]">
                        {formatINR(grp.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-dashed border-[#BFB6A5] space-y-1 text-[10.5px]">
                  <div className="flex items-center justify-between text-[#525663]">
                    <span>TICKET SUBTOTAL</span>
                    <span className="tabular-nums font-semibold text-[#181A20]">
                      {formatINR(data.ticketSubtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#6A6E7A]">
                    <span>CONV. FEE &amp; GST</span>
                    <span>AT PARTNER CHECKOUT</span>
                  </div>
                </div>

                {/* Double-Ruled Receipt Grand Total */}
                <div className="py-2 border-y-2 border-double border-[#262932] flex items-baseline justify-between">
                  <span className="text-xs font-extrabold tracking-wider text-[#15171C]">
                    PREVIEW TOTAL
                  </span>
                  <span
                    data-testid="ticket-total-price"
                    className="text-lg font-extrabold tabular-nums text-[#15171C]"
                  >
                    {formatINR(data.ticketSubtotal)}
                  </span>
                </div>

                {/* Rubber Stamp Status Box + Unconfirmed Thermal Barcode */}
                <div className="pt-1.5 flex items-center justify-between gap-3">
                  <div className="inline-block border-2 border-[#B4463C]/80 rounded px-2 py-1 -rotate-2">
                    <div className="text-[9px] font-extrabold tracking-[0.14em] text-[#A83228] leading-tight">
                      UNPAID PREVIEW
                    </div>
                    <div className="text-[8px] font-bold tracking-wider text-[#6A6E7A] leading-tight">
                      PAYMENT REQUIRED
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <div
                      aria-hidden="true"
                      className="flex items-stretch h-8 gap-[1.5px] opacity-80"
                    >
                      {PREVIEW_BAR_WIDTHS.map((w, i) => (
                        <span
                          key={i}
                          className="bg-[#181A20]"
                          style={{ width: `${w}px` }}
                        />
                      ))}
                    </div>
                    <span className="text-[8.5px] tracking-[0.18em] text-[#6A6E7A]">
                      {slipNumber} · NOT FOR ENTRY
                    </span>
                  </div>
                </div>
              </div>
            </article>

            {/* Realistic Zigzag Sawtooth Serrated Tear-Off Bottom Edge */}
            <div aria-hidden="true" className="thermal-serrated-bottom" />
          </motion.div>
        </div>
      </section>

      {/* Checkout Action Panel (shown smoothly once slip is ejected, or always accessible) */}
      <motion.div
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
        animate={{ opacity: isPrinting ? 0.55 : 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="max-w-[490px] mx-auto rounded-2xl p-4 sm:p-5 bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.09] space-y-3.5 shadow-sm"
      >
        <div className="flex items-start gap-2.5 text-xs text-[#4D515E] dark:text-[#B1B4BC]">
          <ShieldCheck
            className="w-4 h-4 shrink-0 mt-0.5 text-[#65B995]"
            aria-hidden="true"
          />
          <span>
            This is a <strong className="text-[#1A1C22] dark:text-[#F3EEE5]">live booking preview</strong>.
            No seats are held or charged yet — a confirmed ticket &amp; entry QR are only issued
            after payment succeeds.
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <MagneticButton
            type="button"
            maxPull={6}
            onClick={onContinueToPayment}
            data-testid="ticket-continue-payment-btn"
            className="cinema-btn cinema-cta-sweep flex-1 min-h-[48px] px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm hover:brightness-95 transition-all"
            style={{
              backgroundColor: palette.accent,
              color: palette.inkOnAccent,
            }}
          >
            <span>Continue to Payment · {formatINR(data.ticketSubtotal)}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </MagneticButton>

          <button
            type="button"
            onClick={onEditSeats}
            data-testid="ticket-edit-seats-btn"
            className="min-h-[48px] px-4 rounded-xl bg-[#F6F4EF] dark:bg-[#151820] border border-[#E2DFD7] dark:border-white/[0.1] hover:border-[#FF6B61]/55 text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5] transition-colors"
          >
            Edit Seats
          </button>
        </div>
      </motion.div>
    </div>
  );
};
