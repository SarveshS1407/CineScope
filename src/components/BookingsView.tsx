import React, { useMemo, useState } from 'react';
import { Calendar, Ticket, X } from 'lucide-react';
import type { Booking, BookingStatus } from '../domain/types';
import { formatINR } from '../domain/bookingMath';
import { PosterImage, QrTicketSvg } from './common/CineScopeLogo';
import { CinemaSectionIntro } from './common/CinemaSectionIntro';

interface BookingsViewProps {
  bookings: Booking[];
  onCancelBooking: (bookingId: string) => Promise<void>;
  onExploreMovies: () => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  bookings,
  onCancelBooking,
  onExploreMovies,
}) => {
  const [activeTab, setActiveTab] = useState<BookingStatus>('UPCOMING');
  const [selectedTicket, setSelectedTicket] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const filtered = useMemo(
    () => bookings.filter((b) => b.bookingStatus === activeTab),
    [bookings, activeTab],
  );

  const counts = useMemo(
    () => ({
      UPCOMING: bookings.filter((b) => b.bookingStatus === 'UPCOMING').length,
      PAST: bookings.filter((b) => b.bookingStatus === 'PAST').length,
      CANCELLED: bookings.filter((b) => b.bookingStatus === 'CANCELLED').length,
    }),
    [bookings],
  );

  const handleCancel = async (bookingId: string) => {
    setCancelling(true);
    try {
      await onCancelBooking(bookingId);
      setSelectedTicket(null);
      setActiveTab('CANCELLED');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6 pb-16 cinema-frame-enter">
      <CinemaSectionIntro
        marqueeLabel="EVERY TICKET HOLDS A STORY"
        headline="Your Cinema Journey."
        subtitle="Your upcoming screen moments, QR passes, seat perspectives, and past screenings in one place."
      />

      {/* Segmented Status Tabs */}
      <div
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30"
        role="tablist"
      >
        {(['UPCOMING', 'PAST', 'CANCELLED'] as const).map((status) => (
          <button
            key={status}
            type="button"
            role="tab"
            aria-selected={activeTab === status}
            onClick={() => setActiveTab(status)}
            className={`cinema-btn min-h-[40px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap ${
              activeTab === status
                ? 'bg-[#922E3A] text-[#F1E9DC]'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-[#F1E9DC]'
            }`}
          >
            {status === 'UPCOMING' ? 'Upcoming' : status === 'PAST' ? 'Past' : 'Cancelled'} ({counts[status]})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 text-center space-y-3">
          <Ticket className="w-8 h-8 text-[#C6A36A] mx-auto" aria-hidden="true" />
          <p className="font-display text-base font-semibold text-zinc-900 dark:text-[#F1E9DC]">
            No {activeTab.toLowerCase()} screen moments yet.
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            Find your next cinema obsession, step into the 3D auditorium, and claim your favourite seat.
          </p>
          <button
            type="button"
            onClick={onExploreMovies}
            className="cinema-btn min-h-[42px] px-5 rounded-xl bg-[#922E3A] hover:bg-[#A83745] text-[#F1E9DC] text-xs font-semibold"
          >
            Discover Movies &amp; 3D Seats
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((booking) => (
            <button
              key={booking.id}
              type="button"
              onClick={() => setSelectedTicket(booking)}
              className="cinema-poster-card text-left p-4 rounded-2xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 hover:border-[#C6A36A] flex gap-4"
            >
              <PosterImage
                src={booking.moviePoster}
                alt={booking.movieTitle}
                title={booking.movieTitle}
                className="w-20 h-28 rounded-xl object-cover shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#922E3A] dark:text-[#C6A36A]">
                    {booking.bookingReference}
                  </span>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {formatINR(booking.priceBreakdown.totalAmount)}
                  </span>
                </div>
                <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F1E9DC] truncate">
                  {booking.movieTitle}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {booking.cinemaName} · {booking.auditoriumName}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5 font-mono tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                  {booking.date} · {booking.startTime}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                  Seats: {booking.seatIds.join(', ')}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Detailed Ticket Modal */}
      {selectedTicket && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Ticket ${selectedTicket.bookingReference}`}
        >
          <div className="w-full max-w-md rounded-3xl bg-[#151413] border border-[#C6A36A]/40 overflow-hidden text-[#F1E9DC] cinema-modal-enter">
            <div className="px-5 py-4 border-b border-[#826747]/30 flex items-center justify-between">
              <span className="font-mono text-xs text-[#E0C99D]">
                {selectedTicket.bookingReference} · {selectedTicket.bookingStatus}
              </span>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                aria-label="Close ticket"
                className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex gap-4">
                <PosterImage
                  src={selectedTicket.moviePoster}
                  alt={selectedTicket.movieTitle}
                  title={selectedTicket.movieTitle}
                  className="w-20 h-28 rounded-xl object-cover shrink-0"
                />
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-semibold">{selectedTicket.movieTitle}</h3>
                  <p className="text-xs text-[#E0C99D]">{selectedTicket.cinemaName}</p>
                  <p className="text-xs text-zinc-400">
                    {selectedTicket.auditoriumName} · {selectedTicket.language} · {selectedTicket.format}
                  </p>
                  <p className="font-mono text-xs text-zinc-200 pt-1 tabular-nums">
                    {selectedTicket.date} · {selectedTicket.startTime}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center py-3 border-y border-dashed border-[#826747]/35 space-y-2">
                <QrTicketSvg code={selectedTicket.bookingReference} size={140} />
                <div className="font-mono text-sm font-semibold">
                  Seats: {selectedTicket.seatIds.join(', ')}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {selectedTicket.paymentStatus} · {selectedTicket.paymentMethodLabel}
                </div>
              </div>

              <div className="space-y-1 text-xs text-zinc-400 tabular-nums">
                <div className="flex justify-between">
                  <span>Tickets</span>
                  <span className="font-mono text-zinc-200">
                    {formatINR(selectedTicket.priceBreakdown.ticketSubtotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Fees + 18% GST</span>
                  <span className="font-mono text-zinc-200">
                    {formatINR(
                      selectedTicket.priceBreakdown.convenienceFee +
                        selectedTicket.priceBreakdown.gstAmount,
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-[#F1E9DC] pt-1">
                  <span>Total (Simulated)</span>
                  <span className="font-mono">
                    {formatINR(selectedTicket.priceBreakdown.totalAmount)}
                  </span>
                </div>
              </div>

              {selectedTicket.bookingStatus === 'UPCOMING' && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => handleCancel(selectedTicket.id)}
                  className="cinema-btn w-full min-h-[42px] rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-xs font-semibold text-red-200"
                >
                  {cancelling ? 'Cancelling & Releasing Seats…' : 'Cancel Booking & Release Seats'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
