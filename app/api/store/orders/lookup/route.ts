import Farm from '@/lib/models/Farm'
import FarmOrder from '@/lib/models/FarmOrder'
import { connectToDatabase } from '@/lib/mongodb'
import { enforceRateLimit, jsonResponse, readJson } from '@/lib/server-utils'
import { normalizeStorePhone, storeOrderLookupSchema } from '@/lib/validation/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    if (!await enforceRateLimit(request, 'store-order-lookup', 8, 10 * 60_000)) {
      return jsonResponse({ error: 'Too many lookup attempts. Please wait and try again.' }, 429)
    }
    const parsed = storeOrderLookupSchema.safeParse(await readJson(request, 8 * 1024))
    if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? 'Order lookup details are invalid.' }, 400)

    await connectToDatabase()
    const phone = normalizeStorePhone(parsed.data.phone)
    const orders = await FarmOrder.find({ checkoutId: parsed.data.checkoutId, 'customer.phone': phone })
      .select('-customer.phone -customer.notes -idempotencyKey -requestHash')
      .sort({ createdAt: 1 })
      .lean()
    if (!orders.length) return jsonResponse({ error: 'No order was found for those details.' }, 404)

    const farmIds = orders.map((order) => order.farmId)
    const farms = await Farm.find({ _id: { $in: farmIds } }).select('name whatsappNumber').lean()
    const farmById = new Map(farms.map((farm) => [String(farm._id), farm]))
    return jsonResponse({
      checkoutId: parsed.data.checkoutId,
      orders: orders.map((order) => {
        const farm = farmById.get(String(order.farmId))
        const digits = farm?.whatsappNumber?.replace(/\D/g, '') ?? ''
        const phoneNumber = /^[6-9]\d{9}$/.test(digits) ? `91${digits}` : /^91[6-9]\d{9}$/.test(digits) ? digits : ''
        const text = `Hello ${farm?.name ?? 'farm owner'}, I am following up on order ${order.orderId}.`
        return {
          orderId: order.orderId,
          farmName: farm?.name ?? 'Farm',
          items: order.items.map((item) => ({ name: item.name, quantity: item.quantity, unit: item.unit, lineTotalPaise: item.lineTotalPaise })),
          subtotalPaise: order.subtotalPaise,
          status: order.status,
          paymentStatus: order.paymentStatus,
          createdAt: order.createdAt,
          whatsappUrl: phoneNumber ? `https://wa.me/${phoneNumber}?text=${encodeURIComponent(text)}` : null,
        }
      }),
    })
  } catch (error) {
    console.error('Farm order lookup failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Order details are temporarily unavailable.' }, 503)
  }
}
