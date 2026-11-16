import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateBookingPrice,
  capacityReservationFilter,
  hasRemainingCapacity,
  indiaDateString,
  isPastBookingDate,
} from '../lib/booking-logic.ts'

const pricing = [
  {
    visitorType: 'adult',
    basePrice: 100,
    weekendMultiplier: 2,
    seasonalRules: [{ from: '2027-01-01', to: '2027-01-31', multiplier: 1.5 }],
    addOns: [{ code: 'walk', name: 'Guided walk', description: '', price: 40, active: true }],
  },
  {
    visitorType: 'child',
    basePrice: 50,
    weekendMultiplier: 2,
    seasonalRules: [{ from: '2027-01-01', to: '2027-01-31', multiplier: 1.5 }],
    addOns: [],
  },
]

test('calculates server price using weekend, season, visitor types and add-ons', () => {
  const result = calculateBookingPrice(
    '2027-01-02',
    { adults: 2, children: 1 },
    [{ code: 'walk', quantity: 2 }],
    pricing,
  )

  assert.deepEqual(result, {
    adultUnitPrice: 300,
    childUnitPrice: 150,
    adultTotal: 600,
    childTotal: 150,
    addOnsTotal: 80,
    total: 830,
    addOns: [{ code: 'walk', name: 'Guided walk', quantity: 2, unitPrice: 40 }],
  })
})

test('rejects missing adult or child pricing and unavailable add-ons', () => {
  assert.throws(() => calculateBookingPrice('2027-01-04', { adults: 1, children: 0 }, [], []), /adult ticket pricing/)
  assert.throws(() => calculateBookingPrice('2027-01-04', { adults: 1, children: 1 }, [], [pricing[0]]), /child ticket pricing/)
  assert.throws(() => calculateBookingPrice('2027-01-04', { adults: 1, children: 0 }, [{ code: 'unknown', quantity: 1 }], pricing), /no longer available/)
})

test('capacity checks include exact limits and reject invalid party sizes', () => {
  assert.equal(hasRemainingCapacity(10, 7, 3), true)
  assert.equal(hasRemainingCapacity(10, 7, 4), false)
  assert.equal(hasRemainingCapacity(10, 7, 0), false)
  assert.equal(hasRemainingCapacity(10, 7, 1.5), false)
  assert.deepEqual(capacityReservationFilter(3), {
    active: true,
    $expr: { $lte: [{ $add: ['$booked', 3] }, '$capacity'] },
  })
})

test('uses the Kanthalloor calendar date for date and past-date checks', () => {
  const lateUtc = new Date('2027-01-01T20:00:00.000Z')
  assert.equal(indiaDateString(lateUtc), '2027-01-02')
  assert.equal(isPastBookingDate('2027-01-01', lateUtc), true)
  assert.equal(isPastBookingDate('2027-01-02', lateUtc), false)
})
