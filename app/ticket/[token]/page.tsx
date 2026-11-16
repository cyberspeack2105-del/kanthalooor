import { notFound } from 'next/navigation'
import { BookingConfirmation } from '@/components/booking-confirmation'
import Booking from '@/lib/models/Booking'
import { bookingIdFromQrToken } from '@/lib/qr-token.mjs'
import { connectToDatabase } from '@/lib/mongodb'
import { getQrSigningSecret } from '@/lib/server-utils'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export default async function TicketLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  let bookingId: string | null
  try {
    bookingId = bookingIdFromQrToken(token, getQrSigningSecret())
  } catch {
    notFound()
  }
  if (!bookingId) notFound()

  await connectToDatabase()
  const booking = await Booking.findOne({ bookingId, qrToken: token })
    .select('bookingId')
    .lean()
  if (!booking) notFound()

  return <BookingConfirmation bookingId={bookingId} />
}
