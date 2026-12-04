import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingPrice,
  calculateSeatPrice,
  generateBookingReference,
  isSeatSelectable,
} from './bookingMath';

test('seat category pricing scales deterministically', () => {
  assert.equal(calculateSeatPrice(400, 'CLASSIC'), 400);
  assert.equal(calculateSeatPrice(400, 'PRIME'), 500);
  assert.equal(calculateSeatPrice(400, 'RECLINER'), 700);
  assert.equal(calculateSeatPrice(400, 'ACCESSIBLE'), 400);
});

test('booking price breakdown computes convenience fee and 18% GST accurately', () => {
  const breakdown = calculateBookingPrice([{ price: 440 }, { price: 550 }]);
  assert.equal(breakdown.seatCount, 2);
  assert.equal(breakdown.ticketSubtotal, 990);
  assert.equal(breakdown.convenienceFee, 76);
  assert.equal(breakdown.gstAmount, 14);
  assert.equal(breakdown.totalAmount, 1080);
});

test('seat selectability respects occupied seats, active foreign holds, and expired holds', () => {
  const now = 1_700_000_000_000;
  assert.equal(isSeatSelectable({ status: 'OCCUPIED' }, 'sess-a', now), false);
  assert.equal(isSeatSelectable({ status: 'AVAILABLE' }, 'sess-a', now), true);
  assert.equal(
    isSeatSelectable(
      { status: 'HELD', heldBySession: 'sess-b', heldUntil: now + 60_000 },
      'sess-a',
      now,
    ),
    false,
  );
  assert.equal(
    isSeatSelectable(
      { status: 'HELD', heldBySession: 'sess-a', heldUntil: now + 60_000 },
      'sess-a',
      now,
    ),
    true,
  );
  assert.equal(
    isSeatSelectable(
      { status: 'HELD', heldBySession: 'sess-b', heldUntil: now - 1_000 },
      'sess-a',
      now,
    ),
    true,
  );
});

test('booking references follow CS-XXXXXX format', () => {
  const ref = generateBookingReference(123456);
  assert.match(ref, /^CS-[A-Z2-9]{6}$/);
});
