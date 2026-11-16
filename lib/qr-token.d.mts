export function createBookingQrToken(bookingId: string, secret: string): string
export function bookingIdFromQrToken(token: unknown, secret: string): string | null
export function bookingQrTokenFromScannedValue(value: unknown): string | null
