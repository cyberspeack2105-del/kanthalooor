import { Types } from 'mongoose'
import Farm from '@/lib/models/Farm'
import FarmProduct from '@/lib/models/FarmProduct'
import { connectToDatabase } from '@/lib/mongodb'
import { realFarmFilter } from '@/lib/farm-data'
import { jsonResponse } from '@/lib/server-utils'
import { z } from 'zod'
import { getSubscriptionAccess } from '@/lib/server-entitlements'
import { hasSubscriptionFeature } from '@/lib/subscription-entitlements.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const productIdSchema = z.string().regex(/^[a-f\d]{24}$/i)

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!productIdSchema.safeParse(id).success) return jsonResponse({ error: 'Product was not found.' }, 404)

  try {
    const mongoose = await connectToDatabase()
    const product = await FarmProduct.findOne({ _id: new Types.ObjectId(id), status: 'approved', stock: { $gt: 0 } }).lean()
    if (!product) return jsonResponse({ error: 'Product was not found or is out of stock.' }, 404)
    const farm = await Farm.findOne({
      ...realFarmFilter,
      _id: product.farmId,
      status: 'approved',
      'location.address': /kanthalloor/i,
    }).select('ownerId slug name location.address whatsappNumber').lean()
    if (!farm) return jsonResponse({ error: 'Product was not found.' }, 404)
    const access = await getSubscriptionAccess(mongoose.connection.db!, farm.ownerId)
    if (!hasSubscriptionFeature(access, 'farmShop')) return jsonResponse({ error: 'Product was not found.' }, 404)
    const image = product.images?.[0]
    return jsonResponse({
      product: {
        id: String(product._id),
        name: product.name,
        description: product.description,
        category: product.category,
        price: product.price,
        unit: product.unit,
        stock: product.stock,
        imageUrl: image ? `/api/images/${String(image.fileId)}` : null,
        imageAlt: image?.altText ?? product.name,
        farmId: String(farm._id),
        farmSlug: farm.slug,
        farmName: farm.name,
        farm: {
          id: String(farm._id),
          slug: farm.slug,
          name: farm.name,
          address: farm.location.address,
        },
      },
    })
  } catch (error) {
    console.error('Farm product detail request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Product details are temporarily unavailable.' }, 503)
  }
}
