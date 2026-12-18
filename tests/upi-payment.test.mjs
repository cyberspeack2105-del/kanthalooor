import test from 'node:test'
import assert from 'node:assert/strict'
import { createFarmBookingWhatsAppUrl, createFarmUpiPayment, createRootqSubscriptionUpiPayment, normalizeIndianPaymentPhone } from '../lib/upi-payment.mjs'
import { parseSubscriptionReceiptText, validateSubscriptionPaymentReview, validateSubscriptionPlan } from '../lib/subscriptions.mjs'
import { hasSubscriptionFeature, resolveSubscriptionAccess } from '../lib/subscription-entitlements.mjs'

test('farm payment QR URI carries only validated UPI payee, booking reference, INR and exact amount', () => {
  const uri = createFarmUpiPayment({
    upiId: 'owner@okaxis',
    farmName: 'Kanthalloor Farm & Orchard',
    bookingId: 'RQ-ABC1234567',
    amount: 1250.5,
  })
  assert.ok(uri?.startsWith('upi://pay?'))
  const params = new URLSearchParams(uri.slice('upi://pay?'.length))
  assert.equal(params.get('pa'), 'owner@okaxis')
  assert.equal(params.get('pn'), 'Kanthalloor Farm & Orchard')
  assert.equal(params.get('am'), '1250.50')
  assert.equal(params.get('cu'), 'INR')
  assert.equal(params.get('tn'), 'ROOTQ RQ-ABC1234567')
  assert.equal(params.has('customer'), false)
  assert.equal(createFarmUpiPayment({ upiId: 'not-an-upi-id', farmName: 'Farm', bookingId: 'RQ-ABC1234567', amount: 100 }), null)
  assert.equal(createFarmUpiPayment({ upiId: 'owner@upi', farmName: 'Farm', bookingId: 'RQ-ABC1234567', amount: 0 }), null)
})

test('farm WhatsApp payment message opens the correct owner chat with booking reference and amount', () => {
  const url = createFarmBookingWhatsAppUrl({
    phone: '+91 98765 43210',
    bookingId: 'RQ-ABC1234567',
    farmName: 'Kanthalloor Farm',
    date: '2026-12-01',
    startTime: '10:00',
    endTime: '11:00',
    adults: 2,
    children: 1,
    amount: 850,
  })
  assert.ok(url?.startsWith('https://wa.me/919876543210?text='))
  const text = new URL(url).searchParams.get('text') ?? ''
  assert.match(text, /RQ-ABC1234567/)
  assert.match(text, /₹850/)
  assert.match(text, /payment screenshot/)
  assert.equal(normalizeIndianPaymentPhone('98765-43210'), '919876543210')
  assert.equal(normalizeIndianPaymentPhone('123456'), null)
})

test('ROOTQ subscription UPI intent uses the server plan amount and a SaaS payment reference', () => {
  const uri = createRootqSubscriptionUpiPayment({
    upiId: 'rootq@okaxis',
    amount: 1499,
    reference: 'RQSUB-A1B2C3D4E5',
  })
  assert.ok(uri?.startsWith('upi://pay?'))
  const params = new URLSearchParams(uri.slice('upi://pay?'.length))
  assert.equal(params.get('pa'), 'rootq@okaxis')
  assert.equal(params.get('pn'), 'ROOTQ FarmVisit')
  assert.equal(params.get('am'), '1499.00')
  assert.equal(params.get('cu'), 'INR')
  assert.equal(params.get('tn'), 'ROOTQ SaaS RQSUB-A1B2C3D4E5')
  assert.equal(createRootqSubscriptionUpiPayment({ upiId: 'bad', amount: 1499, reference: 'RQSUB-A1B2C3D4E5' }), null)
  assert.equal(createRootqSubscriptionUpiPayment({ upiId: 'rootq@upi', amount: 0, reference: 'RQSUB-A1B2C3D4E5' }), null)
})

test('subscription plan validation stores precise paise and rejects invalid durations or amounts', () => {
  assert.deepEqual(validateSubscriptionPlan({ name: 'ROOTQ Growth', description: 'Bookings and shop tools', price: 1499.5, durationDays: 30 }).value, {
    name: 'ROOTQ Growth',
    description: 'Bookings and shop tools',
    pricePaise: 149950,
    durationDays: 30,
    active: true,
    entitlements: {
      features: { bookingManagement: true, qrCheckIn: true, farmShop: true, analytics: true },
      limits: { maxProducts: null },
    },
  })
  assert.equal(validateSubscriptionPlan({ name: 'x', price: 0, durationDays: 0 }).error !== undefined, true)
})

test('subscription plan entitlements validate feature switches and product caps', () => {
  const plan = validateSubscriptionPlan({
    name: 'ROOTQ Starter',
    price: 499,
    durationDays: 30,
    entitlements: {
      features: { bookingManagement: true, qrCheckIn: false, farmShop: true, analytics: false },
      limits: { maxProducts: 12 },
    },
  })
  assert.equal(plan.error, undefined)
  assert.deepEqual(plan.value.entitlements, {
    features: { bookingManagement: true, qrCheckIn: false, farmShop: true, analytics: false },
    limits: { maxProducts: 12 },
  })
  assert.match(validateSubscriptionPlan({
    name: 'ROOTQ Starter',
    price: 499,
    durationDays: 30,
    entitlements: {
      features: { bookingManagement: true, qrCheckIn: false, farmShop: true, analytics: false },
      limits: { maxProducts: 1.5 },
    },
  }).error, /whole number/)
})

test('subscription access denies farms without a plan and applies feature and expiry policy', () => {
  assert.equal(resolveSubscriptionAccess(null, null).allowed, false)
  const now = new Date('2026-11-19T00:00:00.000Z')
  const plan = {
    name: 'ROOTQ Starter',
    entitlements: {
      features: { bookingManagement: true, qrCheckIn: false, farmShop: true, analytics: false },
      limits: { maxProducts: 12 },
    },
  }
  const active = resolveSubscriptionAccess({
    status: 'active',
    expiresAt: new Date('2026-12-19T00:00:00.000Z'),
  }, plan, now)
  assert.equal(hasSubscriptionFeature(active, 'bookingManagement'), true)
  assert.equal(hasSubscriptionFeature(active, 'qrCheckIn'), false)
  assert.equal(active.limits.maxProducts, 12)

  const expired = resolveSubscriptionAccess({
    status: 'expired',
    expiresAt: new Date('2026-10-19T00:00:00.000Z'),
  }, plan, now)
  assert.equal(expired.allowed, true)
  assert.equal(expired.status, 'expired')
  assert.equal(hasSubscriptionFeature(expired, 'farmShop'), true)
})

test('subscription approval requires manual ROOTQ credit and tenant confirmations', () => {
  assert.match(validateSubscriptionPaymentReview({ status: 'approved', verifiedInRootqAccount: true }).error, /both ROOTQ account credit and the correct farmer account/)
  assert.match(validateSubscriptionPaymentReview({ status: 'approved', tenantBindingConfirmed: true }).error, /both ROOTQ account credit and the correct farmer account/)
  assert.deepEqual(validateSubscriptionPaymentReview({
    status: 'approved',
    verifiedInRootqAccount: true,
    tenantBindingConfirmed: true,
  }).value, {
    status: 'approved',
    note: '',
    verifiedInRootqAccount: true,
    tenantBindingConfirmed: true,
  })
})

test('subscription request-more-proof and rejection actions require a recorded reason', () => {
  assert.match(validateSubscriptionPaymentReview({ status: 'needs_more_info', note: 'no' }).error, /at least 5 characters/)
  assert.deepEqual(validateSubscriptionPaymentReview({ status: 'needs_more_info', note: 'Need clearer transfer receipt.' }).value, {
    status: 'needs_more_info',
    note: 'Need clearer transfer receipt.',
    verifiedInRootqAccount: false,
    tenantBindingConfirmed: false,
  })
  assert.match(validateSubscriptionPaymentReview({ status: 'rejected' }).error, /at least 5 characters/)
  assert.match(validateSubscriptionPaymentReview({ status: 'unknown' }).error, /Choose approve, reject or request more payment proof/)
})

test('local receipt OCR parsing extracts candidate payment details without confirming payment', () => {
  const receipt = parseSubscriptionReceiptText('Payment Successful\nAmount: INR 1,499.00\nUTR: 123456789012\nDate: 16/11/2026\nrootq@okaxis')
  assert.deepEqual(receipt.amountsPaise, [149900])
  assert.deepEqual(receipt.references, ['123456789012'])
  assert.deepEqual(receipt.upiIds, ['rootq@okaxis'])
  assert.deepEqual(receipt.dates, ['16/11/2026'])
  assert.equal(receipt.appearsSuccessful, true)
})
