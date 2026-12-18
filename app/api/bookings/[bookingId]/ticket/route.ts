import QRCode from 'qrcode'
import Booking from '@/lib/models/Booking'
import Farm from '@/lib/models/Farm'
import Slot from '@/lib/models/Slot'
import { connectToDatabase } from '@/lib/mongodb'
import { jsonResponse } from '@/lib/server-utils'
import { realFarmFilter } from '@/lib/farm-data'
import { createFarmBookingWhatsAppUrl, createFarmUpiPayment } from '@/lib/upi-payment.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params
  if (!/^RQ-[A-Z0-9]{10}$/.test(bookingId)) return jsonResponse({ error: 'Ticket was not found.' }, 404)

  try {
    await connectToDatabase()
    const booking = await Booking.findOne({ bookingId })
      .select('bookingId farmId slotId date visitors priceBreakdown status payment.method payment.status +qrToken')
      .lean()
    if (!booking) return jsonResponse({ error: 'Ticket was not found.' }, 404)
    const [farm, slot] = await Promise.all([
      Farm.findOne({ ...realFarmFilter, _id: booking.farmId }).select('name location.address whatsappNumber upiId').lean(),
      Slot.findById(booking.slotId).select('startTime endTime').lean(),
    ])
    if (!farm || !slot) return jsonResponse({ error: 'Ticket details are temporarily unavailable.' }, 503)

    const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
    const origin = configuredSiteUrl ? new URL(configuredSiteUrl).origin : new URL(request.url).origin
    const ticketUrl = new URL(`/ticket/${encodeURIComponent(booking.qrToken)}`, origin).toString()
    const pdfUrl = new URL(`/api/tickets/${encodeURIComponent(booking.qrToken)}/pdf`, origin).toString()
    const qrDataUrl = await QRCode.toDataURL(ticketUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: { dark: '#173e2b', light: '#ffffff' },
    })
    const upiIntentUrl = booking.payment.method === 'upi' && booking.payment.status === 'pending_verification'
      ? createFarmUpiPayment({
        upiId: farm.upiId,
        farmName: farm.name,
        bookingId: booking.bookingId,
        amount: booking.priceBreakdown.total,
      })
      : null
    const paymentQrDataUrl = upiIntentUrl
      ? await QRCode.toDataURL(upiIntentUrl, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 320,
        color: { dark: '#173e2b', light: '#ffffff' },
      })
      : null
    const whatsappUrl = createFarmBookingWhatsAppUrl({
      phone: farm.whatsappNumber ?? '',
      bookingId: booking.bookingId,
      farmName: farm.name,
      date: booking.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      adults: booking.visitors.adults,
      children: booking.visitors.children,
      amount: booking.priceBreakdown.total,
    })
    return jsonResponse({
      ticket: {
        bookingId: booking.bookingId,
        farmName: farm.name,
        address: farm.location.address,
        date: booking.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        visitors: booking.visitors,
        total: booking.priceBreakdown.total,
        status: booking.status,
        paymentMethod: booking.payment.method,
        paymentStatus: booking.payment.status,
        upiId: upiIntentUrl ? farm.upiId : null,
        upiIntentUrl,
        paymentQrDataUrl,
        whatsappUrl,
        ticketUrl,
        pdfUrl,
        qrDataUrl,
      },
    })
  } catch (error) {
    console.error('Booking ticket request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Ticket is temporarily unavailable.' }, 503)
  }
}
