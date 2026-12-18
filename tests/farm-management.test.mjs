import test from 'node:test'
import assert from 'node:assert/strict'
import { validateFarmProduct, validateFarmProfile } from '../lib/farm-management.mjs'

const categories = new Set(['Strawberry Farm', 'Organic Farm'])
const profile = {
  ownerName: 'Farm Owner',
  phone: '+91 98765 43210',
  farmName: 'Kanthalloor Berries',
  category: 'Strawberry Farm',
  description: 'A family farm growing berries in Kanthalloor.',
  address: 'Kanthalloor, Idukki, Kerala',
  mapUrl: 'https://maps.example/farm',
  crops: 'Strawberry, Apple\nStrawberry',
  experiences: 'Fruit picking, Farm walk',
}

test('farm profile validation normalizes lists and accepts only safe map URLs and categories', () => {
  const result = validateFarmProfile(profile, categories)
  assert.deepEqual(result.value?.crops, ['Strawberry', 'Apple'])
  assert.deepEqual(result.value?.experiences, ['Fruit picking', 'Farm walk'])
  assert.deepEqual(validateFarmProfile({ ...profile, village: 'Kanthalloor', district: 'Idukki', state: 'Kerala', pinCode: '685620', latitude: 10.22, longitude: 77.24 }, categories).value?.pinCode, '685620')
  assert.match(validateFarmProfile({ ...profile, latitude: 10.22 }, categories).error, /both latitude and longitude/)
  assert.match(validateFarmProfile({ ...profile, pinCode: '123' }, categories).error, /six digits/)
  assert.match(validateFarmProfile({ ...profile, mapUrl: 'javascript:alert(1)' }, categories).error, /HTTP or HTTPS/)
  assert.match(validateFarmProfile({ ...profile, category: 'Unknown Farm' }, categories).error, /category/)
})

test('product validation accepts valid stock records and rejects invalid price or stock', () => {
  const product = { name: 'Fresh berries', description: 'Picked fresh from the farm.', category: 'Fruit', price: 250, unit: 'kg', stock: 12 }
  assert.deepEqual(validateFarmProduct(product).value, product)
  assert.match(validateFarmProduct({ ...product, price: -1 }).error, /price/)
  assert.match(validateFarmProduct({ ...product, price: 12.345 }).error, /two decimal places/)
  assert.match(validateFarmProduct({ ...product, stock: 1.5 }).error, /whole number/)
})
