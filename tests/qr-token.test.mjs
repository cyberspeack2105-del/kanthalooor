import test from 'node:test'
import assert from 'node:assert/strict'
import { bookingIdFromQrToken, bookingQrTokenFromScannedValue, createBookingQrToken } from '../lib/qr-token.mjs'

test('booking QR tokens validate and resolve only their signed booking ID', () => {
  const bookingId = 'RQ-8H3K9P2M4A'
  const token = createBookingQrToken(bookingId, 'test-secret-with-at-least-32-characters')

  assert.equal(bookingIdFromQrToken(token, 'test-secret-with-at-least-32-characters'), bookingId)
  assert.equal(bookingQrTokenFromScannedValue(token), token)
  assert.equal(bookingQrTokenFromScannedValue(`https://farm.example/ticket/${token}`), token)
  assert.equal(bookingQrTokenFromScannedValue(`https://farm.example/api/tickets/${token}/pdf`), token)
  assert.equal(bookingQrTokenFromScannedValue(`https://farm.example/booking/${token}`), null)
  assert.equal(bookingIdFromQrToken(token, 'a-different-secret-with-32-characters'), null)
  assert.equal(bookingIdFromQrToken(token.replace(bookingId, 'RQ-AAAAAAAAAA'), 'test-secret-with-at-least-32-characters'), null)
  assert.equal(bookingIdFromQrToken('not-a-rootq-ticket', 'test-secret-with-at-least-32-characters'), null)
})
