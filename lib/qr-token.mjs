import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export function createBookingQrToken(bookingId, secret) {
  const nonce = randomBytes(24).toString('base64url')
  const signature = createHmac('sha256', secret)
    .update(`${bookingId}.${nonce}`)
    .digest('base64url')
  return `${bookingId}.${nonce}.${signature}`
}

export function bookingIdFromQrToken(token, secret) {
  if (typeof token !== 'string' || token.length > 200) return null
  const match = token.match(/^(RQ-[A-Z0-9]{10})\.([A-Za-z0-9_-]{32})\.([A-Za-z0-9_-]{43})$/)
  if (!match) return null

  const [, bookingId, nonce, signature] = match
  const expected = createHmac('sha256', secret)
    .update(`${bookingId}.${nonce}`)
    .digest()
  const actual = Buffer.from(signature, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  return bookingId
}

export function bookingQrTokenFromScannedValue(value) {
  if (typeof value !== 'string' || value.length > 2048) return null
  const tokenPattern = /^(RQ-[A-Z0-9]{10}\.[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43})$/
  if (tokenPattern.test(value)) return value

  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    const match = url.pathname.match(/^\/ticket\/(RQ-[A-Z0-9]{10}\.[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43})$/)
      ?? url.pathname.match(/^\/api\/tickets\/(RQ-[A-Z0-9]{10}\.[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43})\/pdf$/)
    return match?.[1] ?? null
  } catch {
    return null
  }
}
