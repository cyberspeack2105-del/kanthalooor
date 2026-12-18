import { NextResponse } from 'next/server'
import type { Types } from 'mongoose'
import FarmOwner from '@/lib/models/FarmOwner'
import { connectToDatabase } from '@/lib/mongodb'
import type { FarmOwnerRecord } from '@/lib/models/FarmOwner'
import { getEntitledOwnerIds } from '@/lib/server-entitlements'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams
  const search = searchParams.get('search')?.trim() ?? ''
  const category = searchParams.get('category')?.trim() ?? ''
  const experience = searchParams.get('experience')?.trim() ?? ''

  if (search.length > 100 || category.length > 80 || experience.length > 120) {
    return NextResponse.json({ error: 'Search filters are too long.' }, { status: 400 })
  }

  if (searchParams.has('availability')) {
    return NextResponse.json({ error: 'Live availability has not been configured yet.' }, { status: 503 })
  }

  try {
    const mongoose = await connectToDatabase()
    const eligibleOwnerIds = await getEntitledOwnerIds(mongoose.connection.db!, 'bookingManagement')
    if (!eligibleOwnerIds.length) return NextResponse.json({ farms: [] }, { headers: { 'Cache-Control': 'no-store' } })
    const filter: Record<string, unknown> = {
      status: 'active',
      'farm.address': /kanthalloor/i,
      _id: { $in: eligibleOwnerIds },
    }

    if (category) filter['farm.category'] = category
    if (experience) filter['farm.experiences'] = new RegExp(escapeRegex(experience), 'i')
    if (search) {
      const searchPattern = new RegExp(escapeRegex(search), 'i')
      filter.$or = [
        { 'farm.name': searchPattern },
        { 'farm.category': searchPattern },
        { 'farm.description': searchPattern },
        { 'farm.address': searchPattern },
        { 'farm.availableCrops': searchPattern },
        { 'farm.experiences': searchPattern },
      ]
    }

    const owners = await FarmOwner.find(filter)
      .select('farm.name farm.category farm.description farm.address farm.mapUrl farm.startingPrice farm.photoUrls farm.availableCrops farm.experiences')
      .sort({ 'farm.name': 1 })
      .limit(100)
      .lean<Array<{ _id: Types.ObjectId; farm: FarmOwnerRecord['farm'] }>>()

    return NextResponse.json({
      farms: owners.map(({ _id, farm }) => ({
        id: String(_id),
        name: farm.name,
        category: farm.category,
        description: farm.description,
        address: farm.address,
        mapUrl: farm.mapUrl,
        startingPrice: farm.startingPrice ?? null,
        photos: (farm.photoUrls ?? []).filter((photo) => /^https:\/\//i.test(photo)),
        crops: farm.availableCrops ?? [],
        experiences: farm.experiences ?? [],
      })),
    }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('Public farm listing request failed:', error instanceof Error ? error.name : 'Unknown error')
    return NextResponse.json(
      { error: 'Farm listings are temporarily unavailable. Check the database connection and try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
