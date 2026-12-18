import { connectToDatabase } from '@/lib/mongodb'
import { jsonResponse } from '@/lib/server-utils'
import { normalizeSubscriptionEntitlements } from '@/lib/subscription-entitlements.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const mongoose = await connectToDatabase()
    const plans = await mongoose.connection.collection('subscription_plans')
      .find({ active: true })
      .project({ _id: 1, name: 1, description: 1, pricePaise: 1, durationDays: 1, entitlements: 1 })
      .sort({ pricePaise: 1, durationDays: 1 })
      .limit(12)
      .toArray()

    return jsonResponse({
      plans: plans.map((plan) => ({
        id: String(plan._id),
        name: plan.name,
        description: plan.description ?? '',
        pricePaise: plan.pricePaise,
        durationDays: plan.durationDays,
        entitlements: normalizeSubscriptionEntitlements(plan.entitlements),
      })),
    })
  } catch (error) {
    console.error('Public subscription plans request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Farmer subscription plans are temporarily unavailable.' }, 503)
  }
}
