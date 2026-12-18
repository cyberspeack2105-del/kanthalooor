import { LEGACY_SUBSCRIPTION_ENTITLEMENTS, validateSubscriptionEntitlements } from './subscription-entitlements.mjs'

export function validateSubscriptionPlan(input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : ''
  const description = typeof input?.description === 'string' ? input.description.trim() : ''
  const price = Number(input?.price)
  const durationDays = Number(input?.durationDays)
  const active = input?.active === undefined ? true : input.active
  const entitlements = input?.entitlements === undefined
    ? { value: structuredClone(LEGACY_SUBSCRIPTION_ENTITLEMENTS) }
    : validateSubscriptionEntitlements(input.entitlements)

  if (name.length < 3 || name.length > 60) return { error: 'Plan name must be 3–60 characters.' }
  if (description.length > 300) return { error: 'Plan description must be 300 characters or fewer.' }
  if (!Number.isFinite(price) || price < 1 || price > 1_000_000) return { error: 'Plan price must be between ₹1 and ₹10,00,000.' }
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) return { error: 'Plan duration must be from 1 to 3,650 days.' }
  if (typeof active !== 'boolean') return { error: 'Plan active status must be true or false.' }
  if (entitlements.error) return entitlements

  return {
    value: {
      name,
      description,
      pricePaise: Math.round(price * 100),
      durationDays,
      active,
      entitlements: entitlements.value,
    },
  }
}

export function validateSubscriptionPaymentReview(input) {
  const status = input?.status
  if (!['approved', 'rejected', 'needs_more_info'].includes(status)) {
    return { error: 'Choose approve, reject or request more payment proof.' }
  }

  const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) : ''
  if (status === 'approved' && (input.verifiedInRootqAccount !== true || input.tenantBindingConfirmed !== true)) {
    return { error: 'Confirm both ROOTQ account credit and the correct farmer account before activating this subscription.' }
  }
  if (status !== 'approved' && note.length < 5) {
    return { error: 'Add a specific reason or describe the additional proof required (at least 5 characters).' }
  }

  return {
    value: {
      status,
      note,
      verifiedInRootqAccount: status === 'approved',
      tenantBindingConfirmed: status === 'approved',
    },
  }
}

export function parseSubscriptionReceiptText(input) {
  const text = typeof input === 'string' ? input.trim().slice(0, 8000) : ''
  const amounts = new Set()
  const amountPattern = /(?:₹|INR\b|Rs\.?\s*)\s*([\d,]+(?:\.\d{1,2})?)/gi
  for (const match of text.matchAll(amountPattern)) {
    const rupees = Number(match[1].replace(/,/g, ''))
    if (Number.isFinite(rupees) && rupees > 0 && rupees <= 1_000_000) amounts.add(Math.round(rupees * 100))
  }

  const references = new Set()
  const referencePattern = /\b(?:UTR|UPI\s*(?:REF(?:ERENCE)?|TXN|TRANSACTION)|TXN(?:\s*ID)?|REF(?:ERENCE)?)\s*[:#-]?\s*([A-Z0-9]{8,24})\b/gi
  for (const match of text.matchAll(referencePattern)) references.add(match[1].toUpperCase())

  const upiIds = new Set()
  const upiPattern = /\b[a-z\d._-]{2,100}@[a-z\d.-]{2,40}\b/gi
  for (const match of text.matchAll(upiPattern)) upiIds.add(match[0])

  const dates = new Set()
  const datePattern = /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/g
  for (const match of text.matchAll(datePattern)) dates.add(match[0])

  return {
    text,
    amountsPaise: [...amounts],
    references: [...references],
    upiIds: [...upiIds],
    dates: [...dates],
    appearsSuccessful: /\b(success(?:ful)?|completed|paid|transaction\s+complete)\b/i.test(text),
  }
}
