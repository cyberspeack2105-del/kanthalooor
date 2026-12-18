import { NextRequest } from 'next/server'
import Farm from '@/lib/models/Farm'
import FarmProduct from '@/lib/models/FarmProduct'
import { connectToDatabase } from '@/lib/mongodb'
import { realFarmFilter } from '@/lib/farm-data'
import { jsonResponse } from '@/lib/server-utils'
import { storeSearchSchema } from '@/lib/validation/store'
import { getEntitledOwnerIds } from '@/lib/server-entitlements'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function GET(request: NextRequest) {
  const parsed = storeSearchSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()))
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? 'Product filters are invalid.' }, 400)

  try {
    const mongoose = await connectToDatabase()
    const { search, category, farm: farmSlug, sort, page } = parsed.data
    const eligibleOwnerIds = await getEntitledOwnerIds(mongoose.connection.db!, 'farmShop')
    const farmFilter: Record<string, unknown> = {
      ...realFarmFilter,
      status: 'approved',
      'location.address': /kanthalloor/i,
      ownerId: { $in: eligibleOwnerIds },
    }
    if (farmSlug) farmFilter.slug = farmSlug
    const farms = eligibleOwnerIds.length
      ? await Farm.find(farmFilter).select('_id ownerId slug name whatsappNumber').sort({ name: 1 }).limit(200).lean()
      : []
    if (!farms.length) {
      return jsonResponse({ products: [], categories: [], farms: [], pagination: { page, pageSize: 12, total: 0, totalPages: 0 } })
    }

    const filter: Record<string, unknown> = {
      farmId: { $in: farms.map((farm) => farm._id) },
      status: 'approved',
      stock: { $gt: 0 },
    }
    if (category) filter.category = category
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i')
      filter.$or = [{ name: pattern }, { category: pattern }, { description: pattern }]
    }

    const categories = await FarmProduct.distinct('category', {
      farmId: { $in: farms.map((farm) => farm._id) },
      status: 'approved',
      stock: { $gt: 0 },
    })
    const [total, records] = await Promise.all([
      FarmProduct.countDocuments(filter),
      FarmProduct.find(filter)
        .sort(sort === 'price_low' ? { price: 1, name: 1 } : sort === 'price_high' ? { price: -1, name: 1 } : sort === 'name' ? { name: 1 } : { updatedAt: -1 })
        .skip((page - 1) * 12)
        .limit(12)
        .lean(),
    ])
    const farmById = new Map(farms.map((farm) => [String(farm._id), farm]))
    return jsonResponse({
      products: records.map((product) => {
        const farm = farmById.get(String(product.farmId))
        const image = product.images?.[0]
        return {
          id: String(product._id),
          name: product.name,
          description: product.description,
          category: product.category,
          price: product.price,
          unit: product.unit,
          stock: product.stock,
          imageUrl: image ? `/api/images/${String(image.thumbnailId)}` : null,
          imageAlt: image?.altText ?? product.name,
          farmId: farm ? String(farm._id) : '',
          farmSlug: farm?.slug ?? '',
          farmName: farm?.name ?? 'Farm',
          farm: farm ? { id: String(farm._id), slug: farm.slug, name: farm.name } : null,
        }
      }),
      categories: categories.filter((value): value is string => typeof value === 'string').sort((left, right) => left.localeCompare(right)),
      farms: farms.map((farm) => ({ id: String(farm._id), slug: farm.slug, name: farm.name })),
      pagination: { page, pageSize: 12, total, totalPages: Math.ceil(total / 12) },
    })
  } catch (error) {
    console.error('Farm product catalog request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Farm products are temporarily unavailable.' }, 503)
  }
}
