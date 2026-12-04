import type { PriceBreakdown, Seat3D, SeatCategory } from './types';

export const SEAT_HOLD_DURATION_MS = 5 * 60 * 1000;
export const CONVENIENCE_FEE_PER_SEAT = 38;
export const GST_RATE = 0.18;

export function calculateSeatPrice(basePrice: number, category: SeatCategory): number {
  const multiplier =
    category === 'RECLINER'
      ? 1.75
      : category === 'PRIME'
        ? 1.25
        : category === 'ACCESSIBLE'
          ? 1.0
          : 1.0;
  return Math.round((basePrice * multiplier) / 10) * 10;
}

export function calculateBookingPrice(seats: Array<{ price: number }>): PriceBreakdown {
  const seatCount = seats.length;
  const ticketSubtotal = seats.reduce((sum, seat) => sum + seat.price, 0);
  const convenienceFee = seatCount * CONVENIENCE_FEE_PER_SEAT;
  const gstAmount = Math.round(convenienceFee * GST_RATE);
  const totalAmount = ticketSubtotal + convenienceFee + gstAmount;

  return {
    ticketSubtotal,
    convenienceFee,
    gstAmount,
    totalAmount,
    seatCount,
  };
}

export function isSeatSelectable(
  seat: Pick<Seat3D, 'status' | 'heldUntil' | 'heldBySession'>,
  sessionId: string,
  nowMs: number = Date.now(),
): boolean {
  if (seat.status === 'OCCUPIED') return false;
  if (seat.status === 'HELD') {
    const expired = seat.heldUntil !== undefined && seat.heldUntil <= nowMs;
    if (expired) return true;
    return seat.heldBySession === sessionId;
  }
  return seat.status === 'AVAILABLE' || seat.status === 'RESTRICTED' || seat.status === 'SELECTED';
}

export function generateBookingReference(seedRandom?: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const base = seedRandom ?? Math.floor(Math.random() * 1e9);
  let value = Math.abs(Math.floor(base)) + 137;
  for (let i = 0; i < 6; i++) {
    code += chars[value % chars.length];
    value = Math.floor(value / 7) + (i + 1) * 31;
  }
  return `CS-${code}`;
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
}
