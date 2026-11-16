import type { FarmAddOn, PricingRuleRecord } from '@/lib/models/PricingRule'

export type RequestedAddOn = { code: string; quantity: number }
export type PricingInput = Pick<PricingRuleRecord, 'visitorType' | 'basePrice' | 'weekendMultiplier' | 'seasonalRules' | 'addOns'> & { active?: boolean }

export type PriceBreakdown = {
  adultUnitPrice: number
  childUnitPrice: number
  adultTotal: number
  childTotal: number
  addOnsTotal: number
  total: number
  addOns: { code: string; name: string; quantity: number; unitPrice: number }[]
}

function seasonalMultiplier(date: string, rules: PricingRuleRecord['seasonalRules']) {
  return rules
    .filter((rule) => rule.from <= date && date <= rule.to)
    .reduce((highest, rule) => Math.max(highest, rule.multiplier), 1)
}

function unitPrice(rule: PricingInput | undefined, date: string) {
  if (!rule) return 0
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay()
  const weekend = weekday === 0 || weekday === 6 ? rule.weekendMultiplier : 1
  return Math.round(rule.basePrice * weekend * seasonalMultiplier(date, rule.seasonalRules))
}

export function calculateBookingPrice(
  date: string,
  visitors: { adults: number; children: number },
  requestedAddOns: RequestedAddOn[],
  rules: PricingInput[],
): PriceBreakdown {
  const adultRule = rules.find((rule) => rule.visitorType === 'adult' && rule.active !== false)
  const childRule = rules.find((rule) => rule.visitorType === 'child' && rule.active !== false)
  if (!adultRule) throw new Error('This farm has not configured adult ticket pricing yet.')
  if (visitors.children > 0 && !childRule) throw new Error('This farm has not configured child ticket pricing yet.')

  const availableAddOns = new Map<string, FarmAddOn>()
  for (const rule of rules) {
    for (const addOn of rule.addOns) {
      if (addOn.active) availableAddOns.set(addOn.code, addOn)
    }
  }

  const addOns = requestedAddOns.map(({ code, quantity }) => {
    const addOn = availableAddOns.get(code)
    if (!addOn) throw new Error('One of the selected experiences is no longer available.')
    return { code, name: addOn.name, quantity, unitPrice: addOn.price }
  })

  const adultUnitPrice = unitPrice(adultRule, date)
  const childUnitPrice = unitPrice(childRule, date)
  const adultTotal = adultUnitPrice * visitors.adults
  const childTotal = childUnitPrice * visitors.children
  const addOnsTotal = addOns.reduce((total, addOn) => total + addOn.unitPrice * addOn.quantity, 0)

  return {
    adultUnitPrice,
    childUnitPrice,
    adultTotal,
    childTotal,
    addOnsTotal,
    total: adultTotal + childTotal + addOnsTotal,
    addOns,
  }
}

export function hasRemainingCapacity(capacity: number, booked: number, requested: number) {
  return Number.isInteger(requested) && requested > 0 && booked + requested <= capacity
}

export function capacityReservationFilter(requested: number) {
  return {
    active: true,
    $expr: { $lte: [{ $add: ['$booked', requested] }, '$capacity'] },
  }
}

export function indiaDateString(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function isPastBookingDate(date: string, now = new Date()) {
  return date < indiaDateString(now)
}
