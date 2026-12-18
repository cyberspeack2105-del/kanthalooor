import { createHash, randomBytes } from 'node:crypto'
import { Types, type ClientSession } from 'mongoose'
import Farm from '@/lib/models/Farm'
import FarmOrder, { type FarmOrderRecord } from '@/lib/models/FarmOrder'
import FarmProduct, { type FarmProductRecord } from '@/lib/models/FarmProduct'
import { connectToDatabase } from '@/lib/mongodb'
import { enforceRateLimit, jsonResponse, readJson } from '@/lib/server-utils'
import { normalizeStorePhone, storeOrderRequestSchema } from '@/lib/validation/store'
import { getSubscriptionAccess } from '@/lib/server-entitlements'
import { hasSubscriptionFeature } from '@/lib/subscription-entitlements.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function waNumber(value: string | undefined) {
  const digits = value?.replace(/\D/g, '') ?? ''
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`
  if (/^91[6-9]\d{9}$/.test(digits)) return digits
  return null
}

function buildOrderResponse(orders: FarmOrderRecord[], farms: Map<string, { name: string; whatsappNumber?: string }>) {
  return orders.map((order) => {
    const farm = farms.get(String(order.farmId))
    const phone = waNumber(farm?.whatsappNumber)
    const text = [
      `Hello ${farm?.name ?? 'farm owner'}, I placed order ${order.orderId} on ROOTQ FarmVisit.`,
      ...order.items.map((item) => `${item.name} × ${item.quantity} ${item.unit}`),
      `Order total: ₹${(order.subtotalPaise / 100).toFixed(2)}`,
      'Please share your UPI ID or GPay/PhonePe QR. I will send the payment screenshot in this WhatsApp chat.',
    ].join('\n')
    return {
      orderId: order.orderId,
      farmName: farm?.name ?? 'Farm',
      items: order.items.map(({ name, quantity, unit, lineTotalPaise }) => ({ name, quantity, unit, lineTotalPaise })),
      subtotalPaise: order.subtotalPaise,
      status: order.status,
      paymentStatus: order.paymentStatus,
      whatsappUrl: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : null,
    }
  })
}

export async function POST(request: Request) {
  let session: ClientSession | undefined
  try {
    if (!await enforceRateLimit(request, 'store-order', 6, 10 * 60_000)) {
      return jsonResponse({ error: 'Too many order attempts. Please wait a few minutes and try again.' }, 429)
    }
    const parsed = storeOrderRequestSchema.safeParse(await readJson(request, 32 * 1024))
    if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? 'Order details are invalid.' }, 400)
    const idempotencyKey = request.headers.get('idempotency-key')?.trim() ?? ''
    if (!/^[\da-f-]{36}$/i.test(idempotencyKey)) return jsonResponse({ error: 'Refresh checkout and try again.' }, 400)

    const { items, customer } = parsed.data
    const phone = normalizeStorePhone(customer.phone)
    const normalizedItems = [...items].sort((left, right) => left.productId.localeCompare(right.productId))
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ items: normalizedItems, customer: { ...customer, phone } }))
      .digest('hex')

    const db = await connectToDatabase()
    await FarmOrder.init()
    const productIds = items.map((item) => new Types.ObjectId(item.productId))
    const checkoutItems = items.map((item) => ({ ...item, productId: new Types.ObjectId(item.productId) }))
    const productById = new Map<string, FarmProductRecord & { _id: Types.ObjectId }>()
    const existingOrders: FarmOrderRecord[] = []
    let products: (FarmProductRecord & { _id: Types.ObjectId })[]
    let createdOrders: FarmOrderRecord[] = []
    let checkoutId = ''
    let isReplay = false

    session = await db.startSession()
    const activeSession = session
    await activeSession.withTransaction(async () => {
      const existing = await FarmOrder.find({ idempotencyKey }).select('+requestHash').session(activeSession).lean<FarmOrderRecord[]>()
      if (existing.length) {
        if (existing.some((order) => order.requestHash !== requestHash)) throw Object.assign(new Error('Checkout key was already used for different order details.'), { status: 409 })
        existingOrders.splice(0, existingOrders.length, ...existing)
        checkoutId = existing[0].checkoutId
        isReplay = true
        return
      }

      products = await FarmProduct.find({
        _id: { $in: productIds },
        status: 'approved',
      }).session(activeSession).lean<(FarmProductRecord & { _id: Types.ObjectId })[]>()
      if (products.length !== items.length) throw Object.assign(new Error('One or more products are no longer available.'), { status: 409 })
      for (const product of products) productById.set(String(product._id), product)

      const farmIds = [...new Set(products.map((product) => String(product.farmId)))]
      const farms = await Farm.find({
        _id: { $in: farmIds.map((id) => new Types.ObjectId(id)) },
        status: 'approved',
        isDemoData: { $ne: true },
        'location.address': /kanthalloor/i,
      }).session(activeSession).select('_id ownerId tenantId name whatsappNumber').lean()
      if (farms.length !== farmIds.length) throw Object.assign(new Error('One or more farms are no longer accepting product orders.'), { status: 409 })
      const farmAccess = await Promise.all(farms.map((farm) =>
        getSubscriptionAccess(db.connection.db!, farm.ownerId, activeSession)))
      if (farmAccess.some((access) => !hasSubscriptionFeature(access, 'farmShop'))) {
        throw Object.assign(new Error('One or more farms are no longer accepting product orders.'), { status: 409 })
      }
      if (farms.some((farm) => !waNumber(farm.whatsappNumber))) {
        throw Object.assign(new Error('A farm in your cart has not configured a valid WhatsApp number yet. Contact ROOTQ support before placing this order.'), { status: 409 })
      }
      const farmById = new Map(farms.map((farm) => [String(farm._id), farm]))
      const itemGroups = new Map<string, typeof checkoutItems>()
      for (const item of checkoutItems) {
        const product = productById.get(String(item.productId))
        if (!product) throw Object.assign(new Error('One or more products are no longer available.'), { status: 409 })
        const farmKey = String(product.farmId)
        const group = itemGroups.get(farmKey) ?? []
        group.push(item)
        itemGroups.set(farmKey, group)
      }

      const now = new Date()
      checkoutId = `RQO-${randomBytes(5).toString('hex').toUpperCase()}`
      const orderDocuments: Omit<FarmOrderRecord, 'createdAt' | 'updatedAt'>[] = []
      for (const [farmKey, farmItems] of itemGroups) {
        const farm = farmById.get(farmKey)
        if (!farm) throw Object.assign(new Error('Farm details are unavailable.'), { status: 409 })
        const orderItems: FarmOrderRecord['items'] = []
        let subtotalPaise = 0
        for (const item of farmItems) {
          const product = productById.get(String(item.productId))
          if (!product) throw Object.assign(new Error('One or more products are no longer available.'), { status: 409 })
          const unitPricePaise = Math.round(product.price * 100)
          const lineTotalPaise = unitPricePaise * item.quantity
          const reserved = await FarmProduct.updateOne(
            { _id: product._id, status: 'approved', stock: { $gte: item.quantity } },
            { $inc: { stock: -item.quantity }, $set: { updatedAt: now } },
            { session: activeSession },
          )
          if (reserved.modifiedCount !== 1) throw Object.assign(new Error(`${product.name} does not have enough stock. Refresh the cart and try again.`), { status: 409 })
          subtotalPaise += lineTotalPaise
          orderItems.push({
            productId: product._id,
            name: product.name,
            category: product.category,
            unit: product.unit,
            quantity: item.quantity,
            unitPricePaise,
            lineTotalPaise,
            imageUrl: product.images?.[0] ? `/api/images/${String(product.images[0].thumbnailId)}` : undefined,
          })
        }
        orderDocuments.push({
          checkoutId,
          orderId: `RQ-${randomBytes(5).toString('hex').toUpperCase()}`,
          idempotencyKey,
          requestHash,
          farmId: farm._id,
          ownerId: farm.ownerId,
          tenantId: farm.tenantId,
          items: orderItems,
          customer: { name: customer.name, phone, notes: customer.notes || undefined },
          currency: 'INR',
          subtotalPaise,
          status: 'new',
          paymentStatus: 'awaiting_transfer',
          stockReleased: false,
        })
      }
      const inserted = await FarmOrder.create(orderDocuments, { session: activeSession })
      createdOrders = inserted.map((order) => order.toObject() as FarmOrderRecord)
    })

    const orders = existingOrders.length ? existingOrders : createdOrders
    if (!orders.length) return jsonResponse({ error: 'Order could not be created.' }, 503)
    const farmIds = [...new Set(orders.map((order) => String(order.farmId)))].map((id) => new Types.ObjectId(id))
    const farms = await Farm.find({ _id: { $in: farmIds } }).select('name whatsappNumber').lean()
    const farmById = new Map(farms.map((farm) => [String(farm._id), { name: farm.name, whatsappNumber: farm.whatsappNumber }]))
    return jsonResponse({ checkoutId, orders: buildOrderResponse(orders, farmById) }, isReplay ? 200 : 201)
  } catch (error) {
    if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
      return jsonResponse({ error: error.message }, error.status)
    }
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return jsonResponse({ error: 'An order is already being processed. Try opening your order status.' }, 409)
    }
    console.error('Farm product order creation failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'The order could not be completed. Please try again.' }, 503)
  } finally {
    await session?.endSession()
  }
}
