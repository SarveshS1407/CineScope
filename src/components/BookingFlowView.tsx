import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Building2,
  Trash2,
} from 'lucide-react';
import type {
  AuditoriumSpec,
  Booking,
  Cinema,
  Movie,
  Seat3D,
  SeatRevalidationResponse,
  Show,
} from '../domain/types';
import { calculateBookingPrice, formatINR } from '../domain/bookingMath';
import {
  confirmBookingOnServer,
  revalidateSeatsBeforeBooking,
  simulatedRazorpayProvider,
} from '../services/providers';
import { CineScopeLogo, PosterImage, QrTicketSvg } from './common/CineScopeLogo';

interface BookingFlowViewProps {
  movie: Movie;
  cinema: Cinema;
  show: Show;
  auditorium: AuditoriumSpec;
  initialSeats: Seat3D[];
  sessionId: string;
  userId: string;
  onBackToAuditorium: () => void;
  onBookingConfirmed: (booking: Booking) => void;
  onGoToBookings: () => void;
  onGoHome: () => void;
}

type FlowStep = 'SUMMARY' | 'PAYMENT' | 'CONFIRMATION';

export const BookingFlowView: React.FC<BookingFlowViewProps> = ({
  movie,
  cinema,
  show,
  auditorium,
  initialSeats,
  sessionId,
  userId,
  onBackToAuditorium,
  onBookingConfirmed,
  onGoToBookings,
  onGoHome,
}) => {
  const [step, setStep] = useState<FlowStep>('SUMMARY');
  const [seats, setSeats] = useState<Seat3D[]>(initialSeats);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');
  const [upiId, setUpiId] = useState('cinema.fan@upi');
  const [cardLabel, setCardLabel] = useState('Demo Test Card · 4242');
  const [bankName, setBankName] = useState('HDFC Bank (Demo)');
  const [processing, setProcessing] = useState(false);
  const [revalidating, setRevalidating] = useState(false);
  const [revalidation, setRevalidation] = useState<SeatRevalidationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const breakdown = useMemo(() => calculateBookingPrice(seats), [seats]);

  const runSeatRevalidation = async (targetSeats: Seat3D[]) => {
    if (targetSeats.length === 0) return null;
    setRevalidating(true);
    setError(null);
    try {
      const result = await revalidateSeatsBeforeBooking({
        showId: show.id,
        seatIds: targetSeats.map((s) => s.id),
        sessionId,
      });
      setRevalidation(result);
      if (!result.available) {
        setError(
          result.message ||
            'Selected seats or screening status changed. Please review before booking.',
        );
      }
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revalidate seat availability.');
      return null;
    } finally {
      setRevalidating(false);
    }
  };

  useEffect(() => {
    void runSeatRevalidation(seats);
  }, [show.id, seats.map((s) => s.id).join(',')]);

  const handleRemoveSeat = (seatId: string) => {
    const next = seats.filter((s) => s.id !== seatId);
    setSeats(next);
    if (next.length === 0) {
      onBackToAuditorium();
    }
  };

  const handleProceedToPayment = async () => {
    const check = await runSeatRevalidation(seats);
    if (check && !check.available) return;
    setStep('PAYMENT');
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (seats.length === 0) return;

    const identifier =
      paymentMethod === 'UPI' ? upiId : paymentMethod === 'CARD' ? cardLabel : bankName;
    if (!identifier.trim()) {
      setError('Enter a valid demonstration payment identifier before confirming.');
      return;
    }

    setProcessing(true);
    setError(null);
    try {
      // Mandatory live pre-booking seat & price revalidation right before payment handoff
      const preCheck = await runSeatRevalidation(seats);
      if (!preCheck || !preCheck.available) {
        setProcessing(false);
        return;
      }

      const intent = await simulatedRazorpayProvider.simulateCheckout({
        amountInr: breakdown.totalAmount,
        method: paymentMethod,
        identifier,
      });

      const { booking } = await confirmBookingOnServer({
        showId: show.id,
        seatIds: seats.map((s) => s.id),
        sessionId,
        userId,
        simulatedPaymentToken: intent.simulatedPaymentToken,
        paymentMethodLabel: intent.methodLabel,
      });

      setConfirmedBooking(booking);
      onBookingConfirmed(booking);
      setStep('CONFIRMATION');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete booking.');
    } finally {
      setProcessing(false);
    }
  };

  if (step === 'CONFIRMATION' && confirmedBooking) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 pb-16">
        <div className="text-center space-y-2 pt-2">
          <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-semibold text-zinc-900 dark:text-white">
            Booking Confirmed
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Demonstration Ticket · No real payment was charged
          </p>
        </div>

        <article className="rounded-3xl overflow-hidden bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/12 shadow-xl">
          <div className="p-6 flex flex-col sm:flex-row gap-5 border-b border-dashed border-zinc-200 dark:border-white/15">
            <PosterImage
              src={confirmedBooking.moviePoster}
              alt={confirmedBooking.movieTitle}
              title={confirmedBooking.movieTitle}
              className="w-24 h-36 rounded-xl object-cover shrink-0"
            />
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="text-xs font-mono text-[#C82834]">
                  REF {confirmedBooking.bookingReference}
                </div>
                <CineScopeLogo size="xs" />
              </div>
              <h2 className="font-display text-xl font-semibold text-zinc-900 dark:text-white">
                {confirmedBooking.movieTitle}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                {confirmedBooking.cinemaName}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {confirmedBooking.auditoriumName} · {confirmedBooking.language} ·{' '}
                {confirmedBooking.format}
              </p>
              <p className="font-mono text-xs text-zinc-700 dark:text-zinc-200 pt-1 tabular-nums">
                {confirmedBooking.date} · {confirmedBooking.startTime}
              </p>
            </div>
          </div>

          <div className="p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="space-y-3 text-sm w-full sm:w-auto">
              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Seats</div>
                <div className="font-mono text-base font-semibold text-zinc-900 dark:text-white">
                  {confirmedBooking.seatIds.join(', ')}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Paid (Simulated)</div>
                <div className="font-mono text-base font-semibold text-zinc-900 dark:text-white tabular-nums">
                  {formatINR(confirmedBooking.priceBreakdown.totalAmount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Payment Status</div>
                <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  {confirmedBooking.paymentStatus} · {confirmedBooking.paymentMethodLabel}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2 shrink-0">
              <QrTicketSvg code={confirmedBooking.bookingReference} size={136} />
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                Scan at cinema gate (Demo)
              </span>
            </div>
          </div>
        </article>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onGoToBookings}
            className="min-h-[46px] rounded-xl bg-[#C82834] hover:bg-[#DC3542] text-white text-sm font-semibold transition-colors"
          >
            View in My Bookings
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[46px] rounded-xl bg-zinc-100 dark:bg-[#171820] border border-zinc-200 dark:border-white/10 text-zinc-900 dark:text-white text-sm font-medium"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-16">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (step === 'PAYMENT' ? setStep('SUMMARY') : onBackToAuditorium())}
          className="min-h-[42px] px-3.5 rounded-xl bg-zinc-100 dark:bg-[#14151B] border border-zinc-200 dark:border-white/10 text-sm font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {step === 'PAYMENT' ? 'Back to Summary' : 'Return to 3D Auditorium'}
        </button>

        <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
          {step === 'SUMMARY' ? 'Step 1 of 2 · Booking Summary' : 'Step 2 of 2 · Payment Simulation'}
        </div>
      </div>

      {step === 'SUMMARY' ? (
        <div className="space-y-6">
          <h1 className="font-display text-3xl font-semibold text-zinc-900 dark:text-white">
            Booking Summary
          </h1>

          {/* Show Info Card */}
          <section className="p-5 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/10 flex gap-4">
            <PosterImage
              src={movie.poster}
              alt={movie.title}
              title={movie.title}
              className="w-20 h-28 rounded-xl object-cover shrink-0"
            />
            <div className="space-y-1 min-w-0">
              <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-white">
                {movie.title}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-300">{cinema.name}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {auditorium.name} · {show.language} · {show.format}
              </p>
              <p className="font-mono text-xs text-zinc-700 dark:text-zinc-200 pt-1 tabular-nums">
                {show.date} · {show.startTime}
              </p>
            </div>
          </section>

          {/* Selected Seats with Removal Controls */}
          <section className="p-5 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
                Selected Seats ({seats.length})
              </h3>
              <button
                type="button"
                onClick={onBackToAuditorium}
                className="text-xs font-semibold text-[#C82834] hover:underline"
              >
                Edit in 3D
              </button>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-white/8">
              {seats.map((seat) => (
                <div key={seat.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                      {seat.id}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Row {seat.row} · {seat.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatINR(seat.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSeat(seat.id)}
                      aria-label={`Remove seat ${seat.id}`}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-[#C82834] hover:bg-white/5"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Price & Tax Breakdown */}
          <section className="p-5 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/10 space-y-2.5 text-sm">
            <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
              <span>Tickets ({breakdown.seatCount})</span>
              <span className="font-mono tabular-nums">{formatINR(breakdown.ticketSubtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
              <span>Convenience Fees</span>
              <span className="font-mono tabular-nums">{formatINR(breakdown.convenienceFee)}</span>
            </div>
            <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
              <span>Integrated GST (18% on fees)</span>
              <span className="font-mono tabular-nums">{formatINR(breakdown.gstAmount)}</span>
            </div>
            <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex justify-between text-base font-semibold text-zinc-900 dark:text-white">
              <span>Total Payable</span>
              <span className="font-mono tabular-nums">{formatINR(breakdown.totalAmount)}</span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-1">
              Final total is recalculated and verified on the server before booking confirmation.
            </p>
          </section>

          {/* Pre-Booking Live Seat & Price Revalidation Readout */}
          <section
            data-testid="booking-revalidation-card"
            className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/35 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-zinc-900 dark:text-[#F1E9DC] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#C6A36A]" aria-hidden="true" />
                Pre-Booking Seat & Price Revalidation
              </span>
              <button
                type="button"
                disabled={revalidating}
                onClick={() => void runSeatRevalidation(seats)}
                className="font-mono text-[11px] text-[#922E3A] dark:text-[#C6A36A] hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${revalidating ? 'animate-spin' : ''}`} aria-hidden="true" />
                {revalidating ? 'Checking…' : 'Re-check'}
              </button>
            </div>
            {revalidation ? (
              <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 space-y-1">
                <div>
                  Status:{' '}
                  <strong className={revalidation.available ? 'text-emerald-400' : 'text-red-400'}>
                    {revalidation.available ? 'VERIFIED AVAILABLE' : 'ACTION REQUIRED'}
                  </strong>{' '}
                  · Source: {revalidation.revalidationSource} ({revalidation.dataState})
                </div>
                <div>
                  Checked at {new Date(revalidation.verifiedAt).toLocaleTimeString()} · Show{' '}
                  {revalidation.showStatus} · Seats {seats.map((s) => s.id).join(', ')}
                </div>
                {revalidation.message && (
                  <p className="text-[#E0C99D] font-sans pt-0.5">{revalidation.message}</p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500">Verifying latest seat availability and ticket tariff…</p>
            )}
          </section>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={revalidating || (revalidation != null && !revalidation.available)}
            onClick={() => void handleProceedToPayment()}
            className="w-full min-h-[48px] rounded-xl bg-[#922E3A] hover:bg-[#A83745] disabled:opacity-50 border border-[#C6A36A]/40 text-[#F1E9DC] text-sm font-semibold transition-colors"
          >
            {revalidating
              ? 'Revalidating Seats & Pricing…'
              : `Proceed to Simulated Payment · ${formatINR(breakdown.totalAmount)}`}
          </button>
        </div>
      ) : (
        <form onSubmit={handleConfirmPayment} className="space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold text-zinc-900 dark:text-white">
              Payment Simulation
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Provider Interface: {simulatedRazorpayProvider.name}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#1E1912] border border-[#D4A24E]/40 flex items-start gap-3 text-xs text-[#F1D59B]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#D4A24E]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Demonstration Payment Simulation Only</p>
              <p className="text-[#D9C7A3]">
                Real Razorpay live billing is disabled in this demonstration build. No real money will be charged, and CineScope never stores card numbers or banking credentials.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: 'UPI', label: 'UPI Demo', icon: Smartphone },
                { id: 'CARD', label: 'Card Demo', icon: CreditCard },
                { id: 'NETBANKING', label: 'NetBanking', icon: Building2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentMethod(opt.id)}
                  className={`p-3.5 rounded-xl border text-center space-y-1.5 transition-colors ${
                    paymentMethod === opt.id
                      ? 'bg-[#241418] border-[#C82834] text-white'
                      : 'bg-white dark:bg-[#13141A] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <Icon className="w-4 h-4 mx-auto" aria-hidden="true" />
                  <div className="text-xs font-medium">{opt.label}</div>
                </button>
              );
            })}
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/10 space-y-3">
            {paymentMethod === 'UPI' && (
              <div>
                <label htmlFor="sim-upi" className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Simulated UPI ID (Demo Only)
                </label>
                <input
                  id="sim-upi"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-50 dark:bg-[#1A1C24] border border-zinc-200 dark:border-white/10 px-3.5 text-sm text-zinc-900 dark:text-white"
                />
              </div>
            )}

            {paymentMethod === 'CARD' && (
              <div>
                <label htmlFor="sim-card" className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Simulated Test Token Label (Never enter real card details)
                </label>
                <input
                  id="sim-card"
                  type="text"
                  value={cardLabel}
                  onChange={(e) => setCardLabel(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-50 dark:bg-[#1A1C24] border border-zinc-200 dark:border-white/10 px-3.5 text-sm text-zinc-900 dark:text-white"
                />
              </div>
            )}

            {paymentMethod === 'NETBANKING' && (
              <div>
                <label htmlFor="sim-bank" className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Simulated Bank Sandbox
                </label>
                <select
                  id="sim-bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-50 dark:bg-[#1A1C24] border border-zinc-200 dark:border-white/10 px-3.5 text-sm text-zinc-900 dark:text-white"
                >
                  <option value="HDFC Bank (Demo)">HDFC Bank (Demo Sandbox)</option>
                  <option value="ICICI Bank (Demo)">ICICI Bank (Demo Sandbox)</option>
                  <option value="SBI (Demo)">State Bank of India (Demo Sandbox)</option>
                </select>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={processing}
            className="w-full min-h-[48px] rounded-xl bg-[#C82834] hover:bg-[#DC3542] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {processing
              ? 'Verifying Seat Inventory & Generating Ticket…'
              : `Confirm Simulated Booking · ${formatINR(breakdown.totalAmount)}`}
          </button>
        </form>
      )}
    </div>
  );
};
