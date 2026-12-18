import { Types } from 'mongoose'
import type { ClientSession, Db } from 'mongodb'
import {
  hasSubscriptionFeature,
  resolveSubscriptionAccess,
} from '@/lib/subscription-entitlements.mjs'

type SubscriptionDocument = {
  ownerId: Types.ObjectId
  planId?: Types.ObjectId
  status: string
  entitlements?: unknown
  expiresAt?: Date
  planName?: string
}

type PlanDocument = {
  _id: Types.ObjectId
  name?: string
  entitlements?: unknown
}

export async function getSubscriptionAccess(
  database: Db,
  ownerId: Types.ObjectId,
  session?: ClientSession,
) {
  const options = session ? { session } : undefined
  const subscription = await database.collection<SubscriptionDocument>('farm_subscriptions')
    .findOne({ ownerId }, options)
  let plan: PlanDocument | null = null
  if (subscription?.planId) {
    plan = await database.collection<PlanDocument>('subscription_plans')
      .findOne({ _id: subscription.planId }, options)
  }
  return resolveSubscriptionAccess(subscription, plan)
}

export async function getEntitledOwnerIds(
  database: Db,
  feature: string,
  session?: ClientSession,
) {
  const options = session ? { session } : undefined
  const allPlans = await database.collection<PlanDocument>('subscription_plans').find({}, options).toArray()
  const plansById = new Map(allPlans.map((plan) => [String(plan._id), plan]))
  const legacyEligiblePlanIds = allPlans
    .filter((plan) => hasSubscriptionFeature(resolveSubscriptionAccess({ status: 'active' }, plan), feature))
    .map((plan) => plan._id)
  const featurePath = `entitlements.features.${feature}`
  const subscriptions = await database.collection<SubscriptionDocument>('farm_subscriptions')
    .find({
      status: { $in: ['active', 'expired'] },
      $or: [
        { [featurePath]: true },
        { entitlements: { $exists: false }, planId: { $in: legacyEligiblePlanIds } },
        { entitlements: { $exists: false }, planId: { $exists: false } },
      ],
    }, options)
    .toArray()
  const owners = new Map<string, Types.ObjectId>()

  for (const subscription of subscriptions) {
    const plan = subscription.planId ? plansById.get(String(subscription.planId)) ?? null : null
    const access = resolveSubscriptionAccess(subscription, plan)
    if (hasSubscriptionFeature(access, feature)) owners.set(String(subscription.ownerId), subscription.ownerId)
  }
  return [...owners.values()]
}
