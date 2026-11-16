import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import dotenv from 'dotenv'
import Farm from '../lib/models/Farm.ts'
import Booking from '../lib/models/Booking.ts'
import PricingRule from '../lib/models/PricingRule.ts'
import Slot from '../lib/models/Slot.ts'

dotenv.config({ path: '.env.local' })
dotenv.config()

const baseUrl = process.env.BASE_URL || 'http://localhost:3000'
const slug = `rootq-e2e-${randomUUID().slice(0, 8)}`
let createdBookingId
let testFarmId
let visitorPhone

function futureVisitDate() {
  const date = new Date(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date()) + 'T00:00:00.000Z')
  date.setUTCDate(date.getUTCDate() + 2)
  return {
    date: date.toISOString().slice(0, 10),
    month: date.toISOString().slice(0, 7),
    day: date.getUTCDay(),
  }
}

function phoneNumber() {
  const prefix = randomInt(6, 10)
  return `+91${prefix}${String(randomInt(0, 1_000_000_000)).padStart(9, '0')}`
}

async function postJson(path, data) {
  const response = await fetch(new URL(path, baseUrl), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return { response, body: await response.json() }
}

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required for end-to-end cleanup.')
  await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'farmvisit' })
  const visit = futureVisitDate()
  const ownerId = new mongoose.Types.ObjectId()
  const farm = await Farm.create({
    tenantId: ownerId,
    ownerId,
    slug,
    name: 'Temporary ROOTQ booking test farm',
    description: 'Disposable automated booking test data. Not a real farm or public visitor destination.',
    crops: [],
    experiences: [],
    location: { address: 'Kanthalloor, Idukki, Kerala' },
    openDays: [visit.day],
    visitingHours: [{ startTime: '12:00', endTime: '13:00' }],
    slotDurationMinutes: 60,
    slotCapacity: 5,
    minimumLeadHours: 4,
    images: [],
    ratingAvg: 0,
    status: 'approved',
    isDemoData: false,
    rules: [],
  })
  testFarmId = farm._id
  const slot = await Slot.create({
    farmId: farm._id,
    date: visit.date,
    startTime: '12:00',
    endTime: '13:00',
    capacity: 5,
    booked: 0,
    active: true,
  })
  await PricingRule.create({
    farmId: farm._id,
    visitorType: 'adult',
    basePrice: 180,
    weekendMultiplier: 1,
    seasonalRules: [],
    addOns: [],
    active: true,
  })
  visitorPhone = phoneNumber()
  const idempotencyKey = randomUUID()
  const bookingPayload = {
    farmSlug: slug,
    slotId: String(slot._id),
    date: visit.date,
    visitors: { adults: 1, children: 0 },
    addOns: [],
    customer: { name: `ROOTQ E2E ${Date.now()}`, phone: visitorPhone, email: '' },
    payment: { method: 'cash' },
    idempotencyKey,
    website: '',
  }

  const created = await postJson('/api/bookings', bookingPayload)
  assert.equal(created.response.status, 201, created.body.error)
  assert.match(created.body.bookingId, /^RQ-[A-Z0-9]{10}$/)
  createdBookingId = created.body.bookingId
  assert.equal(created.body.status, 'confirmed')
  assert.ok(created.body.total > 0)

  const duplicate = await postJson('/api/bookings', bookingPayload)
  assert.equal(duplicate.response.status, 200)
  assert.equal(duplicate.body.bookingId, createdBookingId)
  assert.equal(duplicate.body.reused, true)

  const [ticketResponse, lookup] = await Promise.all([
    fetch(new URL(`/api/bookings/${createdBookingId}/ticket`, baseUrl)),
    postJson('/api/bookings/lookup', { bookingId: createdBookingId, phone: visitorPhone, website: '' }),
  ])
  const ticket = await ticketResponse.json()
  assert.equal(ticketResponse.status, 200, ticket.error)
  assert.match(ticket.ticket.qrDataUrl, /^data:image\/png;base64,/)
  assert.equal(lookup.response.status, 200, lookup.body.error)
  assert.equal(lookup.body.booking.bookingId, createdBookingId)
  console.log(`Booking e2e passed for ${createdBookingId}.`)
}

main()
  .catch((error) => {
    console.error('Booking e2e failed:', error instanceof Error ? error.message : 'Unknown error')
    process.exitCode = 1
  })
  .finally(async () => {
    if (createdBookingId) {
      const booking = await Booking.findOneAndDelete({ bookingId: createdBookingId }).select('slotId visitors').lean()
      if (booking) {
        const visitorCount = booking.visitors.adults + booking.visitors.children
        await Slot.updateOne({ _id: booking.slotId }, { $inc: { booked: -visitorCount } })
      }
    } else if (testFarmId) {
      await Booking.deleteMany({ farmId: testFarmId })
    }
    if (testFarmId) {
      await Promise.all([
        Slot.deleteMany({ farmId: testFarmId }),
        PricingRule.deleteMany({ farmId: testFarmId }),
        Farm.deleteOne({ _id: testFarmId }),
      ])
    }
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect()
  })
