import { ObjectId } from 'mongodb'
import { Readable } from 'node:stream'
import Farm from '@/lib/models/Farm'
import FarmProduct from '@/lib/models/FarmProduct'
import { getImageBucket, getProductImageBucket } from '@/lib/gridfs'
import { connectToDatabase } from '@/lib/mongodb'
import { realFarmFilter } from '@/lib/farm-data'
import { getSubscriptionAccess } from '@/lib/server-entitlements'
import { hasSubscriptionFeature } from '@/lib/subscription-entitlements.mjs'
import { z } from 'zod'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const imageIdSchema = z.string().regex(/^[a-f\d]{24}$/i)

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!imageIdSchema.safeParse(id).success) return new Response('Not found', { status: 404 })

  try {
    const mongoose = await connectToDatabase()
    const fileId = new ObjectId(id)
    if (!mongoose.connection.db) return new Response('Not found', { status: 404 })
    const farmBucket = await getImageBucket()
    let bucket = farmBucket
    let file = await farmBucket.find({ _id: fileId }).next()
    if (!file) {
      bucket = await getProductImageBucket()
      file = await bucket.find({ _id: fileId }).next()
    }
    if (!file) return new Response('Not found', { status: 404 })
    const metadata = file.metadata as { farmId?: string; productId?: string; variant?: string } | undefined
    if (!metadata || !['original', 'thumbnail'].includes(metadata.variant ?? '')) return new Response('Not found', { status: 404 })

    if (metadata.farmId) {
      const visibleFarm = await Farm.findOne({
        ...realFarmFilter,
        _id: metadata.farmId,
        status: 'approved',
        $or: [{ 'images.fileId': fileId }, { 'images.thumbnailId': fileId }],
      }).select('ownerId').lean()
      if (!visibleFarm) return new Response('Not found', { status: 404 })
      const access = await getSubscriptionAccess(mongoose.connection.db, visibleFarm.ownerId)
      if (!hasSubscriptionFeature(access, 'bookingManagement')) return new Response('Not found', { status: 404 })
    } else if (metadata.productId) {
      const visibleProduct = await FarmProduct.exists({
        _id: metadata.productId,
        status: 'approved',
        $or: [{ 'images.fileId': fileId }, { 'images.thumbnailId': fileId }],
      })
      if (!visibleProduct) return new Response('Not found', { status: 404 })
      const visibleFarm = await Farm.findOne({
        ...realFarmFilter,
        _id: metadata.farmId,
        status: 'approved',
      }).select('ownerId').lean()
      if (!visibleFarm) return new Response('Not found', { status: 404 })
      const access = await getSubscriptionAccess(mongoose.connection.db, visibleFarm.ownerId)
      if (!hasSubscriptionFeature(access, 'farmShop')) return new Response('Not found', { status: 404 })
    } else {
      return new Response('Not found', { status: 404 })
    }

    const etag = `"${id}-${file.uploadDate.getTime()}"`
    const headers = new Headers({
      'Content-Type': file.contentType === 'image/webp' ? 'image/webp' : 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
    })
    if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers })

    const stream = bucket.openDownloadStream(fileId)
    stream.once('error', (error) => console.error('GridFS image stream failed:', error.name))
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { headers })
  } catch (error) {
    console.error('Farm image request failed:', error instanceof Error ? error.name : 'Unknown error')
    return new Response('Image is temporarily unavailable.', { status: 503 })
  }
}
