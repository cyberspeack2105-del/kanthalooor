import { createHmac, randomBytes } from 'node:crypto'
import { Types } from 'mongoose'
import { createBookingQrToken } from '@/lib/qr-token.mjs'
import Farm from '@/lib/models/Farm'
import Booking from '@/lib/models/Booking'
import PricingRule from '@/lib/models/PricingRule'
import Slot from '@/lib/models/Slot'
import { calculateBookingPrice, capacityReservationFilter, isPastBookingDate } from '@/lib/booking-logic'
import { connectToDatabase } from '@/lib/mongodb'
import { bookingRequestSchema, normalizeIndianPhone } from '@/lib/validation/booking'
import { enforceRateLimit, getQrSigningSecret, jsonResponse, readJson, RequestError } from '@/lib/server-utils'
import { realFarmFilter } from '@/lib/farm-data'
import { getSubscriptionAccess } from '@/lib/server-entitlements'
import { hasSubscriptionFeature } from '@/lib/subscription-entitlements.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const bookingId = () => `RQ-${randomBytes(8).toString('base64url').toUpperCase().replace(/[-_]/g, 'A').slice(0, 10)}`

export async function POST(request: Request) {
  let reserved: { slotId: Types.ObjectId; visitorCount: number } | null = null
  let idempotencyKey: string | null = null
  let requestHash: string | null = null
  try {
    if (!await enforceRateLimit(request, 'booking-create', 8, 60 * 60_000)) {
      return jsonResponse({ error: 'Too many booking attempts. Try again later.' }, 429)
    }
    const raw = await readJson(request)
    const parsed = bookingRequestSchema.safeParse(raw)
    if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? 'Booking details are invalid.' }, 400)
    const input = parsed.data
    idempotencyKey = input.idempotencyKey
    if (input.website) return jsonResponse({ error: 'Booking could not be completed.' }, 400)
    if (isPastBookingDate(input.date)) return jsonResponse({ error: 'Past visit dates cannot be booked.' }, 400)

    const mongoose = await connectToDatabase()
    const phone = normalizeIndianPhone(input.customer.phone)
    const paymentMethod = input.payment.method
    const signingSecret = getQrSigningSecret()
    requestHash = createHmac('sha256', signingSecret).update(JSON.stringify({
      farm: input.farmSlug,
      slot: input.slotId,
      date: input.date,
      visitors: input.visitors,
      addOns: input.addOns,
      phone,
      paymentMethod,
      customerName: input.customer.name,
      email: input.customer.email,
      notes: input.customer.notes,
    })).digest('hex')
    const existingBooking = await Booking.findOne({ idempotencyKey: input.idempotencyKey })
      .select('bookingId status priceBreakdown +requestHash')
      .lean()
    if (existingBooking) {
      if (existingBooking.requestHash !== requestHash) return jsonResponse({ error: 'This booking request key was already used.' }, 409)
      return jsonResponse({
        bookingId: existingBooking.bookingId,
        status: existingBooking.status,
        total: existingBooking.priceBreakdown.total,
        reused: true,
      }, 200)
    }

    const farm = await Farm.findOne({
      ...realFarmFilter,
      slug: input.farmSlug,
      status: 'approved',
      'location.address': /kanthalloor/i,
    }).select('_id tenantId name minimumLeadHours openDays upiId')
      .lean()
    if (!farm) return jsonResponse({ error: 'This farm is not currently accepting bookings.' }, 404)
    const access = await getSubscriptionAccess(mongoose.connection.db!, new Types.ObjectId(String(farm.tenantId)))
    if (!hasSubscriptionFeature(access, 'bookingManagement')) {
      return jsonResponse({ error: 'This farm is not currently accepting bookings.' }, 404)
    }
    if (paymentMethod === 'upi' && !/^[a-z\d._-]{2,100}@[a-z\d.-]{2,40}$/i.test(farm.upiId ?? '')) {
      return jsonResponse({ error: 'This farm has not configured a valid UPI ID. Choose pay at the farm or contact the owner.' }, 409)
    }

    const slot = await Slot.findOne({
      _id: input.slotId,
      farmId: farm._id,
      date: input.date,
      active: true,
    }).select('startTime capacity booked')
      .lean()
    if (!slot) return jsonResponse({ error: 'The selected time slot is no longer available.' }, 409)
    const visitDay = new Date(`${input.date}T00:00:00.000Z`).getUTCDay()
    const visitStart = new Date(`${input.date}T${slot.startTime}:00+05:30`).getTime()
    if (isPastBookingDate(input.date) || visitStart < Date.now() + farm.minimumLeadHours * 60 * 60_000
      || (farm.openDays.length > 0 && !farm.openDays.includes(visitDay))) {
      return jsonResponse({ error: 'The selected date does not meet this farm’s booking requirements.' }, 400)
    }
    const pricingRules = await PricingRule.find({ farmId: farm._id, active: true }).lean()
    const price = calculateBookingPrice(input.date, input.visitors, input.addOns, pricingRules)
    if (paymentMethod === 'upi' && price.total <= 0) {
      return jsonResponse({ error: 'UPI payment is not available for a zero-value booking. Choose pay at the farm.' }, 409)
    }
    const visitorCount = input.visitors.adults + input.visitors.children
    if (input.addOns.some((addOn) => addOn.quantity > visitorCount)
      || new Set(input.addOns.map((addOn) => addOn.code)).size !== input.addOns.length) {
      return jsonResponse({ error: 'Choose each experience once and no more than once per visitor.' }, 400)
    }
    const reservedSlot = await Slot.findOneAndUpdate(
      { _id: slot._id, farmId: farm._id, date: input.date, ...capacityReservationFilter(visitorCount) },
      { $inc: { booked: visitorCount } },
      { new: true },
    ).select('_id')
      .lean()
    if (!reservedSlot) return jsonResponse({ error: 'This time slot just filled up. Choose another slot.' }, 409)
    reserved = { slotId: reservedSlot._id, visitorCount }

    const id = bookingId()
    const qrToken = createBookingQrToken(id, signingSecret)

    const booking = await Booking.create({
      bookingId: id,
      farmId: farm._id,
      tenantId: farm.tenantId,
      slotId: reservedSlot._id,
      date: input.date,
      visitors: input.visitors,
      addOns: price.addOns,
      priceBreakdown: {
        adultUnitPrice: price.adultUnitPrice,
        childUnitPrice: price.childUnitPrice,
        adultTotal: price.adultTotal,
        childTotal: price.childTotal,
        addOnsTotal: price.addOnsTotal,
        total: price.total,
      },
      customer: {
        ...input.customer,
        phone,
        email: input.customer.email || undefined,
      },
      payment: {
        method: paymentMethod,
        status: paymentMethod === 'upi' ? 'pending_verification' : 'pay_at_farm',
      },
      status: paymentMethod === 'upi' ? 'pending_verification' : 'confirmed',
      qrToken,
      idempotencyKey: input.idempotencyKey,
      requestHash,
    })
    reserved = null
    return jsonResponse({
      bookingId: booking.bookingId,
      status: booking.status,
      total: booking.priceBreakdown.total,
      farmName: farm.name,
    }, 201)
  } catch (error) {
    if (reserved) {
      await Slot.updateOne({ _id: reserved.slotId }, { $inc: { booked: -reserved.visitorCount } })
    }
    if (error instanceof RequestError) return jsonResponse({ error: error.message }, error.status)
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      if (idempotencyKey) {
        const existing = await Booking.findOne({ idempotencyKey })
          .select('bookingId status priceBreakdown +requestHash').lean()
        if (existing && existing.requestHash === requestHash) return jsonResponse({
          bookingId: existing.bookingId,
          status: existing.status,
          total: existing.priceBreakdown.total,
          reused: true,
        })
        if (existing) return jsonResponse({ error: 'This booking request key was already used.' }, 409)
      }
      return jsonResponse({ error: 'This booking request has already been processed.' }, 409)
    }
    if (error instanceof Error && /pricing|experience|child ticket|adult ticket/i.test(error.message)) {
      return jsonResponse({ error: error.message }, 409)
    }
    console.error('Booking request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Booking could not be completed. Please try again.' }, 503)
  }
}
