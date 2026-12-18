export const SUBSCRIPTION_FEATURES = Object.freeze([
  'bookingManagement',
  'qrCheckIn',
  'farmShop',
  'analytics',
])

export const LEGACY_SUBSCRIPTION_ENTITLEMENTS = Object.freeze({
  features: Object.freeze({
    bookingManagement: true,
    qrCheckIn: true,
    farmShop: true,
    analytics: true,
  }),
  limits: Object.freeze({ maxProducts: null }),
})

export function normalizeSubscriptionEntitlements(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      features: { ...LEGACY_SUBSCRIPTION_ENTITLEMENTS.features },
      limits: { ...LEGACY_SUBSCRIPTION_ENTITLEMENTS.limits },
    }
  }

  const features = {}
  for (const key of SUBSCRIPTION_FEATURES) features[key] = value.features?.[key] === true

  const maxProducts = value.limits?.maxProducts
  return {
    features,
    limits: {
      maxProducts: maxProducts === null ? null : Number.isInteger(maxProducts) && maxProducts >= 0 ? maxProducts : 0,
    },
  }
}

export function validateSubscriptionEntitlements(value) {
  const features = value?.features
  const limits = value?.limits
  if (!features || typeof features !== 'object' || Array.isArray(features)
    || SUBSCRIPTION_FEATURES.some((key) => typeof features[key] !== 'boolean')) {
    return { error: 'Choose whether each supported feature is included in this plan.' }
  }

  const maxProducts = limits?.maxProducts
  if (maxProducts !== null && (!Number.isInteger(maxProducts) || maxProducts < 0 || maxProducts > 100_000)) {
    return { error: 'Maximum products must be a whole number from 0 to 100,000, or unlimited.' }
  }

  return {
    value: {
      features: Object.fromEntries(SUBSCRIPTION_FEATURES.map((key) => [key, features[key]])),
      limits: { maxProducts },
    },
  }
}

export function resolveSubscriptionAccess(subscription, plan, now = new Date()) {
  if (!subscription) {
    return { allowed: false, reason: 'subscription_required', features: {}, limits: {} }
  }
  if (!['active', 'expired'].includes(subscription.status)) {
    return { allowed: false, reason: 'subscription_inactive', features: {}, limits: {} }
  }

  const entitlements = normalizeSubscriptionEntitlements(subscription.entitlements ?? plan?.entitlements)
  const expiredByDate = subscription.expiresAt instanceof Date
    ? subscription.expiresAt <= now
    : Boolean(subscription.expiresAt && new Date(subscription.expiresAt) <= now)

  return {
    allowed: true,
    status: subscription.status === 'expired' || expiredByDate ? 'expired' : 'active',
    planName: subscription.planName ?? plan?.name ?? 'Legacy plan',
    expiresAt: subscription.expiresAt ?? null,
    features: entitlements.features,
    limits: entitlements.limits,
  }
}

export function hasSubscriptionFeature(access, feature) {
  return access?.allowed === true && access.features?.[feature] === true
}
