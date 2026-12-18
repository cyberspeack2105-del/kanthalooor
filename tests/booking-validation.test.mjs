import test from 'node:test'
import assert from 'node:assert/strict'
import { bookingRequestSchema } from '../lib/validation/booking.ts'

const request = {
  farmSlug: 'kanthalloor-berries',
  slotId: '0123456789abcdef01234567',
  date: '2026-12-01',
  visitors: { adults: 2, children: 1 },
  addOns: [],
  customer: { name: 'Test Guest', phone: '+919876543210', email: '', notes: '' },
  payment: { method: 'cash' },
  idempotencyKey: 'de305d54-75b4-431b-adb2-eb6b9e546014',
}

test('booking requests accept pay-at-farm and direct farm UPI, but reject gateway payment methods', () => {
  assert.equal(bookingRequestSchema.safeParse(request).success, true)
  assert.equal(bookingRequestSchema.safeParse({ ...request, website: 'bot-filled-field' }).success, true)
  assert.equal(bookingRequestSchema.safeParse({
    ...request,
    payment: { method: 'upi' },
  }).success, true)
  assert.equal(bookingRequestSchema.safeParse({
    ...request,
    payment: { method: 'razorpay' },
  }).success, false)
})
