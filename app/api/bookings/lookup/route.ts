import Booking from '@/lib/models/Booking'
import Farm from '@/lib/models/Farm'
import Slot from '@/lib/models/Slot'
import { realFarmFilter } from '@/lib/farm-data'
import { connectToDatabase } from '@/lib/mongodb'
import { lookupSchema, normalizeIndianPhone } from '@/lib/validation/booking'
import { enforceRateLimit, jsonResponse, readJson } from '@/lib/server-utils'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    if (!await enforceRateLimit(request, 'booking-lookup', 10, 60 * 60_000)) {
      return jsonResponse({ error: 'Too many lookup attempts. Try again later.' }, 429)
    }
    const raw = await readJson(request, 8 * 1024)
    const parsed = lookupSchema.safeParse(raw)
    if (!parsed.success) return jsonResponse({ error: 'Enter a valid booking ID and Indian phone number.' }, 400)
    if (parsed.data.website) return jsonResponse({ error: 'Booking could not be found.' }, 404)

    await connectToDatabase()
    const booking = await Booking.findOne({
      bookingId: parsed.data.bookingId,
      'customer.phone': normalizeIndianPhone(parsed.data.phone),
    }).select('bookingId farmId slotId date visitors priceBreakdown status payment.method createdAt')
      .lean()
    if (!booking) return jsonResponse({ error: 'No booking matched those details.' }, 404)

    const [farm, slot] = await Promise.all([
      Farm.findOne({ ...realFarmFilter, _id: booking.farmId, status: 'approved' }).select('name location.address').lean(),
      Slot.findById(booking.slotId).select('startTime endTime').lean(),
    ])
    if (!farm || !slot) return jsonResponse({ error: 'Booking details are temporarily unavailable.' }, 503)

    return jsonResponse({
      booking: {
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
        createdAt: booking.createdAt,
      },
    })
  } catch (error) {
    if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
      return jsonResponse({ error: error.message }, error.status)
    }
    console.error('Booking lookup failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Booking lookup is temporarily unavailable.' }, 503)
  }
}
