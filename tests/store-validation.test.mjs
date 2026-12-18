import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeStorePhone,
  storeOrderLookupSchema,
  storeOrderRequestSchema,
  storeSearchSchema,
} from '../lib/validation/store.ts'

test('store catalog filters validate and normalize pagination defaults', () => {
  assert.deepEqual(storeSearchSchema.parse({ search: '  apple  ' }), {
    search: 'apple',
    category: '',
    sort: 'recommended',
    page: 1,
  })
  assert.equal(storeSearchSchema.safeParse({ sort: 'arbitrary' }).success, false)
})

test('store orders require valid phone, quantities and unique product IDs', () => {
  const valid = {
    items: [{ productId: '0123456789abcdef01234567', quantity: 2 }],
    customer: { name: 'Customer One', phone: '9876543210' },
  }
  assert.equal(storeOrderRequestSchema.safeParse(valid).success, true)
  assert.equal(storeOrderRequestSchema.safeParse({ ...valid, items: [...valid.items, valid.items[0]] }).success, false)
  assert.equal(storeOrderRequestSchema.safeParse({ ...valid, customer: { ...valid.customer, phone: '12345' } }).success, false)
  assert.equal(storeOrderRequestSchema.safeParse({ ...valid, items: [{ ...valid.items[0], quantity: 0 }] }).success, false)
})

test('order lookup requires a checkout ID and normalizes Indian phone numbers', () => {
  assert.equal(storeOrderLookupSchema.safeParse({ checkoutId: 'RQO-0123456789', phone: '+91 98765 43210' }).success, true)
  assert.equal(storeOrderLookupSchema.safeParse({ checkoutId: 'RQO-short', phone: '9876543210' }).success, false)
  assert.equal(normalizeStorePhone('98765-43210'), '+919876543210')
})
