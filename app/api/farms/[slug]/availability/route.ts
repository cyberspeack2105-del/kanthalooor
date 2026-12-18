import { NextResponse } from 'next/server'
import { Types } from 'mongoose'
import Farm from '@/lib/models/Farm'
import Slot from '@/lib/models/Slot'
import { connectToDatabase } from '@/lib/mongodb'
import { indiaDateString } from '@/lib/booking-logic'
import { realFarmFilter } from '@/lib/farm-data'
import { availabilityMonthSchema, farmSlugSchema } from '@/lib/validation/farm'
import { getSubscriptionAccess } from '@/lib/server-entitlements'
import { hasSubscriptionFeature } from '@/lib/subscription-entitlements.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function timeString(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function datesInMonth(month: string) {
  const [year, monthNumber] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return Array.from({ length: lastDay }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
}

async function ensureConfiguredSlots(
  farm: { _id: Types.ObjectId; openDays: number[]; visitingHours: { startTime: string; endTime: string }[]; slotDurationMinutes?: number; slotCapacity?: number },
  month: string,
) {
  if (!farm.slotDurationMinutes || !farm.slotCapacity || farm.openDays.length === 0) return
  const operations = []
  for (const date of datesInMonth(month)) {
    const day = new Date(`${date}T00:00:00.000Z`).getUTCDay()
    if (!farm.openDays.includes(day)) continue
    for (const hours of farm.visitingHours) {
      const opening = timeToMinutes(hours.startTime)
      const closing = timeToMinutes(hours.endTime)
      for (let start = opening; start + farm.slotDurationMinutes <= closing; start += farm.slotDurationMinutes) {
        const startTime = timeString(start)
        const endTime = timeString(start + farm.slotDurationMinutes)
        operations.push({
          updateOne: {
            filter: { farmId: farm._id, date, startTime },
            update: { $setOnInsert: { farmId: farm._id, date, startTime, endTime, capacity: farm.slotCapacity, booked: 0, active: true } },
            upsert: true,
          },
        })
      }
    }
  }
  if (operations.length > 0) {
    try {
      await Slot.bulkWrite(operations, { ordered: false })
    } catch (error) {
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 11000)) throw error
    }
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const month = new URL(request.url).searchParams.get('month') ?? ''
  if (!farmSlugSchema.safeParse(slug).success) return NextResponse.json({ error: 'Farm was not found.' }, { status: 404 })
  if (!availabilityMonthSchema.safeParse(month).success) return NextResponse.json({ error: 'Month must use YYYY-MM format.' }, { status: 400 })

  try {
    const mongoose = await connectToDatabase()
    const farm = await Farm.findOne({
      ...realFarmFilter,
      slug,
      status: 'approved',
      'location.address': /kanthalloor/i,
    }).select('_id ownerId openDays visitingHours slotDurationMinutes slotCapacity minimumLeadHours')
      .lean()
    if (!farm) return NextResponse.json({ error: 'Farm was not found.' }, { status: 404 })
    const access = await getSubscriptionAccess(mongoose.connection.db!, farm.ownerId)
    if (!hasSubscriptionFeature(access, 'bookingManagement')) {
      return NextResponse.json({ error: 'Farm was not found.' }, { status: 404 })
    }

    await ensureConfiguredSlots(farm, month)
    const firstDate = `${month}-01`
    const lastDate = datesInMonth(month).at(-1)
    const today = indiaDateString()
    const slots = await Slot.find({
      farmId: farm._id,
      date: { $gte: firstDate, $lte: lastDate },
      active: true,
      $expr: { $lt: ['$booked', '$capacity'] },
    }).sort({ date: 1, startTime: 1 }).lean()
    const available = slots.filter((slot) => {
      const startsAt = new Date(`${slot.date}T${slot.startTime}:00+05:30`).getTime()
      return slot.date >= today && startsAt >= Date.now() + farm.minimumLeadHours * 60 * 60_000
    }).map((slot) => ({
      id: String(slot._id),
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      remaining: slot.capacity - slot.booked,
    }))

    return NextResponse.json({ month, slots: available }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Farm availability request failed:', error instanceof Error ? error.name : 'Unknown error')
    return NextResponse.json({ error: 'Farm availability is temporarily unavailable.' }, { status: 503 })
  }
}
