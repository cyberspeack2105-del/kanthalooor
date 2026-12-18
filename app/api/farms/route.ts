import { Types } from 'mongoose'
import { NextRequest } from 'next/server'
import Farm from '@/lib/models/Farm'
import PricingRule from '@/lib/models/PricingRule'
import Slot from '@/lib/models/Slot'
import { connectToDatabase } from '@/lib/mongodb'
import { publicFarmCard, realFarmFilter, syncApprovedLegacyFarms } from '@/lib/farm-data'
import { jsonResponse } from '@/lib/server-utils'
import { farmSearchSchema } from '@/lib/validation/farm'
import { isPastBookingDate } from '@/lib/booking-logic'
import { getEntitledOwnerIds } from '@/lib/server-entitlements'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const parsed = farmSearchSchema.safeParse(Object.fromEntries(params.entries()))
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? 'One or more farm filters are invalid.' }, 400)
  const { search, experience, minPrice, maxPrice, date, visitors: visitorCount, sort, page } = parsed.data
  const pageSize = 12
  if (date && isPastBookingDate(date)) return jsonResponse({ error: 'Availability cannot be searched for a past date.' }, 400)

  try {
    const mongoose = await connectToDatabase()
    await syncApprovedLegacyFarms()
    const eligibleOwnerIds = await getEntitledOwnerIds(mongoose.connection.db!, 'bookingManagement')
    if (!eligibleOwnerIds.length) {
      return jsonResponse({
        farms: [],
        filters: { experiences: [], crops: [] },
        pagination: { page, pageSize, total: 0, totalPages: 0 },
      })
    }
    const filter: Record<string, unknown> = {
      ...realFarmFilter,
      status: 'approved',
      'location.address': /kanthalloor/i,
      ownerId: { $in: eligibleOwnerIds },
    }
    const [experienceValues, cropValues] = await Promise.all([
      Farm.distinct('experiences', filter),
      Farm.distinct('crops', filter),
    ])
    const uniqueValues = (values: unknown[]) => [...new Set(
      values.filter((value): value is string => typeof value === 'string').map((value) => value.trim()).filter(Boolean),
    )].sort((left, right) => left.localeCompare(right))

    if (experience) filter.experiences = new RegExp(escapeRegex(experience), 'i')
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i')
      filter.$or = [
        { name: pattern },
        { description: pattern },
        { 'location.address': pattern },
        { crops: pattern },
        { experiences: pattern },
      ]
    }

    let farms = await Farm.find(filter)
      .select('slug name description crops experiences location images ratingAvg minimumLeadHours')
      .sort({ name: 1 })
      .limit(500)
      .lean()
    const ids = farms.map((farm) => farm._id)
    const [adultRules, availableSlots] = await Promise.all([
      PricingRule.find({ farmId: { $in: ids }, visitorType: 'adult', active: true })
        .select('farmId basePrice')
        .lean(),
      date ? Slot.find({ farmId: { $in: ids }, date, active: true })
        .select('farmId capacity booked startTime')
        .lean() : Promise.resolve([]),
    ])
    const priceByFarm = new Map(adultRules.map((rule) => [String(rule.farmId), rule.basePrice]))
    const minimumLeadByFarm = new Map(farms.map((farm) => [String(farm._id), farm.minimumLeadHours]))
    const availableFarmIds = new Set(availableSlots
      .filter((slot) => slot.booked + visitorCount <= slot.capacity
        && new Date(`${date}T${slot.startTime}:00+05:30`).getTime() >= Date.now() + (minimumLeadByFarm.get(String(slot.farmId)) ?? 4) * 60 * 60_000)
      .map((slot) => String(slot.farmId)))

    let cards = await Promise.all(farms.map((farm) => publicFarmCard(
      farm as typeof farm & { _id: Types.ObjectId },
      priceByFarm.get(String(farm._id)) ?? null,
    )))
    if (date) cards = cards.filter((farm) => availableFarmIds.has(farm.id))
    if (minPrice !== undefined) cards = cards.filter((farm) => farm.startingPrice !== null && farm.startingPrice >= minPrice)
    if (maxPrice !== undefined) cards = cards.filter((farm) => farm.startingPrice !== null && farm.startingPrice <= maxPrice)

    if (sort === 'price_low') cards.sort((left, right) => (left.startingPrice ?? Number.MAX_SAFE_INTEGER) - (right.startingPrice ?? Number.MAX_SAFE_INTEGER))
    if (sort === 'price_high') cards.sort((left, right) => (right.startingPrice ?? -1) - (left.startingPrice ?? -1))
    if (sort === 'rating') cards.sort((left, right) => right.ratingAvg - left.ratingAvg)
    if (sort === 'name') cards.sort((left, right) => left.name.localeCompare(right.name))

    const total = cards.length
    return jsonResponse({
      farms: cards.slice((page - 1) * pageSize, page * pageSize),
      filters: { experiences: uniqueValues(experienceValues), crops: uniqueValues(cropValues) },
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    })
  } catch (error) {
    console.error('Farm directory request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Farm listings are temporarily unavailable.' }, 503)
  }
}
