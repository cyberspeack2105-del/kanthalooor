import { createHash } from 'node:crypto'
import { access, readFile } from 'node:fs/promises'
import path from 'node:path'
import mongoose from 'mongoose'
import { GridFSBucket, ObjectId } from 'mongodb'
import dotenv from 'dotenv'
import sharp from 'sharp'
import Farm from '../lib/models/Farm.ts'
import PricingRule from '../lib/models/PricingRule.ts'
import Slot from '../lib/models/Slot.ts'

dotenv.config({ path: '.env.local' })
dotenv.config()

const imageDirectory = path.join(process.cwd(), 'seed-images')
const farms = [
  {
    slug: 'demo-kanthalloor-apple-orchard',
    file: 'apple-farm.jpg',
    name: 'Demo Highland Apple Orchard',
    description: 'Development sample profile for an apple-growing farm in the cool highlands of Kanthalloor. Replace this sample content with owner-submitted details before using it publicly.',
    crops: ['Apple'],
    experiences: ['Farm walk', 'Fruit picking'],
    address: 'Kanthalloor, Idukki, Kerala',
    adultPrice: 180,
    childPrice: 90,
    addOn: { code: 'apple-tasting', name: 'Seasonal apple tasting', description: 'A small tasting experience, subject to harvest.', price: 80 },
    openDays: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    slug: 'demo-kanthalloor-strawberry-garden',
    file: 'strawberry-farm.jpg',
    name: 'Demo Valley Strawberry Garden',
    description: 'Development sample profile for a strawberry garden. The season, harvest and visitor experience must be confirmed by the real farm owner.',
    crops: ['Strawberry'],
    experiences: ['Fruit picking', 'Farm walk'],
    address: 'Kanthalloor, Idukki, Kerala',
    adultPrice: 200,
    childPrice: 100,
    addOn: { code: 'strawberry-picking', name: 'Strawberry picking', description: 'Picking availability depends on the real harvest.', price: 120 },
    openDays: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    slug: 'demo-kanthalloor-orange-farm',
    file: 'orange-farm.jpg',
    name: 'Demo Kanthalloor Orange Grove',
    description: 'Development sample profile for an orange-growing farm. This listing is demonstration data and is not an operating visitor venue.',
    crops: ['Orange'],
    experiences: ['Fruit picking', 'Farm walk'],
    address: 'Kanthalloor, Idukki, Kerala',
    adultPrice: 160,
    childPrice: 80,
    addOn: { code: 'orange-basket', name: 'Farm fruit basket', description: 'A sample add-on for development testing only.', price: 150 },
    openDays: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    slug: 'demo-kanthalloor-vegetable-terraces',
    file: 'vegetable-farm.jpg',
    name: 'Demo Mountain Vegetable Terraces',
    description: 'Development sample profile for a highland vegetable farm. Replace with accurate farm information and visitor policies before production.',
    crops: ['Vegetables', 'Leafy greens'],
    experiences: ['Farm walk', 'Organic food'],
    address: 'Kanthalloor, Idukki, Kerala',
    adultPrice: 120,
    childPrice: 60,
    addOn: { code: 'garden-harvest', name: 'Garden harvest basket', description: 'A sample add-on for local development.', price: 100 },
    openDays: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    slug: 'demo-kanthalloor-spice-garden',
    file: 'spice-farm.jpg',
    name: 'Demo Hill Country Spice Garden',
    description: 'Development sample profile for a spice garden. The sample contains no real business, contact or availability claims.',
    crops: ['Pepper', 'Cardamom'],
    experiences: ['Spice garden', 'Farm walk'],
    address: 'Kanthalloor, Idukki, Kerala',
    adultPrice: 150,
    childPrice: 75,
    addOn: { code: 'spice-walk', name: 'Guided spice walk', description: 'A sample experience for development testing.', price: 90 },
    openDays: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    slug: 'demo-kanthalloor-flower-farm',
    file: 'flower-farm.jpg',
    name: 'Demo Kanthalloor Flower Fields',
    description: 'Development sample profile for a flower farm. This is not a real listing and must not be presented as one.',
    crops: ['Seasonal flowers'],
    experiences: ['Farm walk', 'Flower garden'],
    address: 'Kanthalloor, Idukki, Kerala',
    adultPrice: 130,
    childPrice: 65,
    addOn: { code: 'flower-bunch', name: 'Farm flower bunch', description: 'A sample add-on for local development.', price: 110 },
    openDays: [0, 1, 2, 3, 4, 5, 6],
  },
]

function stableObjectId(value) {
  return new ObjectId(createHash('sha256').update(value).digest('hex').slice(0, 24))
}

function timeString(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function indiaToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

async function upload(bucket, filename, data, metadata) {
  return new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, { contentType: 'image/webp', metadata })
    stream.once('error', reject)
    stream.once('finish', () => resolve(stream.id))
    stream.end(data)
  })
}

async function main() {
  if (process.env.NODE_ENV === 'production' || process.env.SEED_DEMO_DATA !== 'true') {
    throw new Error('Refusing to seed demo farms. Set SEED_DEMO_DATA=true only in an isolated development database.')
  }
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.')

  const imagePaths = await Promise.all(farms.map(async (farm) => {
    const imagePath = path.join(imageDirectory, farm.file)
    await access(imagePath)
    return imagePath
  }))

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.MONGODB_DB || 'farmvisit',
    serverSelectionTimeoutMS: 10_000,
  })
  if (!mongoose.connection.db) throw new Error('MongoDB database connection is unavailable.')

  const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'farmImages' })
  const today = indiaToday()
  const [year, month, day] = today.split('-').map(Number)
  const start = new Date(Date.UTC(year, month - 1, day))
  const slotOperations = []

  for (let index = 0; index < farms.length; index += 1) {
    const data = farms[index]
    const source = await readFile(imagePaths[index])
    const optimized = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
      .rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 }).toBuffer({ resolveWithObject: true })
    const thumbnail = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
      .rotate().resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 76 }).toBuffer()
    const blur = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
      .rotate().resize({ width: 24, height: 24, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 35 }).toBuffer()
    const ownerId = stableObjectId(`rootq-demo-owner:${data.slug}`)
    const tenantId = stableObjectId(`rootq-demo-tenant:${data.slug}`)
    const existing = await Farm.findOne({ slug: data.slug }).select('_id images').lean()
    const farmId = existing?._id ?? stableObjectId(`rootq-demo-farm:${data.slug}`)
    const baseMetadata = {
      farmId: String(farmId),
      altText: `${data.name} development sample`,
      width: optimized.info.width,
      height: optimized.info.height,
      isDemoData: true,
    }
    const originalId = await upload(bucket, `${data.slug}.webp`, optimized.data, { ...baseMetadata, variant: 'original' })
    const thumbnailId = await upload(bucket, `${data.slug}-thumb.webp`, thumbnail, { ...baseMetadata, variant: 'thumbnail' })
    await Farm.updateOne(
      { _id: farmId },
      {
        $set: {
          tenantId,
          ownerId,
          slug: data.slug,
          name: data.name,
          description: data.description,
          crops: data.crops,
          experiences: data.experiences,
          location: { address: data.address },
          whatsappNumber: '',
          upiId: '',
          openDays: data.openDays,
          visitingHours: [{ startTime: '09:00', endTime: '17:00' }],
          slotDurationMinutes: 60,
          slotCapacity: 15,
          minimumLeadHours: 4,
          images: [{
            fileId: originalId,
            thumbnailId,
            altText: baseMetadata.altText,
            blurDataUrl: `data:image/webp;base64,${blur.toString('base64')}`,
            width: optimized.info.width,
            height: optimized.info.height,
          }],
          ratingAvg: 0,
          status: 'approved',
          isDemoData: true,
          rules: ['Development sample only. Do not rely on these details for a real visit.'],
        },
      },
      { upsert: true, runValidators: true },
    )
    await PricingRule.updateOne(
      { farmId, visitorType: 'adult' },
      { $set: { basePrice: data.adultPrice, weekendMultiplier: 1, seasonalRules: [], addOns: [data.addOn], active: true } },
      { upsert: true, runValidators: true },
    )
    await PricingRule.updateOne(
      { farmId, visitorType: 'child' },
      { $set: { basePrice: data.childPrice, weekendMultiplier: 1, seasonalRules: [], addOns: [], active: true } },
      { upsert: true, runValidators: true },
    )

    for (let offset = 0; offset < 90; offset += 1) {
      const visitDate = new Date(start)
      visitDate.setUTCDate(start.getUTCDate() + offset)
      if (!data.openDays.includes(visitDate.getUTCDay())) continue
      const date = `${visitDate.getUTCFullYear()}-${String(visitDate.getUTCMonth() + 1).padStart(2, '0')}-${String(visitDate.getUTCDate()).padStart(2, '0')}`
      for (let minute = 9 * 60; minute + 60 <= 17 * 60; minute += 60) {
        const startTime = timeString(minute)
        slotOperations.push({
          updateOne: {
            filter: { farmId, date, startTime },
            update: { $setOnInsert: { farmId, date, startTime, endTime: timeString(minute + 60), capacity: 15, booked: 0, active: true } },
            upsert: true,
          },
        })
      }
    }

    if (existing?.images?.length) {
      for (const image of existing.images) {
        if (await bucket.find({ _id: image.fileId }).hasNext()) await bucket.delete(image.fileId)
        if (await bucket.find({ _id: image.thumbnailId }).hasNext()) await bucket.delete(image.thumbnailId)
      }
    }
    console.log(`Seeded explicitly marked demo farm: ${data.slug}`)
  }

  for (let offset = 0; offset < slotOperations.length; offset += 500) {
    await Slot.bulkWrite(slotOperations.slice(offset, offset + 500), { ordered: false })
  }
  console.log(`Created or refreshed ${farms.length} demo farms and ${slotOperations.length} future slots. No bookings were seeded.`)
}

main()
  .catch((error) => {
    console.error('Demo seed failed:', error instanceof Error ? error.message : 'Unknown error')
    process.exitCode = 1
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect()
  })
