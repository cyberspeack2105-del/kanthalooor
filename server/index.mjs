import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import { GridFSBucket, ObjectId } from 'mongodb'
import sharp from 'sharp'
import QRCode from 'qrcode'
import dotenv from 'dotenv'
import { bookingQrTokenFromScannedValue } from '../lib/qr-token.mjs'
import { validateFarmProduct, validateFarmProfile } from '../lib/farm-management.mjs'
import { createRootqSubscriptionUpiPayment } from '../lib/upi-payment.mjs'
import { parseSubscriptionReceiptText, validateSubscriptionPaymentReview, validateSubscriptionPlan } from '../lib/subscriptions.mjs'
import { createEmptyWebsiteContent, unauthorizedWebsiteSection, validateWebsiteContent } from '../lib/farm-website.mjs'
import {
  hasSubscriptionFeature,
  normalizeSubscriptionEntitlements,
  resolveSubscriptionAccess,
  validateSubscriptionEntitlements,
} from '../lib/subscription-entitlements.mjs'

dotenv.config({ path: '.env.local' })
dotenv.config()

const scrypt = promisify(scryptCallback)
const databaseUri = process.env.MONGODB_URI
const port = Number(process.env.API_PORT ?? 3001)
const allowedOrigin = process.env.APP_ORIGIN
const attempts = new Map()
const adminSessions = new Map()
const adminLoginAttempts = new Map()
const ownerSessions = new Map()
const ownerLoginAttempts = new Map()
const managerSessions = new Map()
const managerLoginAttempts = new Map()
const managerInviteAttempts = new Map()
const checkInAttempts = new Map()
const receiptOcrAttempts = new Map()
let receiptOcrBusy = false
const farmTypes = new Set([
  'Strawberry Farm',
  'Apple Farm',
  'Orange Farm',
  'Plum Farm',
  'Peach Farm',
  'Gooseberry Farm',
  'Vegetable Farm',
  'Organic Farm',
  'Mixed Crop Farm',
  'Other Agricultural Experience',
])

const ownerSchema = new mongoose.Schema(
  {
    ownerName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
    passwordSalt: { type: String, required: true, select: false },
    farm: {
      name: { type: String, required: true, trim: true, maxlength: 100 },
      category: { type: String, required: true, enum: [...farmTypes] },
      description: { type: String, required: true, trim: true, maxlength: 2000 },
      address: { type: String, required: true, trim: true, maxlength: 500 },
      mapUrl: { type: String, required: true, trim: true, maxlength: 2048 },
      village: { type: String, trim: true, maxlength: 100, default: '' },
      district: { type: String, trim: true, maxlength: 100, default: '' },
      state: { type: String, trim: true, maxlength: 100, default: '' },
      pinCode: { type: String, trim: true, maxlength: 6, default: '' },
      area: { type: String, trim: true, maxlength: 100, default: '' },
      startingPrice: { type: Number, min: 0, max: 1_000_000 },
      coordinates: {
        latitude: { type: Number, min: 8.0, max: 13.0 },
        longitude: { type: Number, min: 74.0, max: 78.0 },
      },
      contactPhone: { type: String, required: true, trim: true, maxlength: 20 },
      photoUrls: [{ type: String, trim: true, maxlength: 2048 }],
      availableCrops: [{ type: String, trim: true, maxlength: 60 }],
      experiences: [{ type: String, trim: true, maxlength: 120 }],
    },
    termsAcceptedAt: { type: Date, required: true },
    role: { type: String, enum: ['owner'], default: 'owner', immutable: true },
    status: { type: String, enum: ['pending_review', 'active', 'rejected'], default: 'pending_review' },
  },
  { timestamps: true, collection: 'farm_owners', strict: 'throw' },
)

const FarmOwner = mongoose.models.FarmOwner ?? mongoose.model('FarmOwner', ownerSchema)
const farmCollection = () => mongoose.connection.collection('farms')
const pricingCollection = () => mongoose.connection.collection('pricing_rules')
const productCollection = () => mongoose.connection.collection('farm_products')
const subscriptionPlanCollection = () => mongoose.connection.collection('subscription_plans')
const subscriptionPaymentCollection = () => mongoose.connection.collection('subscription_payment_submissions')
const farmSubscriptionCollection = () => mongoose.connection.collection('farm_subscriptions')
const farmManagerCollection = () => mongoose.connection.collection('farm_managers')
const farmWebsiteCollection = () => mongoose.connection.collection('farm_website_content')
const farmNotificationCollection = () => mongoose.connection.collection('farm_notifications')
let subscriptionIndexesPromise
let websiteIndexesPromise

function ensureWebsiteIndexes() {
  if (!websiteIndexesPromise) {
    websiteIndexesPromise = Promise.all([
      farmManagerCollection().createIndex({ email: 1 }, { unique: true }),
      farmManagerCollection().createIndex({ tenantId: 1, status: 1 }),
      farmWebsiteCollection().createIndex({ farmId: 1 }, { unique: true }),
      farmWebsiteCollection().createIndex({ tenantId: 1, farmId: 1 }, { unique: true }),
    ]).catch((error) => {
      websiteIndexesPromise = null
      throw error
    })
  }
  return websiteIndexesPromise
}

function ensureSubscriptionIndexes() {
  if (!subscriptionIndexesPromise) {
    subscriptionIndexesPromise = Promise.all([
      subscriptionPaymentCollection().createIndex({ paymentReference: 1 }, { unique: true }),
      subscriptionPaymentCollection().createIndex({ ownerId: 1, status: 1, createdAt: -1 }),
      subscriptionPaymentCollection().createIndex({ openPaymentOwner: 1 }, { unique: true, sparse: true }),
      farmSubscriptionCollection().createIndex({ ownerId: 1 }, { unique: true }),
      farmSubscriptionCollection().createIndex({ status: 1, expiresAt: 1 }),
      subscriptionPlanCollection().createIndex({ active: 1, createdAt: -1 }),
    ]).catch((error) => {
      subscriptionIndexesPromise = null
      throw error
    })
  }
  return subscriptionIndexesPromise
}

function validUpiId(value) {
  return typeof value === 'string' && /^[a-z\d._-]{2,100}@[a-z\d.-]{2,40}$/i.test(value.trim())
}

async function ownerSubscriptionAccess(ownerId) {
  const ownerObjectId = new ObjectId(ownerId)
  const subscription = await farmSubscriptionCollection().findOne({ ownerId: ownerObjectId })
  const plan = subscription?.planId
    ? await subscriptionPlanCollection().findOne({ _id: subscription.planId })
    : null
  return resolveSubscriptionAccess(subscription, plan)
}

function requireSubscriptionFeature(response, access, feature) {
  if (hasSubscriptionFeature(access, feature)) return true
  sendJson(response, 403, {
    error: access.allowed
      ? 'This feature is not included in your ROOTQ subscription plan.'
      : 'An active ROOTQ subscription is required to use this feature.',
    code: access.allowed ? 'feature_not_in_plan' : 'subscription_required',
    feature,
    ...(access.planName ? { planName: access.planName } : {}),
  })
  return false
}

async function insertOwnerProductWithLimit(product, maxProducts, planName) {
  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      const subscriptions = farmSubscriptionCollection()
      const subscription = await subscriptions.findOne({ ownerId: product.ownerId }, { session })
      if (!subscription) throw Object.assign(new Error('An active ROOTQ subscription is required to manage farm products.'), { status: 403 })

      const storedCount = subscription.usage?.productCount
      const productCount = Number.isInteger(storedCount) && storedCount >= 0
        ? storedCount
        : await productCollection().countDocuments({ farmId: product.farmId, ownerId: product.ownerId }, { session })
      if (maxProducts !== null && productCount >= maxProducts) {
        throw Object.assign(new Error(`Your ${planName} plan allows up to ${maxProducts} products. Remove an existing product or update the plan.`), { status: 409 })
      }

      const usageFilter = storedCount === undefined
        ? { 'usage.productCount': { $exists: false } }
        : { 'usage.productCount': storedCount }
      const counter = await subscriptions.updateOne(
        { _id: subscription._id, ...usageFilter },
        { $set: { 'usage.productCount': productCount + 1, updatedAt: new Date() } },
        { session },
      )
      if (counter.modifiedCount !== 1) throw Object.assign(new Error('Product usage changed. Refresh and try again.'), { status: 409 })
      await productCollection().insertOne(product, { session })
    })
  } finally {
    await session.endSession()
  }
}

async function subscriptionOwnerContext(ownerIdValue) {
  const ownerId = new ObjectId(ownerIdValue)
  const [farm, owner] = await Promise.all([
    farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } }),
    FarmOwner.findOne({ _id: ownerId, status: 'active' }).select('_id ownerName email'),
  ])
  return farm && owner ? { ownerId, farm, owner } : null
}

function farmSlug(name, ownerId) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'kanthalloor-farm'
  return `${base}-${String(ownerId).slice(-8)}`
}

async function readImage(request, maximumBytes) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > maximumBytes) throw Object.assign(new Error('Image must be 5 MB or smaller.'), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function imageType(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

function gridFsUpload(bucket, filename, bytes, metadata) {
  return new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, { contentType: 'image/webp', metadata })
    stream.once('error', reject)
    stream.once('finish', () => resolve(stream.id))
    stream.end(bytes)
  })
}

async function gridFsDownloadBuffer(bucket, fileId, maximumBytes = 5 * 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of bucket.openDownloadStream(fileId)) {
    size += chunk.length
    if (size > maximumBytes) throw new Error('Stored payment proof exceeds the processing limit.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(payload))
}

function allowOrigin(request, response) {
  const origin = request.headers.origin
  let localOrigin = false
  if (origin && !allowedOrigin) {
    try {
      const parsedOrigin = new URL(origin)
      localOrigin = ['localhost', '127.0.0.1'].includes(parsedOrigin.hostname)
        && (Number(parsedOrigin.port) === 3000
          || (Number(parsedOrigin.port) >= 5173 && Number(parsedOrigin.port) <= 5199))
    } catch {
      localOrigin = false
    }
  }
  const permitted = allowedOrigin ? origin === allowedOrigin : localOrigin

  if (origin && !permitted) {
    sendJson(response, 403, { error: 'This origin is not allowed.' })
    return false
  }

  if (origin) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Vary', 'Origin')
  }
  return true
}

function validateOwner(input) {
  const ownerName = typeof input.ownerName === 'string' ? input.ownerName.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim() : ''
  const password = typeof input.password === 'string' ? input.password : ''
  const farmName = typeof input.farmName === 'string' ? input.farmName.trim() : ''
  const farmAddress = typeof input.farmAddress === 'string' ? input.farmAddress.trim() : ''
  const farmCategory = typeof input.farmCategory === 'string' ? input.farmCategory : ''
  const farmDescription = typeof input.farmDescription === 'string' ? input.farmDescription.trim() : ''
  const mapUrl = typeof input.mapUrl === 'string' ? input.mapUrl.trim() : ''
  const contactPhone = typeof input.contactPhone === 'string' ? input.contactPhone.trim() : ''
  const startingPrice = input.startingPrice === '' || input.startingPrice == null ? undefined : Number(input.startingPrice)
  const latitude = input.latitude === '' || input.latitude == null ? undefined : Number(input.latitude)
  const longitude = input.longitude === '' || input.longitude == null ? undefined : Number(input.longitude)
  const availableCrops = input.availableCrops
  const experiences = input.experiences
  const photoUrls = input.photoUrls

  if (input.acceptTerms !== true) return { error: 'Please accept the farm registration terms.' }
  if (ownerName.length < 2 || ownerName.length > 80) return { error: 'Enter your name (2–80 characters).' }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' }
  if (!/^\+?[0-9\s()-]{8,20}$/.test(phone)) return { error: 'Enter a valid phone number.' }
  if (password.length < 10 || password.length > 128) return { error: 'Password must be 10–128 characters.' }
  if (farmName.length < 2 || farmName.length > 100) return { error: 'Enter your farm name (2–100 characters).' }
  if (!farmTypes.has(farmCategory)) return { error: 'Choose a valid farm category.' }
  if (farmDescription.length < 20 || farmDescription.length > 2000) return { error: 'Describe your farm in 20–2,000 characters.' }
  if (farmAddress.length < 8 || farmAddress.length > 500) return { error: 'Enter the actual farm address.' }
  if (!farmAddress.toLowerCase().includes('kanthalloor')) return { error: 'ROOTQ is currently accepting registrations for farms in Kanthalloor, Idukki only.' }
  if (!/^https:\/\/(www\.)?google\.[a-z.]+\/maps|https:\/\/maps\.google\.[a-z.]+\/maps|https:\/\/maps\.app\.goo\.gl\//i.test(mapUrl) || mapUrl.length > 2048) return { error: 'Enter a valid Google Maps link.' }
  if (!/^\+?[0-9\s()-]{8,20}$/.test(contactPhone)) return { error: 'Enter a valid farm contact number.' }
  if (startingPrice !== undefined && (!Number.isFinite(startingPrice) || startingPrice < 0 || startingPrice > 1_000_000)) return { error: 'Enter a starting ticket price from ₹0 to ₹10,00,000, or leave it blank.' }
  if (latitude !== undefined && (!Number.isFinite(latitude) || latitude < 8.0 || latitude > 13.0)) return { error: 'Enter a valid Kerala latitude, or leave it blank.' }
  if (longitude !== undefined && (!Number.isFinite(longitude) || longitude < 74.0 || longitude > 78.0)) return { error: 'Enter a valid Kerala longitude, or leave it blank.' }
  if (!Array.isArray(availableCrops) || availableCrops.length > 30 || availableCrops.some((crop) => typeof crop !== 'string' || crop.trim().length < 2 || crop.trim().length > 60)) return { error: 'Enter up to 30 valid crop names.' }
  if (!Array.isArray(experiences) || experiences.length > 20 || experiences.some((item) => typeof item !== 'string' || item.trim().length < 3 || item.trim().length > 120)) return { error: 'Enter up to 20 valid farm experiences.' }
  if (!Array.isArray(photoUrls) || photoUrls.length > 10 || photoUrls.some((photo) => {
    if (typeof photo !== 'string' || photo.length > 2048) return true
    try {
      return new URL(photo).protocol !== 'https:'
    } catch {
      return true
    }
  })) return { error: 'Provide up to 10 secure HTTPS farm photo URLs.' }

  return {
    ownerName,
    email,
    phone,
    password,
    farmName,
    farmAddress,
    farmCategory,
    farmDescription,
    mapUrl,
    coordinates: latitude === undefined || longitude === undefined ? undefined : { latitude, longitude },
    contactPhone,
    startingPrice,
    availableCrops: availableCrops.map((crop) => crop.trim()),
    experiences: experiences.map((item) => item.trim()),
    photoUrls,
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function readJson(request, maximumBytes = 16_384) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > maximumBytes) throw Object.assign(new Error('Request is too large.'), { status: 413 })
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 })
  }
}

function rateLimited(request, store = attempts, maximum = 5, windowMs = 10 * 60_000) {
  const now = Date.now()
  const key = request.socket.remoteAddress ?? 'unknown'
  const previous = store.get(key)
  if (!previous || now - previous.start >= windowMs) {
    store.set(key, { start: now, count: 1 })
    return false
  }
  previous.count += 1
  return previous.count > maximum
}

function secureEqual(left, right) {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

function getAdminSession(request) {
  const cookie = request.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith('rootq_admin_session='))
  const token = cookie?.slice('rootq_admin_session='.length)
  if (!token) return null

  const session = adminSessions.get(token)
  if (!session) return null
  if (session.expiresAt <= Date.now()) {
    adminSessions.delete(token)
    return null
  }
  return { token, ...session }
}

function setAdminSessionCookie(response, token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  response.setHeader('Set-Cookie', `rootq_admin_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`)
}

function getSession(request, cookieName, sessions) {
  const cookie = request.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))
  const token = cookie?.slice(cookieName.length + 1)
  if (!token) return null

  const session = sessions.get(token)
  if (!session) return null
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token)
    return null
  }
  return { token, ...session }
}

function setOwnerSessionCookie(response, token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  response.setHeader('Set-Cookie', `rootq_owner_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`)
}

function setManagerSessionCookie(response, token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  response.setHeader('Set-Cookie', `rootq_manager_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`)
}

function ownerSession(request) {
  return getSession(request, 'rootq_owner_session', ownerSessions)
}

function managerSession(request) {
  return getSession(request, 'rootq_manager_session', managerSessions)
}

function publicOwner(owner) {
  return {
    id: String(owner._id),
    name: owner.ownerName,
    email: owner.email,
    phone: owner.phone,
    status: owner.status,
    farm: {
      name: owner.farm.name,
      category: owner.farm.category,
      description: owner.farm.description,
      address: owner.farm.address,
      mapUrl: owner.farm.mapUrl,
      startingPrice: owner.farm.startingPrice ?? null,
      photos: owner.farm.photoUrls ?? [],
      crops: owner.farm.availableCrops ?? [],
      experiences: owner.farm.experiences ?? [],
    },
  }
}

const server = createServer((request, response) => {
  void handleRequest(request, response).catch((error) => {
    console.error('ROOTQ API request failed:', request.method, error instanceof Error ? error.name : 'Unknown error')
    if (!response.headersSent && !response.destroyed) {
      sendJson(response, 500, { error: 'Request could not be completed. Try again later.' })
    }
  })
})

async function handleRequest(request, response) {
  if (!allowOrigin(request, response)) return

  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
    })
    response.end()
    return
  }

  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
  if (request.method === 'GET' && pathname === '/api/health') {
    const connected = mongoose.connection.readyState === 1
    sendJson(response, connected ? 200 : 503, { status: connected ? 'ok' : 'unavailable', database: connected ? 'connected' : 'disconnected' })
    return
  }

  if (pathname === '/api/managers/invitations/accept' && request.method === 'POST') {
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Manager activation is unavailable while the database is disconnected.' })
      return
    }
    try {
      const input = await readJson(request)
      const token = typeof input?.token === 'string' ? input.token.trim() : ''
      const password = typeof input?.password === 'string' ? input.password : ''
      if (!/^[a-f\d]{64}$/i.test(token) || password.length < 12 || password.length > 128) {
        sendJson(response, 400, { error: 'Use a valid invitation and a password between 12 and 128 characters.' })
        return
      }
      const tokenHash = createHash('sha256').update(token).digest('hex')
      const manager = await farmManagerCollection().findOne({
        invitationTokenHash: tokenHash,
        status: 'invited',
        invitationExpiresAt: { $gt: new Date() },
      })
      if (!manager) {
        sendJson(response, 410, { error: 'This manager invitation is expired or has already been used.' })
        return
      }
      const salt = randomBytes(16)
      const passwordHash = await scrypt(password, salt, 64)
      const activated = await farmManagerCollection().updateOne(
        { _id: manager._id, status: 'invited', invitationTokenHash: tokenHash },
        {
          $set: { passwordHash: passwordHash.toString('hex'), passwordSalt: salt.toString('hex'), status: 'active', updatedAt: new Date() },
          $unset: { invitationTokenHash: '', invitationExpiresAt: '' },
        },
      )
      if (activated.modifiedCount !== 1) {
        sendJson(response, 409, { error: 'The invitation changed before activation. Ask the owner for a new invitation.' })
        return
      }
      sendJson(response, 200, { activated: true })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm manager activation failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Manager account could not be activated. Try again later.' })
    }
    return
  }

  if (pathname === '/api/managers/login' && request.method === 'POST') {
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Manager sign-in is unavailable while the database is disconnected.' })
      return
    }
    if (rateLimited(request, managerLoginAttempts)) {
      sendJson(response, 429, { error: 'Too many sign-in attempts. Please try again in 10 minutes.' })
      return
    }
    try {
      const input = await readJson(request)
      const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
      const password = typeof input?.password === 'string' ? input.password : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1 || password.length > 128) {
        sendJson(response, 400, { error: 'Enter your invited email and password.' })
        return
      }
      const manager = await farmManagerCollection().findOne({ email, status: 'active' })
      if (!manager?.passwordHash || !manager?.passwordSalt) {
        sendJson(response, 401, { error: 'Email or password is incorrect.' })
        return
      }
      const actualHash = await scrypt(password, Buffer.from(manager.passwordSalt, 'hex'), 64)
      const expectedHash = Buffer.from(manager.passwordHash, 'hex')
      if (actualHash.length !== expectedHash.length || !timingSafeEqual(actualHash, expectedHash)) {
        sendJson(response, 401, { error: 'Email or password is incorrect.' })
        return
      }
      const owner = await FarmOwner.findOne({ _id: manager.ownerId, status: 'active' }).select('_id')
      if (!owner) {
        sendJson(response, 403, { error: 'This manager account no longer has an active farm owner.' })
        return
      }
      const token = randomBytes(32).toString('hex')
      managerSessions.set(token, { managerId: String(manager._id), ownerId: String(manager.ownerId), expiresAt: Date.now() + 8 * 60 * 60_000 })
      setManagerSessionCookie(response, token, 8 * 60 * 60)
      sendJson(response, 200, { authenticated: true, manager: { name: manager.name, email: manager.email, permissions: manager.permissions } })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm manager sign-in failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Manager sign-in could not be completed. Try again later.' })
    }
    return
  }

  if (pathname === '/api/managers/session' && request.method === 'GET') {
    const session = managerSession(request)
    if (!session) {
      sendJson(response, 401, { authenticated: false })
      return
    }
    try {
      const manager = await farmManagerCollection().findOne({
        _id: new ObjectId(session.managerId),
        ownerId: new ObjectId(session.ownerId),
        status: 'active',
      })
      const owner = await FarmOwner.findOne({ _id: session.ownerId, status: 'active' }).select('farm.name')
      if (!manager || !owner) {
        managerSessions.delete(session.token)
        setManagerSessionCookie(response, '', 0)
        sendJson(response, 403, { authenticated: false, error: 'This manager account is no longer active.' })
        return
      }
      sendJson(response, 200, {
        authenticated: true,
        manager: { id: String(manager._id), name: manager.name, email: manager.email, permissions: manager.permissions },
        farmName: owner.farm?.name ?? '',
      })
    } catch (error) {
      console.error('Farm manager session lookup failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Manager session could not be checked. Try again later.' })
    }
    return
  }

  if (pathname === '/api/managers/logout' && request.method === 'POST') {
    const session = managerSession(request)
    if (session) managerSessions.delete(session.token)
    setManagerSessionCookie(response, '', 0)
    sendJson(response, 200, { authenticated: false })
    return
  }

  if (pathname === '/api/owners/website-session' && request.method === 'GET') {
    const owner = ownerSession(request)
    if (owner) {
      const profile = await FarmOwner.findOne({ _id: owner.ownerId, status: 'active' }).select('ownerName email farm.name')
      if (profile) {
        sendJson(response, 200, {
          authenticated: true,
          role: 'owner',
          user: { name: profile.ownerName, email: profile.email, farmName: profile.farm?.name ?? '' },
          permissions: ['farm-profile', 'website-content', 'gallery', 'activities', 'seasons', 'facilities', 'settings'],
        })
        return
      }
    }
    const manager = managerSession(request)
    if (manager) {
      const record = await farmManagerCollection().findOne({
        _id: new ObjectId(manager.managerId),
        ownerId: new ObjectId(manager.ownerId),
        status: 'active',
      })
      if (record) {
        sendJson(response, 200, {
          authenticated: true,
          role: 'manager',
          user: { name: record.name, email: record.email },
          permissions: record.permissions,
        })
        return
      }
    }
    sendJson(response, 401, { authenticated: false })
    return
  }

  if (pathname === '/api/owners/managers' && ['GET', 'POST'].includes(request.method)) {
    const ownerSessionRecord = ownerSession(request)
    if (!ownerSessionRecord) {
      sendJson(response, 403, { error: 'Only the farm owner can manage manager invitations.' })
      return
    }
    try {
      await ensureWebsiteIndexes()
      const ownerId = new ObjectId(ownerSessionRecord.ownerId)
      const owner = await FarmOwner.findOne({ _id: ownerId, status: 'active' }).select('email')
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!owner || !farm) {
        sendJson(response, 403, { error: 'An active approved farm is required to manage managers.' })
        return
      }
      if (request.method === 'GET') {
        const managers = await farmManagerCollection().find({ ownerId }).project({
          name: 1, email: 1, permissions: 1, status: 1, createdAt: 1, updatedAt: 1,
        }).sort({ createdAt: -1 }).limit(100).toArray()
        sendJson(response, 200, { managers: managers.map((manager) => ({ ...manager, id: String(manager._id), _id: undefined })) })
        return
      }
      const input = await readJson(request)
      const name = typeof input?.name === 'string' ? input.name.trim() : ''
      const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
      const allowedPermissions = new Set(['farm-profile', 'website-content', 'gallery', 'activities', 'seasons', 'facilities'])
      const permissions = Array.isArray(input?.permissions) ? [...new Set(input.permissions)] : []
      if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
        || permissions.length === 0 || permissions.some((permission) => !allowedPermissions.has(permission))) {
        sendJson(response, 400, { error: 'Provide a valid manager name, email and at least one permitted section.' })
        return
      }
      if (email === owner.email || await FarmOwner.exists({ email })) {
        sendJson(response, 409, { error: 'This email is already registered as a farm owner.' })
        return
      }
      if (rateLimited(request, managerInviteAttempts, 10, 60 * 60_000)) {
        sendJson(response, 429, { error: 'Too many manager invitations. Try again later.' })
        return
      }
      const token = randomBytes(32).toString('hex')
      const now = new Date()
      const currentManager = await farmManagerCollection().findOne({ email })
      if (currentManager && (currentManager.status !== 'revoked' || String(currentManager.ownerId) !== String(ownerId))) {
        sendJson(response, 409, { error: 'A manager account already uses this email.' })
        return
      }
      const managerFields = {
        tenantId: farm.tenantId,
        farmId: farm._id,
        ownerId,
        name,
        email,
        permissions,
        status: 'invited',
        invitationTokenHash: createHash('sha256').update(token).digest('hex'),
        invitationExpiresAt: new Date(now.getTime() + 48 * 60 * 60_000),
        updatedAt: now,
      }
      if (currentManager) {
        await farmManagerCollection().updateOne(
          { _id: currentManager._id, status: 'revoked', ownerId },
          { $set: { ...managerFields, createdAt: now } },
        )
      } else {
        await farmManagerCollection().insertOne({ ...managerFields, createdAt: now })
      }
      const origin = allowedOrigin || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
      sendJson(response, 201, {
        invitationUrl: `${origin.replace(/\/$/, '')}/manager-invite/${token}`,
        expiresAt: new Date(now.getTime() + 48 * 60 * 60_000).toISOString(),
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      if (error?.code === 11000) {
        sendJson(response, 409, { error: 'A manager account already uses this email.' })
        return
      }
      console.error('Farm manager invitation failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Manager invitation could not be created. Try again later.' })
    }
    return
  }

  const managerRevokeMatch = request.method === 'DELETE' && pathname.match(/^\/api\/owners\/managers\/([a-f\d]{24})$/i)
  if (managerRevokeMatch) {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 403, { error: 'Only the farm owner can revoke manager access.' })
      return
    }
    try {
      const result = await farmManagerCollection().updateOne(
        { _id: new ObjectId(managerRevokeMatch[1]), ownerId: new ObjectId(session.ownerId), status: { $ne: 'revoked' } },
        { $set: { status: 'revoked', updatedAt: new Date() }, $unset: { invitationTokenHash: '', invitationExpiresAt: '' } },
      )
      if (result.modifiedCount !== 1) {
        sendJson(response, 404, { error: 'Active or invited manager was not found for this farm.' })
        return
      }
      sendJson(response, 200, { revoked: true })
    } catch (error) {
      console.error('Farm manager access revocation failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Manager access could not be revoked. Try again later.' })
    }
    return
  }

  if (pathname === '/api/owners/website-content' && ['GET', 'PUT'].includes(request.method)) {
    const owner = ownerSession(request)
    const manager = owner ? null : managerSession(request)
    if (!owner && !manager) {
      sendJson(response, 401, { error: 'Owner or authorized manager sign-in is required.' })
      return
    }
    try {
      await ensureWebsiteIndexes()
      const ownerId = new ObjectId(owner?.ownerId ?? manager.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!farm) {
        sendJson(response, 403, { error: 'An active approved farm is required to manage website content.' })
        return
      }
      let managerRecord = null
      if (manager) {
        managerRecord = await farmManagerCollection().findOne({
          _id: new ObjectId(manager.managerId),
          ownerId,
          farmId: farm._id,
          status: 'active',
        })
        if (!managerRecord) {
          sendJson(response, 403, { error: 'This manager account is no longer authorized for the farm.' })
          return
        }
      }
      const existing = await farmWebsiteCollection().findOne({ farmId: farm._id, tenantId: farm.tenantId })
      if (request.method === 'GET') {
        const content = existing ?? createEmptyWebsiteContent({ tenantId: farm.tenantId, farmId: farm._id })
        sendJson(response, 200, {
          content,
          farm: {
            id: String(farm._id),
            images: (farm.images ?? []).map((image) => ({
              id: String(image.fileId),
              url: `/api/images/${String(image.fileId)}`,
              thumbnailUrl: `/api/images/${String(image.thumbnailId)}`,
              altText: image.altText,
            })),
          },
        })
        return
      }
      const input = await readJson(request, 256 * 1024)
      const allowedImageUrls = (farm.images ?? []).map((image) => `/api/images/${String(image.fileId)}`)
      const validation = validateWebsiteContent(input, {
        tenantId: farm.tenantId,
        farmId: farm._id,
        allowedImageUrls,
      })
      if (validation.error) {
        sendJson(response, 400, { error: validation.error })
        return
      }
      if (managerRecord) {
        const current = existing ?? createEmptyWebsiteContent({ tenantId: farm.tenantId, farmId: farm._id })
        const denied = unauthorizedWebsiteSection(current, validation.value, managerRecord.permissions ?? [])
        if (denied === 'ownerApproval') {
          sendJson(response, 403, { error: 'Only the farm owner can approve public owner information.' })
          return
        }
        if (denied) {
          sendJson(response, 403, { error: `This manager is not permitted to edit the ${denied} section.` })
          return
        }
      }
      await farmWebsiteCollection().updateOne(
        { farmId: farm._id, tenantId: farm.tenantId },
        { $set: { ...validation.value, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
        { upsert: true },
      )
      sendJson(response, 200, { saved: true })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm website content request failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm website content could not be loaded or saved. Try again later.' })
    }
    return
  }

  if (pathname === '/api/owners/session' && request.method === 'GET') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { authenticated: false })
      return
    }

    try {
      if (mongoose.connection.readyState !== 1) {
        sendJson(response, 503, { error: 'Owner session cannot be checked while the database is disconnected.' })
        return
      }
      const owner = await FarmOwner.findById(session.ownerId).lean()
      if (!owner || owner.status !== 'active') {
        ownerSessions.delete(session.token)
        setOwnerSessionCookie(response, '', 0)
        sendJson(response, 403, { authenticated: false, error: 'This farm account is not approved for dashboard access.' })
        return
      }
      sendJson(response, 200, { authenticated: true, owner: publicOwner(owner) })
    } catch (error) {
      console.error('Farm owner session lookup failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Owner session could not be checked. Try again later.' })
    }
    return
  }

  if (pathname === '/api/owners/logout' && request.method === 'POST') {
    const session = ownerSession(request)
    if (session) ownerSessions.delete(session.token)
    setOwnerSessionCookie(response, '', 0)
    sendJson(response, 200, { authenticated: false })
    return
  }

  if (pathname === '/api/owners/check-in' && request.method === 'POST') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required to scan visitor tickets.' })
      return
    }
    if (rateLimited(request, checkInAttempts, 60, 60_000)) {
      sendJson(response, 429, { error: 'Too many ticket scans. Please wait a minute and try again.' })
      return
    }
    if (!request.headers['content-type']?.includes('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Ticket verification is unavailable while the database is disconnected.' })
      return
    }

    try {
      const input = await readJson(request)
      const scannedValue = typeof input?.qrToken === 'string' ? input.qrToken : ''
      const token = bookingQrTokenFromScannedValue(scannedValue) ?? ''
      const match = token.match(/^(RQ-[A-Z0-9]{10})\.([A-Za-z0-9_-]{32})\.([A-Za-z0-9_-]{43})$/)
      const secret = process.env.BOOKING_QR_SECRET
      if (!match || !secret || secret.length < 32) {
        sendJson(response, match ? 503 : 400, { error: match ? 'Ticket verification is not configured.' : 'This is not a valid ROOTQ booking QR.' })
        return
      }

      const [, bookingId, nonce, suppliedSignature] = match
      const expectedSignature = createHmac('sha256', secret)
        .update(`${bookingId}.${nonce}`)
        .digest()
      const actualSignature = Buffer.from(suppliedSignature, 'base64url')
      if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
        sendJson(response, 400, { error: 'This ticket QR is invalid or has been altered.' })
        return
      }

      const ownerId = new ObjectId(session.ownerId)
      const [owner, farm] = await Promise.all([
        FarmOwner.findOne({ _id: ownerId, status: 'active' }).select('ownerName').lean(),
        farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } }),
      ])
      if (!owner || !farm) {
        sendJson(response, 403, { error: 'An active, ROOTQ-approved farm is required to check in visitors.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'qrCheckIn')) return

      const bookings = mongoose.connection.collection('bookings')
      const booking = await bookings.findOne({
        bookingId,
        farmId: farm._id,
        tenantId: ownerId,
        qrToken: token,
      })
      if (!booking) {
        sendJson(response, 404, { error: 'This ticket does not belong to your farm or could not be found.' })
        return
      }
      if (booking.status === 'checked_in') {
        sendJson(response, 409, { error: 'This ticket has already been checked in.' })
        return
      }
      if (booking.status !== 'confirmed'
        || (booking.payment?.method === 'upi' && booking.payment.status !== 'verified')) {
        sendJson(response, 409, { error: 'This booking is not confirmed for entry. Check its payment status with the farm owner.' })
        return
      }

      const dateToday = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date())
      if (booking.date !== dateToday) {
        sendJson(response, 409, { error: `This ticket is for ${booking.date}, not today.` })
        return
      }

      const checkedInAt = new Date()
      const result = await bookings.updateOne({
        _id: booking._id,
        farmId: farm._id,
        tenantId: ownerId,
        status: 'confirmed',
        date: dateToday,
        qrToken: token,
        checkedInAt: { $exists: false },
      }, {
        $set: { status: 'checked_in', checkedInAt, updatedAt: checkedInAt },
      })
      if (result.modifiedCount !== 1) {
        sendJson(response, 409, { error: 'This ticket has already been checked in or is no longer valid.' })
        return
      }

      const slot = await mongoose.connection.collection('slots').findOne({ _id: booking.slotId, farmId: farm._id })
      sendJson(response, 200, {
        checkedIn: true,
        booking: {
          bookingId,
          farmName: farm.name,
          customerName: booking.customer.name,
          customerPhone: booking.customer.phone,
          customerEmail: booking.customer.email ?? '',
          customerNotes: booking.customer.notes ?? '',
          date: booking.date,
          startTime: slot?.startTime ?? '',
          endTime: slot?.endTime ?? '',
          adults: booking.visitors.adults,
          children: booking.visitors.children,
          addOns: booking.addOns ?? [],
          priceBreakdown: booking.priceBreakdown,
          total: booking.priceBreakdown.total,
          paymentMethod: booking.payment.method,
          paymentStatus: booking.payment.status,
          checkedInAt: checkedInAt.toISOString(),
        },
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 409 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm visitor QR check-in failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Ticket verification could not be completed. Please try again.' })
    }
    return
  }

  if (pathname === '/api/owners/forgot-password' && request.method === 'POST') {
    if (!request.headers['content-type']?.includes('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' })
      return
    }
    try {
      const input = await readJson(request)
      const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        sendJson(response, 400, { error: 'Enter a valid email address.' })
        return
      }
      if (!process.env.PASSWORD_RESET_SERVICE_URL) {
        sendJson(response, 501, {
          error: 'Password reset is not configured yet.',
          code: 'password_reset_not_configured',
        })
        return
      }
      sendJson(response, 200, {
        sent: false,
        message: 'A password reset service is configured, but the reset-email provider must be connected by the project administrator.',
        code: 'password_reset_pending_provider',
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      sendJson(response, 500, { error: 'Password reset could not be processed.' })
    }
    return
  }

  if (pathname === '/api/owners/login' && request.method === 'POST') {
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Sign-in is temporarily unavailable because the database is disconnected.' })
      return
    }
    if (rateLimited(request, ownerLoginAttempts)) {
      sendJson(response, 429, { error: 'Too many sign-in attempts. Please try again in 10 minutes.' })
      return
    }
    if (!request.headers['content-type']?.includes('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' })
      return
    }

    try {
      const input = await readJson(request)
      const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
      const password = typeof input?.password === 'string' ? input.password : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1 || password.length > 128) {
        sendJson(response, 400, { error: 'Enter your registered email and password.' })
        return
      }

      const owner = await FarmOwner.findOne({ email }).select('+passwordHash +passwordSalt')
      if (!owner) {
        sendJson(response, 401, { error: 'Email or password is incorrect.' })
        return
      }
      const actualHash = await scrypt(password, Buffer.from(owner.passwordSalt, 'hex'), 64)
      const expectedHash = Buffer.from(owner.passwordHash, 'hex')
      if (actualHash.length !== expectedHash.length || !timingSafeEqual(actualHash, expectedHash)) {
        sendJson(response, 401, { error: 'Email or password is incorrect.' })
        return
      }
      if (owner.status === 'pending_review') {
        sendJson(response, 403, { status: owner.status, error: 'Your farm registration is awaiting ROOTQ Admin approval. You can sign in after it is approved.' })
        return
      }
      if (owner.status !== 'active') {
        sendJson(response, 403, { status: owner.status, error: 'This farm account is not approved for dashboard access. Contact ROOTQ support.' })
        return
      }

      const token = randomBytes(32).toString('hex')
      const rememberMe = input.rememberMe === true
      const sessionDurationMs = rememberMe ? 30 * 24 * 60 * 60_000 : 8 * 60 * 60_000
      const expiresAt = Date.now() + sessionDurationMs
      ownerSessions.set(token, { ownerId: String(owner._id), expiresAt })
      setOwnerSessionCookie(response, token, Math.floor(sessionDurationMs / 1000))
      sendJson(response, 200, { authenticated: true, owner: publicOwner(owner) })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm owner sign-in failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 500, { error: 'Sign-in could not be completed. Please try again.' })
    }
    return
  }

  if (pathname === '/api/admin/session' && request.method === 'GET') {
    const session = getAdminSession(request)
    sendJson(response, session ? 200 : 401, { authenticated: Boolean(session), ...(session ? { username: session.username } : {}) })
    return
  }

  if (pathname === '/api/admin/logout' && request.method === 'POST') {
    const session = getAdminSession(request)
    if (session) adminSessions.delete(session.token)
    setAdminSessionCookie(response, '', 0)
    sendJson(response, 200, { authenticated: false })
    return
  }

  if (pathname === '/api/admin/login' && request.method === 'POST') {
    if (!process.env.ROOTQ_ADMIN_USERNAME || !process.env.ROOTQ_ADMIN_PASSWORD_HASH) {
      sendJson(response, 503, { error: 'Admin sign-in is not configured. Set ROOTQ_ADMIN_USERNAME and ROOTQ_ADMIN_PASSWORD_HASH in .env.local.' })
      return
    }

    if (rateLimited(request, adminLoginAttempts)) {
      sendJson(response, 429, { error: 'Too many sign-in attempts. Please try again in 10 minutes.' })
      return
    }

    if (!request.headers['content-type']?.includes('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' })
      return
    }

    try {
      const input = await readJson(request)
      const [saltHex, expectedHashHex, extra] = process.env.ROOTQ_ADMIN_PASSWORD_HASH.split(':')
      if (extra || !/^[a-f0-9]{32}$/i.test(saltHex ?? '') || !/^[a-f0-9]{128}$/i.test(expectedHashHex ?? '')) {
        console.error('ROOTQ admin sign-in is disabled because its password hash configuration is invalid.')
        sendJson(response, 503, { error: 'Admin sign-in is not configured correctly.' })
        return
      }

      const username = typeof input?.username === 'string' ? input.username : ''
      const password = typeof input?.password === 'string' ? input.password : ''
      const [actualHash, usernameMatches] = await Promise.all([
        scrypt(password, Buffer.from(saltHex, 'hex'), 64),
        Promise.resolve(secureEqual(username, process.env.ROOTQ_ADMIN_USERNAME)),
      ])
      const passwordMatches = timingSafeEqual(actualHash, Buffer.from(expectedHashHex, 'hex'))
      if (!usernameMatches || !passwordMatches) {
        sendJson(response, 401, { error: 'Username or password is incorrect.' })
        return
      }

      const token = randomBytes(32).toString('hex')
      const expiresAt = Date.now() + 8 * 60 * 60_000
      adminSessions.set(token, { username: process.env.ROOTQ_ADMIN_USERNAME, expiresAt })
      setAdminSessionCookie(response, token, 8 * 60 * 60)
      sendJson(response, 200, { authenticated: true, username: process.env.ROOTQ_ADMIN_USERNAME })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('ROOTQ admin sign-in failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 500, { error: 'Admin sign-in could not be completed. Please try again.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/admin/subscriptions') {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Subscription data is unavailable while the database is disconnected.' })
      return
    }
    try {
      await ensureSubscriptionIndexes()
      const now = new Date()
      const [settings, plans, payments, activeSubscriptionCount] = await Promise.all([
        mongoose.connection.collection('platform_settings').findOne({ _id: 'subscription_billing' }),
        subscriptionPlanCollection().find({}).sort({ createdAt: -1 }).limit(100).toArray(),
        subscriptionPaymentCollection().find({}).sort({ createdAt: -1 }).limit(100).toArray(),
        farmSubscriptionCollection().countDocuments({ status: 'active', expiresAt: { $gt: now } }),
      ])
      const ownerIds = [...new Map(payments.map((payment) => [String(payment.ownerId), payment.ownerId])).values()]
      const [owners, farms, subscriptions] = ownerIds.length
        ? await Promise.all([
          FarmOwner.find({ _id: { $in: ownerIds } }).select('ownerName email phone').lean(),
          farmCollection().find({ ownerId: { $in: ownerIds } }).project({ ownerId: 1, name: 1 }).toArray(),
          farmSubscriptionCollection().find({ ownerId: { $in: ownerIds } }).toArray(),
        ])
        : [[], [], []]
      const ownersById = new Map(owners.map((owner) => [String(owner._id), owner]))
      const farmsByOwner = new Map(farms.map((farm) => [String(farm.ownerId), farm]))
      const subscriptionsByOwner = new Map(subscriptions.map((subscription) => [String(subscription.ownerId), subscription]))
      sendJson(response, 200, {
        upiId: settings?.upiId ?? '',
        summary: { activeSubscriptionCount },
        plans: plans.map((plan) => ({
          id: String(plan._id),
          name: plan.name,
          description: plan.description ?? '',
          pricePaise: plan.pricePaise,
          durationDays: plan.durationDays,
          active: plan.active === true,
          entitlements: normalizeSubscriptionEntitlements(plan.entitlements),
        })),
        payments: payments.map((payment) => {
          const owner = ownersById.get(String(payment.ownerId))
          const farm = farmsByOwner.get(String(payment.ownerId))
          return {
            id: String(payment._id),
            status: payment.status,
            paymentReference: payment.paymentReference,
            planName: payment.planName,
            pricePaise: payment.pricePaise,
            durationDays: payment.durationDays,
            createdAt: payment.createdAt,
            submittedAt: payment.submittedAt ?? null,
            reviewedAt: payment.reviewedAt ?? null,
            reviewedBy: payment.reviewedBy ?? null,
            reviewNote: payment.reviewNote ?? '',
            reviewHistory: Array.isArray(payment.reviewHistory) && payment.reviewHistory.length
              ? payment.reviewHistory
              : payment.reviewedAt
                ? [{
                  status: payment.status,
                  actor: payment.reviewedBy ?? 'admin',
                  note: payment.reviewNote ?? '',
                  createdAt: payment.reviewedAt,
                }]
                : [],
            ocr: payment.ocr ?? null,
            owner: { name: owner?.ownerName ?? '', email: owner?.email ?? '', phone: owner?.phone ?? '' },
            farmName: farm?.name ?? '',
            ownerId: String(payment.ownerId),
            tenantId: String(payment.tenantId),
            subscription: (() => {
              const subscription = subscriptionsByOwner.get(String(payment.ownerId))
              return subscription ? {
                status: subscription.status,
                planName: subscription.planName,
                startsAt: subscription.startsAt,
                expiresAt: subscription.expiresAt,
              } : null
            })(),
            proofUrl: payment.proofFileId ? `/api/admin/subscriptions/payments/${String(payment._id)}/proof` : null,
          }
        }),
      })
    } catch (error) {
      console.error('Admin subscription data load failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Subscription plans and payment reviews could not be loaded.' })
    }
    return
  }

  if (request.method === 'POST' && pathname === '/api/admin/subscriptions/settings') {
    const admin = getAdminSession(request)
    if (!admin) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Subscription settings cannot be saved while the database is disconnected.' })
      return
    }
    try {
      const input = await readJson(request)
      const upiId = typeof input?.upiId === 'string' ? input.upiId.trim() : ''
      if (upiId && !validUpiId(upiId)) {
        sendJson(response, 400, { error: 'Enter a valid ROOTQ UPI ID, or leave it blank to disable new subscription payments.' })
        return
      }
      await mongoose.connection.collection('platform_settings').updateOne(
        { _id: 'subscription_billing' },
        { $set: { upiId, updatedAt: new Date(), updatedBy: admin.username }, $setOnInsert: { createdAt: new Date() } },
        { upsert: true },
      )
      sendJson(response, 200, { saved: true, upiId })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Admin subscription settings save failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'ROOTQ subscription payment settings could not be saved.' })
    }
    return
  }

  if (request.method === 'POST' && pathname === '/api/admin/subscription-plans') {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Subscription plans cannot be created while the database is disconnected.' })
      return
    }
    try {
      const input = await readJson(request)
      const validation = validateSubscriptionPlan(input)
      if (validation.error) {
        sendJson(response, 400, { error: validation.error })
        return
      }
      await ensureSubscriptionIndexes()
      const now = new Date()
      const result = await subscriptionPlanCollection().insertOne({ ...validation.value, createdAt: now, updatedAt: now })
      sendJson(response, 201, { created: true, id: String(result.insertedId) })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Admin subscription plan create failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Subscription plan could not be created.' })
    }
    return
  }

  const subscriptionPlanMatch = request.method === 'PATCH' && pathname.match(/^\/api\/admin\/subscription-plans\/([a-f\d]{24})$/i)
  if (subscriptionPlanMatch) {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Subscription plan cannot be changed while the database is disconnected.' })
      return
    }
    let planSession
    try {
      const input = await readJson(request)
      const update = {}
      if (input?.active !== undefined) {
        if (typeof input.active !== 'boolean') {
          sendJson(response, 400, { error: 'Choose whether this subscription plan is active.' })
          return
        }
        update.active = input.active
      }
      if (input?.entitlements !== undefined) {
        const validation = validateSubscriptionEntitlements(input.entitlements)
        if (validation.error) {
          sendJson(response, 400, { error: validation.error })
          return
        }
        update.entitlements = validation.value
      }
      if (!Object.keys(update).length) {
        sendJson(response, 400, { error: 'Choose a plan availability or entitlement update.' })
        return
      }
      planSession = await mongoose.startSession()
      await planSession.withTransaction(async () => {
        const result = await subscriptionPlanCollection().updateOne(
          { _id: new ObjectId(subscriptionPlanMatch[1]) },
          { $set: { ...update, updatedAt: new Date() } },
          { session: planSession },
        )
        if (!result.matchedCount) throw Object.assign(new Error('Subscription plan was not found.'), { status: 404 })
        if (update.entitlements) {
          await farmSubscriptionCollection().updateMany(
            { planId: new ObjectId(subscriptionPlanMatch[1]), status: { $in: ['active', 'expired'] } },
            { $set: { entitlements: update.entitlements, updatedAt: new Date() } },
            { session: planSession },
          )
          await subscriptionPaymentCollection().updateMany(
            { planId: new ObjectId(subscriptionPlanMatch[1]), status: 'awaiting_payment' },
            { $set: { entitlements: update.entitlements, updatedAt: new Date() } },
            { session: planSession },
          )
        }
      })
      sendJson(response, 200, { updated: true, ...update })
    } catch (error) {
      if (error?.status === 400 || error?.status === 404 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Admin subscription plan update failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Subscription plan could not be updated.' })
    } finally {
      await planSession?.endSession()
    }
    return
  }

  const subscriptionProofMatch = request.method === 'GET' && pathname.match(/^\/api\/admin\/subscriptions\/payments\/([a-f\d]{24})\/proof$/i)
  if (subscriptionProofMatch) {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Payment proof is unavailable while the database is disconnected.' })
      return
    }
    try {
      const payment = await subscriptionPaymentCollection().findOne({
        _id: new ObjectId(subscriptionProofMatch[1]),
        status: { $in: ['pending_review', 'needs_more_info', 'approved', 'rejected'] },
      })
      if (!payment?.proofFileId) {
        sendJson(response, 404, { error: 'Payment proof was not found.' })
        return
      }
      const stream = new GridFSBucket(mongoose.connection.db, { bucketName: 'subscriptionPaymentProofs' })
        .openDownloadStream(payment.proofFileId)
      stream.on('error', (error) => {
        console.error('Subscription payment proof stream failed:', error instanceof Error ? error.name : 'Unknown error')
        response.destroy(error)
      })
      response.writeHead(200, {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      stream.pipe(response)
    } catch (error) {
      console.error('Admin payment proof load failed:', error instanceof Error ? error.name : 'Unknown error')
      if (!response.headersSent) sendJson(response, 503, { error: 'Payment proof could not be loaded.' })
    }
    return
  }

  const subscriptionOcrMatch = request.method === 'POST' && pathname.match(/^\/api\/admin\/subscriptions\/payments\/([a-f\d]{24})\/ocr$/i)
  if (subscriptionOcrMatch) {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (rateLimited(request, receiptOcrAttempts, 5, 60_000)) {
      sendJson(response, 429, { error: 'OCR limit reached. Wait a minute before processing another receipt.' })
      return
    }
    if (receiptOcrBusy) {
      sendJson(response, 429, { error: 'Another receipt is being processed. Try OCR again in a moment.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Receipt OCR is unavailable while the database is disconnected.' })
      return
    }
    receiptOcrBusy = true
    let worker
    try {
      await ensureSubscriptionIndexes()
      const payment = await subscriptionPaymentCollection().findOne({
        _id: new ObjectId(subscriptionOcrMatch[1]),
        status: { $in: ['pending_review', 'needs_more_info', 'approved', 'rejected'] },
        proofFileId: { $exists: true },
      })
      if (!payment) {
        sendJson(response, 404, { error: 'Payment proof was not found.' })
        return
      }
      const source = await gridFsDownloadBuffer(
        new GridFSBucket(mongoose.connection.db, { bucketName: 'subscriptionPaymentProofs' }),
        payment.proofFileId,
      )
      const [{ createWorker }, englishModule] = await Promise.all([
        import('tesseract.js'),
        import('@tesseract.js-data/eng'),
      ])
      const english = englishModule.default ?? englishModule
      worker = await createWorker('eng', 1, { langPath: english.langPath, gzip: english.gzip, cacheMethod: 'none' })
      const result = await worker.recognize(source)
      const details = parseSubscriptionReceiptText(result.data.text)
      const ocr = { ...details, confidence: Math.round(result.data.confidence), processedAt: new Date() }
      await subscriptionPaymentCollection().updateOne(
        { _id: payment._id, proofFileId: payment.proofFileId },
        { $set: { ocr, updatedAt: new Date() } },
      )
      sendJson(response, 200, { ocr })
    } catch (error) {
      console.error('Local subscription receipt OCR failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Receipt text could not be extracted. Review the image manually or try a clearer screenshot.' })
    } finally {
      if (worker) await worker.terminate().catch((error) => {
        console.error('Local subscription OCR worker shutdown failed:', error instanceof Error ? error.name : 'Unknown error')
      })
      receiptOcrBusy = false
    }
    return
  }

  const subscriptionPaymentReviewMatch = request.method === 'POST' && pathname.match(/^\/api\/admin\/subscriptions\/payments\/([a-f\d]{24})\/review$/i)
  if (subscriptionPaymentReviewMatch) {
    const admin = getAdminSession(request)
    if (!admin) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Subscription payment cannot be reviewed while the database is disconnected.' })
      return
    }
    let reviewSession
    try {
      const input = await readJson(request)
      const validation = validateSubscriptionPaymentReview(input)
      if (validation.error) {
        sendJson(response, 400, { error: validation.error })
        return
      }
      const review = validation.value
      const reviewNote = review.note
      await ensureSubscriptionIndexes()
      reviewSession = await mongoose.startSession()
      let activation
      await reviewSession.withTransaction(async () => {
        const payments = subscriptionPaymentCollection()
        const payment = await payments.findOne({
          _id: new ObjectId(subscriptionPaymentReviewMatch[1]),
          status: 'pending_review',
        }, { session: reviewSession })
        if (!payment) throw Object.assign(new Error('This pending subscription payment was not found or was already reviewed.'), { status: 409 })

        const now = new Date()
        const reviewResult = await payments.updateOne(
          { _id: payment._id, status: 'pending_review' },
          {
            $set: {
              status: review.status,
              reviewedAt: now,
              reviewedBy: admin.username,
              reviewNote,
              verifiedInRootqAccount: review.verifiedInRootqAccount,
              tenantBindingConfirmed: review.tenantBindingConfirmed,
              updatedAt: now,
            },
            $push: {
              reviewHistory: {
                status: review.status,
                actor: admin.username,
                note: reviewNote,
                verifiedInRootqAccount: review.verifiedInRootqAccount,
                tenantBindingConfirmed: review.tenantBindingConfirmed,
                createdAt: now,
              },
            },
            ...(review.status === 'needs_more_info' ? {} : { $unset: { openPaymentOwner: '' } }),
          },
          { session: reviewSession },
        )
        if (reviewResult.modifiedCount !== 1) throw Object.assign(new Error('Payment review changed. Refresh and try again.'), { status: 409 })

        if (review.status === 'approved') {
          const owner = await FarmOwner.findOne({ _id: payment.ownerId, status: 'active' })
            .select('_id').session(reviewSession).lean()
          const farm = await farmCollection().findOne({
            _id: payment.farmId,
            ownerId: payment.ownerId,
            status: 'approved',
            isDemoData: { $ne: true },
          }, { session: reviewSession })
          if (!owner || !farm) throw Object.assign(new Error('This owner or approved farm is no longer active; subscription was not activated.'), { status: 409 })

          const subscriptions = farmSubscriptionCollection()
          const current = await subscriptions.findOne({ ownerId: payment.ownerId }, { session: reviewSession })
          const plan = await subscriptionPlanCollection().findOne({ _id: payment.planId }, { session: reviewSession })
          const entitlements = payment.entitlements ?? normalizeSubscriptionEntitlements(plan?.entitlements)
          const startsAt = current?.status === 'active' && current.expiresAt > now ? current.expiresAt : now
          const expiresAt = new Date(startsAt.getTime() + payment.durationDays * 24 * 60 * 60_000)
          await subscriptions.updateOne(
            { ownerId: payment.ownerId },
            {
              $set: {
                ownerId: payment.ownerId,
                tenantId: payment.ownerId,
                farmId: payment.farmId,
                planId: payment.planId,
                planName: payment.planName,
                pricePaise: payment.pricePaise,
                durationDays: payment.durationDays,
                entitlements,
                status: 'active',
                startsAt,
                expiresAt,
                paymentReference: payment.paymentReference,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true, session: reviewSession },
          )
          activation = { planName: payment.planName, startsAt, expiresAt }
        }
      })
      sendJson(response, 200, {
        reviewed: true,
        status: review.status,
        ...(activation ? { subscription: { ...activation, startsAt: activation.startsAt.toISOString(), expiresAt: activation.expiresAt.toISOString() } } : {}),
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 409 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Admin subscription payment review failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Subscription payment review could not be completed.' })
    } finally {
      await reviewSession?.endSession()
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/admin/analytics') {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'System analytics are unavailable while the database is disconnected.' })
      return
    }
    try {
      await ensureSubscriptionIndexes()
      const db = mongoose.connection.db
      const [owners, farms, bookings, daily, products, orders, collectionNames] = await Promise.all([
        FarmOwner.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        farmCollection().aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]).toArray(),
        mongoose.connection.collection('bookings').aggregate([
          { $group: {
            _id: null,
            total: { $sum: 1 },
            confirmed: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
            checkedIn: { $sum: { $cond: [{ $eq: ['$status', 'checked_in'] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
            visitors: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, { $add: [{ $ifNull: ['$visitors.adults', 0] }, { $ifNull: ['$visitors.children', 0] }] }, 0] } },
            bookedValue: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
            paidValue: { $sum: { $cond: [{ $eq: ['$payment.status', 'verified'] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
            dueValue: { $sum: { $cond: [{ $and: [{ $ne: ['$status', 'cancelled'] }, { $in: ['$payment.status', ['pay_at_farm', 'pending_verification']] }] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
          } },
        ]).toArray(),
        mongoose.connection.collection('bookings').aggregate([
          { $match: { createdAt: { $gte: new Date(Date.now() - 29 * 24 * 60 * 60_000) } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, bookings: { $sum: 1 }, visitors: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, { $add: [{ $ifNull: ['$visitors.adults', 0] }, { $ifNull: ['$visitors.children', 0] }] }, 0] } } } },
          { $sort: { _id: 1 } },
        ]).toArray(),
        productCollection().aggregate([
          { $group: { _id: '$status', count: { $sum: 1 }, stock: { $sum: { $ifNull: ['$stock', 0] } }, lowStock: { $sum: { $cond: [{ $lte: ['$stock', 5] }, 1, 0] } } } },
        ]).toArray(),
        mongoose.connection.collection('farm_orders').aggregate([
          { $group: {
            _id: null,
            total: { $sum: 1 },
            new: { $sum: { $cond: [{ $eq: ['$status', 'new'] }, 1, 0] } },
            accepted: { $sum: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } },
            preparing: { $sum: { $cond: [{ $eq: ['$status', 'preparing'] }, 1, 0] } },
            ready: { $sum: { $cond: [{ $eq: ['$status', 'ready'] }, 1, 0] } },
            fulfilled: { $sum: { $cond: [{ $eq: ['$status', 'fulfilled'] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
            awaitingPayment: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'awaiting_transfer'] }, 1, 0] } },
            verifiedRevenuePaise: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'verified'] }, '$subtotalPaise', 0] } },
          } },
        ]).toArray(),
        db.listCollections({}, { nameOnly: true }).toArray(),
      ])
      const collectionSet = new Set(collectionNames.map((collection) => collection.name))
      const ownerCounts = Object.fromEntries(owners.map((item) => [item._id, item.count]))
      const farmCounts = Object.fromEntries(farms.map((item) => [item._id, item.count]))
      const booking = bookings[0] ?? { total: 0, confirmed: 0, checkedIn: 0, cancelled: 0, visitors: 0, bookedValue: 0, paidValue: 0, dueValue: 0 }
      const orderSummary = orders[0] ?? { total: 0, new: 0, accepted: 0, preparing: 0, ready: 0, fulfilled: 0, cancelled: 0, awaitingPayment: 0, verifiedRevenuePaise: 0 }
      const productCounts = { total: 0, pending: 0, approved: 0, rejected: 0, stock: 0, lowStock: 0 }
      for (const product of products) {
        productCounts.total += product.count
        productCounts.stock += product.stock
        productCounts.lowStock += product.lowStock
        if (product._id === 'pending_review') productCounts.pending = product.count
        if (product._id === 'approved') productCounts.approved = product.count
        if (product._id === 'rejected') productCounts.rejected = product.count
      }
      const subscriptionCollection = collectionSet.has('farm_subscriptions')
        ? 'farm_subscriptions'
        : collectionSet.has('subscriptions') ? 'subscriptions' : null
      let subscriptions = { configured: false, collection: null, total: null, active: null }
      if (subscriptionCollection) {
        const collection = db.collection(subscriptionCollection)
        const [total, active] = await Promise.all([
          collection.countDocuments({}),
          collection.countDocuments(subscriptionCollection === 'farm_subscriptions'
            ? { status: 'active', expiresAt: { $gt: new Date() } }
            : { status: 'active' }),
        ])
        subscriptions = { configured: true, collection: subscriptionCollection, total, active }
      }
      const storageNames = [
        'farm_owners', 'farms', 'bookings', 'farm_products', 'farm_orders', 'pricing_rules', 'slots',
        'subscription_plans', 'platform_settings', 'subscription_payment_submissions', 'farm_subscriptions',
        'farmImages.files', 'farmImages.chunks', 'farmProductImages.files', 'farmProductImages.chunks',
        'subscriptionPaymentProofs.files', 'subscriptionPaymentProofs.chunks',
      ]
      const storage = await Promise.all(storageNames.map(async (name) => {
        if (!collectionSet.has(name)) return { name, documents: 0, configured: false }
        return { name, documents: await db.collection(name).estimatedDocumentCount(), configured: true }
      }))
      sendJson(response, 200, {
        owners: { total: Object.values(ownerCounts).reduce((sum, count) => sum + count, 0), pending: ownerCounts.pending_review ?? 0, active: ownerCounts.active ?? 0, rejected: ownerCounts.rejected ?? 0 },
        farms: { total: Object.values(farmCounts).reduce((sum, count) => sum + count, 0), approved: farmCounts.approved ?? 0, pending: farmCounts.pending ?? 0, suspended: farmCounts.suspended ?? 0 },
        bookings: booking,
        orders: orderSummary,
        daily: daily.map((item) => ({ date: item._id, bookings: item.bookings, visitors: item.visitors })),
        products: productCounts,
        subscriptions,
        storage,
        generatedAt: new Date().toISOString(),
      })
    } catch (error) {
      console.error('ROOTQ admin analytics failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'System analytics could not be loaded. Try again later.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/admin/farms/profile-reviews') {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm profile reviews are unavailable while the database is disconnected.' })
      return
    }
    try {
      const farms = await farmCollection().find({
        status: 'approved',
        profileReviewStatus: 'pending_review',
        pendingProfileChanges: { $exists: true },
      }).sort({ 'pendingProfileChanges.submittedAt': 1 }).limit(100).toArray()
      const ownerIds = farms.map((farm) => farm.ownerId)
      const owners = ownerIds.length
        ? await FarmOwner.find({ _id: { $in: ownerIds } }).select('ownerName email phone').lean()
        : []
      const ownerById = new Map(owners.map((owner) => [String(owner._id), owner]))
      sendJson(response, 200, {
        farms: farms.map((farm) => {
          const owner = ownerById.get(String(farm.ownerId))
          return {
            id: String(farm._id),
            farmName: farm.name,
            category: farm.category ?? '',
            address: farm.location?.address ?? '',
            mapUrl: farm.location?.mapUrl ?? '',
            proposed: farm.pendingProfileChanges,
            ownerName: owner?.ownerName ?? 'Farm owner',
            ownerEmail: owner?.email ?? '',
            submittedAt: farm.pendingProfileChanges?.submittedAt,
          }
        }),
      })
    } catch (error) {
      console.error('ROOTQ farm profile review list failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm profile reviews could not be loaded. Try again later.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/admin/orders') {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm orders are unavailable while the database is disconnected.' })
      return
    }
    try {
      const orders = await mongoose.connection.collection('farm_orders')
        .find({})
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray()
      const farmIds = [...new Map(orders.map((order) => [String(order.farmId), order.farmId])).values()]
      const farms = farmIds.length ? await farmCollection().find({ _id: { $in: farmIds } }).project({ name: 1 }).toArray() : []
      const farmById = new Map(farms.map((farm) => [String(farm._id), farm.name]))
      sendJson(response, 200, {
        orders: orders.map((order) => ({
          orderId: order.orderId,
          checkoutId: order.checkoutId,
          farmName: farmById.get(String(order.farmId)) ?? 'Farm unavailable',
          items: (order.items ?? []).map((item) => ({ name: item.name, quantity: item.quantity, unit: item.unit })),
          subtotalPaise: order.subtotalPaise,
          status: order.status,
          paymentStatus: order.paymentStatus,
          createdAt: order.createdAt,
        })),
      })
    } catch (error) {
      console.error('ROOTQ admin order list failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm orders could not be loaded. Try again later.' })
    }
    return
  }

  const farmProfileReviewMatch = request.method === 'POST' && pathname.match(/^\/api\/admin\/farms\/([a-f\d]{24})\/profile-review$/i)
  if (farmProfileReviewMatch) {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm profile review is unavailable while the database is disconnected.' })
      return
    }
    let reviewSession
    try {
      const input = await readJson(request)
      if (!['approved', 'rejected'].includes(input?.status)) {
        sendJson(response, 400, { error: 'Choose approve or reject for this profile change.' })
        return
      }
      const farmId = new ObjectId(farmProfileReviewMatch[1])
      reviewSession = await mongoose.startSession()
      let updatedFarmName = ''
      await reviewSession.withTransaction(async () => {
        const farm = await farmCollection().findOne({
          _id: farmId,
          status: 'approved',
          profileReviewStatus: 'pending_review',
          pendingProfileChanges: { $exists: true },
        }, { session: reviewSession })
        if (!farm?.pendingProfileChanges) {
          throw Object.assign(new Error('This farm has no profile changes waiting for review.'), { status: 409 })
        }
        if (input.status === 'approved') {
          const pending = farm.pendingProfileChanges
          const farmResult = await farmCollection().updateOne(
            { _id: farm._id, profileReviewStatus: 'pending_review' },
            {
              $set: {
                name: pending.farmName,
                category: pending.category,
                'location.address': pending.address,
                'location.mapUrl': pending.mapUrl,
                profileReviewStatus: 'none',
                updatedAt: new Date(),
              },
              $unset: { pendingProfileChanges: '' },
            },
            { session: reviewSession },
          )
          if (farmResult.modifiedCount !== 1) throw Object.assign(new Error('Farm profile changed during review. Refresh and try again.'), { status: 409 })
          await FarmOwner.updateOne({ _id: farm.ownerId, status: 'active' }, {
            $set: {
              'farm.name': pending.farmName,
              'farm.category': pending.category,
              'farm.address': pending.address,
              'farm.mapUrl': pending.mapUrl,
            },
          }, { session: reviewSession })
          updatedFarmName = pending.farmName
        } else {
          const result = await farmCollection().updateOne(
            { _id: farm._id, profileReviewStatus: 'pending_review' },
            { $set: { profileReviewStatus: 'rejected', updatedAt: new Date() }, $unset: { pendingProfileChanges: '' } },
            { session: reviewSession },
          )
          if (result.modifiedCount !== 1) throw Object.assign(new Error('Farm profile changed during review. Refresh and try again.'), { status: 409 })
          updatedFarmName = farm.name
        }
      })
      sendJson(response, 200, { reviewed: true, status: input.status, farmName: updatedFarmName })
    } catch (error) {
      if (error?.status === 400 || error?.status === 409) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('ROOTQ farm profile review failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm profile change could not be reviewed. Try again later.' })
    } finally {
      await reviewSession?.endSession()
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/admin/products') {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Product reviews are unavailable while the database is disconnected.' })
      return
    }
    try {
      const products = await productCollection().find({})
        .sort({ updatedAt: -1 }).limit(200).toArray()
      const farmIds = [...new Map(products.map((product) => [String(product.farmId), product.farmId])).values()]
      const farms = farmIds.length ? await farmCollection().find({ _id: { $in: farmIds } }).project({ name: 1, ownerId: 1 }).toArray() : []
      const farmById = new Map(farms.map((farm) => [String(farm._id), farm]))
      const ownerIds = [...new Map(farms.filter((farm) => farm.ownerId).map((farm) => [String(farm.ownerId), farm.ownerId])).values()]
      const owners = ownerIds.length ? await FarmOwner.find({ _id: { $in: ownerIds } }).select('ownerName email').lean() : []
      const ownerById = new Map(owners.map((owner) => [String(owner._id), owner]))
      sendJson(response, 200, {
        products: products.map((product) => {
          const farm = farmById.get(String(product.farmId))
          const owner = ownerById.get(String(product.ownerId))
          return {
            id: String(product._id),
            name: product.name,
            description: product.description,
            category: product.category,
            price: product.price,
            unit: product.unit,
            stock: product.stock,
            status: product.status,
            imageUrl: product.images?.[0]?.thumbnailId ? `/api/images/${String(product.images[0].thumbnailId)}` : null,
            farmName: farm?.name ?? 'Farm unavailable',
            ownerName: owner?.ownerName ?? 'Owner unavailable',
            ownerEmail: owner?.email ?? '',
            updatedAt: product.updatedAt,
          }
        }),
      })
    } catch (error) {
      console.error('ROOTQ product moderation list failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Products could not be loaded. Try again later.' })
    }
    return
  }

  const productReviewMatch = request.method === 'POST' && pathname.match(/^\/api\/admin\/products\/([a-f\d]{24})\/review$/i)
  if (productReviewMatch) {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Product review is unavailable while the database is disconnected.' })
      return
    }
    try {
      const input = await readJson(request)
      if (!['approved', 'rejected'].includes(input?.status)) {
        sendJson(response, 400, { error: 'Choose approve or reject for this product.' })
        return
      }
      const product = await productCollection().findOne({ _id: new ObjectId(productReviewMatch[1]), status: 'pending_review' })
      if (!product) {
        sendJson(response, 409, { error: 'This product is no longer waiting for review.' })
        return
      }
      if (input.status === 'approved') {
        const farm = await farmCollection().findOne({ _id: product.farmId, status: 'approved', isDemoData: { $ne: true } })
        const ownerIsActive = await FarmOwner.exists({ _id: product.ownerId, status: 'active' })
        if (!farm || !ownerIsActive) {
          sendJson(response, 409, { error: 'Only products from an active owner and approved farm can be published.' })
          return
        }
      }
      const result = await productCollection().updateOne(
        { _id: product._id, status: 'pending_review' },
        { $set: { status: input.status, reviewedAt: new Date(), updatedAt: new Date() } },
      )
      if (result.modifiedCount !== 1) {
        sendJson(response, 409, { error: 'This product is no longer waiting for review.' })
        return
      }
      sendJson(response, 200, { reviewed: true, status: input.status })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('ROOTQ product review failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Product review could not be completed. Try again later.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/admin/owners') {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Owner applications cannot be loaded while the database is disconnected.' })
      return
    }
    try {
      const owners = await FarmOwner.find({})
        .select('ownerName email phone farm.name farm.category farm.address status createdAt')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
      sendJson(response, 200, {
        owners: owners.map((owner) => ({
          id: String(owner._id),
          name: owner.ownerName,
          email: owner.email,
          phone: owner.phone,
          farmName: owner.farm.name,
          category: owner.farm.category,
          address: owner.farm.address,
          status: owner.status,
          registeredAt: owner.createdAt,
        })),
      })
    } catch (error) {
      console.error('Admin owner application lookup failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Owner applications could not be loaded. Try again later.' })
    }
    return
  }

  const reviewMatch = request.method === 'POST' && pathname.match(/^\/api\/admin\/owners\/([a-f\d]{24})\/review$/i)
  if (reviewMatch) {
    if (!getAdminSession(request)) {
      sendJson(response, 401, { error: 'Administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Applications cannot be reviewed while the database is disconnected.' })
      return
    }
    if (!request.headers['content-type']?.includes('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' })
      return
    }

    try {
      const input = await readJson(request)
      if (!['active', 'rejected'].includes(input?.status)) {
        sendJson(response, 400, { error: 'Choose approve or reject for this pending application.' })
        return
      }
      const pendingOwner = await FarmOwner.findOne({ _id: reviewMatch[1], status: 'pending_review' }).lean()
      if (!pendingOwner) {
        sendJson(response, 409, { error: 'This application is no longer pending review.' })
        return
      }

      let linkedFarm = await farmCollection().findOne({ ownerId: pendingOwner._id })
      if (input.status === 'active' && !linkedFarm) {
        const now = new Date()
        const farmId = new ObjectId()
        const result = await farmCollection().insertOne({
          _id: farmId,
          tenantId: pendingOwner._id,
          ownerId: pendingOwner._id,
          slug: farmSlug(pendingOwner.farm.name, pendingOwner._id),
          name: pendingOwner.farm.name,
          category: pendingOwner.farm.category,
          description: pendingOwner.farm.description,
          crops: pendingOwner.farm.availableCrops ?? [],
          experiences: pendingOwner.farm.experiences ?? [],
          location: {
            address: pendingOwner.farm.address,
            mapUrl: pendingOwner.farm.mapUrl,
            lat: pendingOwner.farm.coordinates?.latitude,
            lng: pendingOwner.farm.coordinates?.longitude,
          },
          whatsappNumber: pendingOwner.farm.contactPhone,
          upiId: '',
          openDays: [],
          visitingHours: [],
          images: [],
          ratingAvg: 0,
          status: 'pending',
          minimumLeadHours: 4,
          rules: [],
          createdAt: now,
          updatedAt: now,
        })
        linkedFarm = { _id: result.insertedId }
        if (typeof pendingOwner.farm.startingPrice === 'number') {
          await pricingCollection().updateOne(
            { farmId: result.insertedId, visitorType: 'adult' },
            { $setOnInsert: { farmId: result.insertedId, visitorType: 'adult', basePrice: pendingOwner.farm.startingPrice, weekendMultiplier: 1, seasonalRules: [], addOns: [], active: true, createdAt: now, updatedAt: now } },
            { upsert: true },
          )
        }
      }
      const owner = await FarmOwner.findOneAndUpdate(
        { _id: reviewMatch[1], status: 'pending_review' },
        { $set: { status: input.status } },
        { new: true, runValidators: true },
      )
      if (!owner) {
        sendJson(response, 409, { error: 'This application is no longer pending review.' })
        return
      }
      if (input.status === 'active' && linkedFarm) {
        await farmCollection().updateOne({ _id: linkedFarm._id }, { $set: { status: 'approved', updatedAt: new Date() } })
      }
      sendJson(response, 200, {
        message: input.status === 'active' ? 'Farm approved. The owner can now sign in.' : 'Farm application rejected.',
        owner: { id: owner.id, farmName: owner.farm.name, status: owner.status },
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm application review failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 500, { error: 'Application review could not be completed. Try again later.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/owners/subscription') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Subscription information is unavailable while the database is disconnected.' })
      return
    }
    try {
      await ensureSubscriptionIndexes()
      const context = await subscriptionOwnerContext(session.ownerId)
      if (!context) {
        sendJson(response, 403, { error: 'An active, approved farm is required to manage a subscription.' })
        return
      }
      const { ownerId, farm } = context
      const [settings, plans, current] = await Promise.all([
        mongoose.connection.collection('platform_settings').findOne({ _id: 'subscription_billing' }),
        subscriptionPlanCollection().find({ active: true }).sort({ pricePaise: 1, durationDays: 1 }).toArray(),
        farmSubscriptionCollection().findOne({ ownerId }),
      ])
      let subscription = current
      if (current?.status === 'active' && current.expiresAt <= new Date()) {
        await farmSubscriptionCollection().updateOne(
          { ownerId, status: 'active', expiresAt: { $lte: new Date() } },
          { $set: { status: 'expired', updatedAt: new Date() } },
        )
        subscription = { ...current, status: 'expired' }
      }
      const payment = await subscriptionPaymentCollection().findOne(
        { ownerId, status: { $in: ['awaiting_payment', 'pending_review', 'needs_more_info', 'rejected'] } },
        { sort: { createdAt: -1 } },
      )
      let intent = null
      if (payment?.status === 'awaiting_payment' && validUpiId(settings?.upiId)) {
        const upiIntentUrl = createRootqSubscriptionUpiPayment({
          upiId: settings.upiId,
          amount: payment.pricePaise / 100,
          reference: payment.paymentReference,
        })
        if (upiIntentUrl) {
          intent = {
            paymentId: String(payment._id),
            paymentReference: payment.paymentReference,
            upiId: settings.upiId,
            amountPaise: payment.pricePaise,
            upiIntentUrl,
            qrDataUrl: await QRCode.toDataURL(upiIntentUrl, { errorCorrectionLevel: 'M', margin: 2, width: 280 }),
          }
        }
      }
      sendJson(response, 200, {
        farmName: farm.name,
        upiConfigured: validUpiId(settings?.upiId),
        access: await ownerSubscriptionAccess(ownerId),
        plans: plans.map((plan) => ({
          id: String(plan._id),
          name: plan.name,
          description: plan.description ?? '',
          pricePaise: plan.pricePaise,
          durationDays: plan.durationDays,
          entitlements: normalizeSubscriptionEntitlements(plan.entitlements),
        })),
        subscription: subscription ? {
          planName: subscription.planName,
          status: subscription.status,
          startsAt: subscription.startsAt,
          expiresAt: subscription.expiresAt,
        } : null,
        payment: payment ? {
          id: String(payment._id),
          status: payment.status,
          planName: payment.planName,
          paymentReference: payment.paymentReference,
          createdAt: payment.createdAt,
          reviewNote: payment.reviewNote ?? '',
        } : null,
        intent,
      })
    } catch (error) {
      console.error('Farm subscription details load failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Subscription information could not be loaded.' })
    }
    return
  }

  if (request.method === 'POST' && pathname === '/api/owners/subscription/payment-intent') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'ROOTQ payment information is unavailable while the database is disconnected.' })
      return
    }
    try {
      const input = await readJson(request)
      if (typeof input?.planId !== 'string' || !/^[a-f\d]{24}$/i.test(input.planId)) {
        sendJson(response, 400, { error: 'Choose a valid ROOTQ subscription plan.' })
        return
      }
      await ensureSubscriptionIndexes()
      const context = await subscriptionOwnerContext(session.ownerId)
      if (!context) {
        sendJson(response, 403, { error: 'An active, approved farm is required to subscribe.' })
        return
      }
      const [settings, plan, openPayment] = await Promise.all([
        mongoose.connection.collection('platform_settings').findOne({ _id: 'subscription_billing' }),
        subscriptionPlanCollection().findOne({ _id: new ObjectId(input.planId), active: true }),
        subscriptionPaymentCollection().findOne({ openPaymentOwner: context.ownerId }),
      ])
      if (!validUpiId(settings?.upiId)) {
        sendJson(response, 503, { error: 'ROOTQ has not configured a valid subscription UPI ID yet. Contact ROOTQ support.' })
        return
      }
      if (!plan) {
        sendJson(response, 404, { error: 'This subscription plan is no longer available. Refresh and choose another plan.' })
        return
      }
      if (openPayment?.status === 'pending_review') {
        sendJson(response, 409, { error: 'A subscription payment is already awaiting ROOTQ review.' })
        return
      }

      let payment = openPayment?.status === 'awaiting_payment' ? openPayment : null
      if (payment && String(payment.planId) !== String(plan._id)) {
        await subscriptionPaymentCollection().updateOne(
          { _id: payment._id, status: 'awaiting_payment' },
          { $set: { status: 'superseded', updatedAt: new Date() }, $unset: { openPaymentOwner: '' } },
        )
        payment = null
      }
      if (!payment) {
        const now = new Date()
        const paymentReference = `RQSUB-${randomBytes(5).toString('hex').toUpperCase()}`
        const result = await subscriptionPaymentCollection().insertOne({
          ownerId: context.ownerId,
          tenantId: context.ownerId,
          farmId: context.farm._id,
          planId: plan._id,
          planName: plan.name,
          pricePaise: plan.pricePaise,
          durationDays: plan.durationDays,
          entitlements: normalizeSubscriptionEntitlements(plan.entitlements),
          paymentReference,
          status: 'awaiting_payment',
          openPaymentOwner: context.ownerId,
          createdAt: now,
          updatedAt: now,
        })
        payment = { _id: result.insertedId, paymentReference }
      }
      const upiIntentUrl = createRootqSubscriptionUpiPayment({
        upiId: settings.upiId,
        amount: plan.pricePaise / 100,
        reference: payment.paymentReference,
      })
      if (!upiIntentUrl) throw new Error('Configured ROOTQ UPI settings could not create a valid payment intent.')
      const qrDataUrl = await QRCode.toDataURL(upiIntentUrl, { errorCorrectionLevel: 'M', margin: 2, width: 280 })
      sendJson(response, 200, {
        paymentId: String(payment._id),
        paymentReference: payment.paymentReference,
        upiId: settings.upiId,
        amountPaise: plan.pricePaise,
        upiIntentUrl,
        qrDataUrl,
      })
    } catch (error) {
      if (error?.code === 11000) {
        sendJson(response, 409, { error: 'A subscription payment request already exists. Refresh the subscription section and try again.' })
        return
      }
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm subscription payment intent failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'ROOTQ subscription payment QR could not be created.' })
    }
    return
  }

  const subscriptionUploadMatch = request.method === 'POST' && pathname.match(/^\/api\/owners\/subscription\/payments\/([a-f\d]{24})\/proof$/i)
  if (subscriptionUploadMatch) {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Payment proof cannot be uploaded while the database is disconnected.' })
      return
    }
    try {
      await ensureSubscriptionIndexes()
      const context = await subscriptionOwnerContext(session.ownerId)
      if (!context) {
        sendJson(response, 403, { error: 'An active, approved farm is required to submit subscription payment.' })
        return
      }
      const paymentId = new ObjectId(subscriptionUploadMatch[1])
      const payment = await subscriptionPaymentCollection().findOne({
        _id: paymentId,
        ownerId: context.ownerId,
        tenantId: context.ownerId,
        farmId: context.farm._id,
        status: { $in: ['awaiting_payment', 'needs_more_info'] },
      })
      if (!payment) {
        sendJson(response, 404, { error: 'This ROOTQ payment request is not awaiting a screenshot.' })
        return
      }
      const sourceType = request.headers['content-type']?.split(';')[0]?.trim().toLowerCase()
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(sourceType)) {
        sendJson(response, 415, { error: 'Upload a JPEG, PNG or WebP payment screenshot.' })
        return
      }
      const source = await readImage(request, 5 * 1024 * 1024)
      if (imageType(source) !== sourceType) {
        sendJson(response, 415, { error: 'The screenshot file type could not be verified.' })
        return
      }
      const optimized = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88 }).toBuffer({ resolveWithObject: true })
      const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'subscriptionPaymentProofs' })
      const proofFileId = await gridFsUpload(bucket, `${payment.paymentReference}.webp`, optimized.data, {
        tenantId: String(context.ownerId),
        farmId: String(context.farm._id),
        paymentId: String(paymentId),
        purpose: 'rootq-subscription-payment-proof',
        width: optimized.info.width,
        height: optimized.info.height,
      })
      try {
        const result = await subscriptionPaymentCollection().updateOne(
          {
            _id: paymentId,
            ownerId: context.ownerId,
            status: { $in: ['awaiting_payment', 'needs_more_info'] },
            openPaymentOwner: context.ownerId,
          },
          {
            $set: { proofFileId, proofContentType: 'image/webp', status: 'pending_review', submittedAt: new Date(), updatedAt: new Date() },
            $unset: { ocr: '', reviewNote: '', reviewedAt: '', reviewedBy: '' },
            $push: {
              reviewHistory: {
                status: 'pending_review',
                actor: 'farmer',
                note: payment.status === 'needs_more_info' ? 'Replacement payment proof submitted.' : 'Payment proof submitted.',
                createdAt: new Date(),
              },
            },
          },
        )
        if (result.modifiedCount !== 1) throw Object.assign(new Error('Payment request changed. Refresh and try again.'), { status: 409 })
        if (payment.proofFileId) {
          await bucket.delete(payment.proofFileId).catch((cleanupError) => {
            console.error('Replaced subscription payment proof cleanup failed:', cleanupError instanceof Error ? cleanupError.name : 'Unknown error')
          })
        }
      } catch (error) {
        await bucket.delete(proofFileId).catch((cleanupError) => {
          console.error('Unattached subscription payment proof cleanup failed:', cleanupError instanceof Error ? cleanupError.name : 'Unknown error')
        })
        throw error
      }
      sendJson(response, 201, { submitted: true, status: 'pending_review', paymentReference: payment.paymentReference })
    } catch (error) {
      if (error?.code === 11000) {
        sendJson(response, 409, { error: 'A subscription payment is already awaiting ROOTQ review.' })
        return
      }
      if (error?.status === 400 || error?.status === 409 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      if (error instanceof Error && /Input buffer|unsupported image format|corrupt image/i.test(error.message)) {
        sendJson(response, 415, { error: 'The screenshot could not be decoded. Choose a valid JPEG, PNG or WebP image.' })
        return
      }
      console.error('Farm subscription payment proof upload failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Payment screenshot could not be submitted. Please retry.' })
    }
    return
  }

  if (['GET', 'POST'].includes(request.method) && pathname === '/api/owners/booking-setup') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Booking settings cannot be saved while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const owner = await FarmOwner.findOne({ _id: ownerId, status: 'active' }).select('farm.contactPhone').lean()
      const farm = await farmCollection().findOne({ ownerId, status: 'approved' })
      if (!owner || !farm) {
        sendJson(response, 403, { error: 'Only an approved farm owner can manage booking settings.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'bookingManagement')) return
      if (request.method === 'GET') {
        const [adultRule, childRule] = await Promise.all([
          pricingCollection().findOne({ farmId: farm._id, visitorType: 'adult' }),
          pricingCollection().findOne({ farmId: farm._id, visitorType: 'child' }),
        ])
        sendJson(response, 200, {
          settings: {
            adultPrice: adultRule?.basePrice ?? '',
            childPrice: childRule?.basePrice ?? '',
            upiId: farm.upiId ?? '',
            openDays: farm.openDays ?? [],
            openTime: farm.visitingHours?.[0]?.startTime ?? '',
            closeTime: farm.visitingHours?.[0]?.endTime ?? '',
            slotDurationMinutes: farm.slotDurationMinutes ?? 60,
            slotCapacity: farm.slotCapacity ?? 20,
            farmId: String(farm._id),
            imageCount: Array.isArray(farm.images) ? farm.images.length : 0,
          },
        })
        return
      }

      const input = await readJson(request)
      const adultPrice = Number(input?.adultPrice)
      const childPrice = input?.childPrice === '' || input?.childPrice == null ? undefined : Number(input.childPrice)
      const openDays = input?.openDays
      const openTime = typeof input?.openTime === 'string' ? input.openTime : ''
      const closeTime = typeof input?.closeTime === 'string' ? input.closeTime : ''
      const slotDurationMinutes = Number(input?.slotDurationMinutes)
      const slotCapacity = Number(input?.slotCapacity)
      const upiId = typeof input?.upiId === 'string' ? input.upiId.trim() : ''
      const timeToMinutes = (value) => {
        const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/)
        return match ? Number(match[1]) * 60 + Number(match[2]) : -1
      }
      if (!Number.isFinite(adultPrice) || adultPrice < 0 || adultPrice > 1_000_000
        || (childPrice !== undefined && (!Number.isFinite(childPrice) || childPrice < 0 || childPrice > 1_000_000))) {
        sendJson(response, 400, { error: 'Enter valid adult and child ticket prices.' })
        return
      }
      if (!Array.isArray(openDays) || openDays.length < 1 || openDays.length > 7
        || openDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
        || new Set(openDays).size !== openDays.length) {
        sendJson(response, 400, { error: 'Choose at least one valid opening day.' })
        return
      }
      if (timeToMinutes(openTime) < 0 || timeToMinutes(closeTime) <= timeToMinutes(openTime)) {
        sendJson(response, 400, { error: 'Enter a valid opening and closing time.' })
        return
      }
      if (![15, 30, 60, 120].includes(slotDurationMinutes) || !Number.isInteger(slotCapacity) || slotCapacity < 1 || slotCapacity > 1000) {
        sendJson(response, 400, { error: 'Choose a supported slot length and a capacity from 1 to 1,000 visitors.' })
        return
      }
      if (upiId && !/^[a-z\d._-]{2,100}@[a-z\d.-]{2,40}$/i.test(upiId)) {
        sendJson(response, 400, { error: 'Enter a valid UPI ID or leave it blank.' })
        return
      }

      const now = new Date()
      const visitingHours = [{ startTime: openTime, endTime: closeTime }]
      await farmCollection().updateOne({ _id: farm._id }, {
        $set: {
          upiId,
          openDays,
          visitingHours,
          slotDurationMinutes,
          slotCapacity,
          updatedAt: now,
        },
      })
      await pricingCollection().updateOne(
        { farmId: farm._id, visitorType: 'adult' },
        { $set: { basePrice: adultPrice, active: true, updatedAt: now }, $setOnInsert: { farmId: farm._id, visitorType: 'adult', weekendMultiplier: 1, seasonalRules: [], addOns: [], createdAt: now } },
        { upsert: true },
      )
      if (childPrice === undefined) {
        await pricingCollection().deleteOne({ farmId: farm._id, visitorType: 'child' })
      } else {
        await pricingCollection().updateOne(
          { farmId: farm._id, visitorType: 'child' },
          { $set: { basePrice: childPrice, active: true, updatedAt: now }, $setOnInsert: { farmId: farm._id, visitorType: 'child', weekendMultiplier: 1, seasonalRules: [], addOns: [], createdAt: now } },
          { upsert: true },
        )
      }
      await FarmOwner.updateOne({ _id: ownerId }, { $set: { 'farm.startingPrice': adultPrice } })
      sendJson(response, 200, { saved: true, message: 'Booking settings saved.' })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm booking settings update failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Booking settings could not be saved.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/owners/bookings/payment-review') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Booking payment reviews are unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to review booking payments.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'bookingManagement')) return
      const bookings = await mongoose.connection.collection('bookings')
        .find({ farmId: farm._id, tenantId: ownerId, 'payment.method': 'upi', 'payment.status': 'pending_verification', status: 'pending_verification' })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray()
      const slotIds = [...new Map(bookings.map((booking) => [String(booking.slotId), booking.slotId])).values()]
      const slots = slotIds.length ? await mongoose.connection.collection('slots').find({ _id: { $in: slotIds }, farmId: farm._id }).toArray() : []
      const slotById = new Map(slots.map((slot) => [String(slot._id), slot]))
      sendJson(response, 200, {
        bookings: bookings.map((booking) => {
          const slot = slotById.get(String(booking.slotId))
          return {
            bookingId: booking.bookingId,
            date: booking.date,
            startTime: slot?.startTime ?? '',
            endTime: slot?.endTime ?? '',
            visitors: booking.visitors,
            total: booking.priceBreakdown?.total ?? 0,
            customer: { name: booking.customer?.name ?? '', phone: booking.customer?.phone ?? '' },
            createdAt: booking.createdAt,
          }
        }),
      })
    } catch (error) {
      console.error('Farm booking payment review list failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Booking payment reviews could not be loaded. Try again later.' })
    }
    return
  }

  const bookingPaymentReviewMatch = request.method === 'PATCH' && pathname.match(/^\/api\/owners\/bookings\/(RQ-[A-Z0-9]{10})\/payment$/i)
  if (bookingPaymentReviewMatch) {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Booking payment cannot be updated while the database is disconnected.' })
      return
    }
    let paymentSession
    try {
      const input = await readJson(request)
      if (!['verified', 'rejected'].includes(input?.status)) {
        sendJson(response, 400, { error: 'Choose verify or reject after checking the payment in WhatsApp.' })
        return
      }
      const ownerId = new ObjectId(session.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to review booking payments.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'bookingManagement')) return
      paymentSession = await mongoose.startSession()
      await paymentSession.withTransaction(async () => {
        const collection = mongoose.connection.collection('bookings')
        const filter = {
          bookingId: bookingPaymentReviewMatch[1].toUpperCase(),
          farmId: farm._id,
          tenantId: ownerId,
          'payment.method': 'upi',
          'payment.status': 'pending_verification',
          status: 'pending_verification',
        }
        const booking = await collection.findOne(filter, { session: paymentSession })
        if (!booking) throw Object.assign(new Error('This pending UPI booking was not found or was already reviewed.'), { status: 409 })

        if (input.status === 'verified') {
          const result = await collection.updateOne(filter, {
            $set: { status: 'confirmed', 'payment.status': 'verified', updatedAt: new Date() },
          }, { session: paymentSession })
          if (result.modifiedCount !== 1) throw Object.assign(new Error('Booking changed during payment review. Refresh and try again.'), { status: 409 })
        } else {
          const result = await collection.updateOne(filter, {
            $set: { status: 'cancelled', 'payment.status': 'rejected', updatedAt: new Date() },
          }, { session: paymentSession })
          if (result.modifiedCount !== 1) throw Object.assign(new Error('Booking changed during payment review. Refresh and try again.'), { status: 409 })
          const slotResult = await mongoose.connection.collection('slots').updateOne(
            { _id: booking.slotId, farmId: farm._id, booked: { $gte: booking.visitors.adults + booking.visitors.children } },
            { $inc: { booked: -(booking.visitors.adults + booking.visitors.children) }, $set: { updatedAt: new Date() } },
            { session: paymentSession },
          )
          if (slotResult.modifiedCount !== 1) throw new Error('Rejected booking seat reservation could not be released.')
        }
      })
      sendJson(response, 200, { reviewed: true, bookingId: bookingPaymentReviewMatch[1].toUpperCase(), status: input.status })
    } catch (error) {
      if (error?.status === 400 || error?.status === 409) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm booking payment review failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Booking payment review could not be saved. Try again later.' })
    } finally {
      await paymentSession?.endSession()
    }
    return
  }

  if (['GET', 'PUT'].includes(request.method) && pathname === '/api/owners/profile') {
    const ownerSessionRecord = ownerSession(request)
    const managerSessionRecord = ownerSessionRecord ? null : managerSession(request)
    if (!ownerSessionRecord && !managerSessionRecord) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm profile is unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(ownerSessionRecord?.ownerId ?? managerSessionRecord.ownerId)
      let managerRecord = null
      if (managerSessionRecord) {
        managerRecord = await farmManagerCollection().findOne({
          _id: new ObjectId(managerSessionRecord.managerId),
          ownerId,
          status: 'active',
          permissions: 'farm-profile',
        })
        if (!managerRecord) {
          sendJson(response, 403, { error: 'This manager is not permitted to manage the farm profile.' })
          return
        }
      }
      const owner = await FarmOwner.findOne({ _id: ownerId, status: 'active' }).lean()
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!owner || !farm) {
        sendJson(response, 403, { error: 'Only an approved farm owner can manage this profile.' })
        return
      }
      if (request.method === 'GET') {
        sendJson(response, 200, {
          profile: {
            ownerName: owner.ownerName,
            phone: owner.phone,
            email: managerRecord?.email ?? owner.email,
            role: managerRecord ? 'manager' : 'owner',
            farmId: String(farm._id),
            profileReviewStatus: farm.profileReviewStatus ?? 'none',
            farmName: farm.pendingProfileChanges?.farmName ?? farm.name,
            category: farm.pendingProfileChanges?.category ?? farm.category ?? owner.farm.category,
            description: farm.description,
            address: farm.pendingProfileChanges?.address ?? farm.location.address,
            mapUrl: farm.pendingProfileChanges?.mapUrl ?? farm.location.mapUrl ?? owner.farm.mapUrl,
            village: farm.location.village ?? owner.farm.village ?? '',
            district: farm.location.district ?? owner.farm.district ?? '',
            state: farm.location.state ?? owner.farm.state ?? '',
            pinCode: farm.location.pinCode ?? owner.farm.pinCode ?? '',
            area: farm.area ?? owner.farm.area ?? '',
            latitude: farm.location.lat == null ? '' : String(farm.location.lat),
            longitude: farm.location.lng == null ? '' : String(farm.location.lng),
            contactPhone: farm.whatsappNumber ?? owner.farm.contactPhone,
            crops: (farm.crops ?? []).join(', '),
            experiences: (farm.experiences ?? []).join(', '),
            images: (farm.images ?? []).map((image) => ({
              id: String(image.fileId),
              url: `/api/images/${String(image.fileId)}`,
              altText: image.altText,
            })),
          },
        })
        return
      }

      const input = await readJson(request)
      const validation = validateFarmProfile(input, farmTypes)
      if (validation.error) {
        sendJson(response, 400, { error: validation.error })
        return
      }
      const profile = validation.value
      if (managerRecord && (profile.ownerName !== owner.ownerName || profile.phone !== owner.phone)) {
        sendJson(response, 403, { error: 'Managers cannot change owner account details.' })
        return
      }
      const now = new Date()
      const currentIdentity = {
        farmName: farm.name,
        category: farm.category ?? owner.farm.category,
        address: farm.location.address,
        mapUrl: farm.location.mapUrl ?? owner.farm.mapUrl,
      }
      const identityMatchesCurrent = profile.farmName === currentIdentity.farmName
        && profile.category === currentIdentity.category
        && profile.address === currentIdentity.address
        && profile.mapUrl === currentIdentity.mapUrl
      const ownerSet = {
        ownerName: profile.ownerName,
        phone: profile.phone,
        'farm.description': profile.description,
        'farm.contactPhone': profile.phone,
        'farm.availableCrops': profile.crops,
        'farm.experiences': profile.experiences,
        'farm.village': profile.village,
        'farm.district': profile.district,
        'farm.state': profile.state,
        'farm.pinCode': profile.pinCode,
        'farm.area': profile.area,
        'farm.coordinates.latitude': profile.latitude ?? null,
        'farm.coordinates.longitude': profile.longitude ?? null,
      }
      if (identityMatchesCurrent) {
        ownerSet['farm.name'] = profile.farmName
        ownerSet['farm.category'] = profile.category
        ownerSet['farm.address'] = profile.address
        ownerSet['farm.mapUrl'] = profile.mapUrl
      }
      const ownerUpdate = managerRecord
        ? { $set: {
          'farm.description': profile.description,
          'farm.availableCrops': profile.crops,
          'farm.experiences': profile.experiences,
          'farm.village': profile.village,
          'farm.district': profile.district,
          'farm.state': profile.state,
          'farm.pinCode': profile.pinCode,
          'farm.area': profile.area,
          'farm.coordinates.latitude': profile.latitude,
          'farm.coordinates.longitude': profile.longitude,
          ...(identityMatchesCurrent ? {
            'farm.name': profile.farmName,
            'farm.category': profile.category,
            'farm.address': profile.address,
            'farm.mapUrl': profile.mapUrl,
          } : {}),
        } }
        : { $set: ownerSet }
      const ownerResult = await FarmOwner.updateOne({ _id: ownerId, status: 'active' }, ownerUpdate)
      if (ownerResult.matchedCount !== 1) {
        sendJson(response, 409, { error: 'The farm profile changed or is no longer editable. Refresh and try again.' })
        return
      }
      const farmSet = {
        crops: profile.crops,
        experiences: profile.experiences,
        description: profile.description,
        whatsappNumber: managerRecord ? (farm.whatsappNumber ?? '') : profile.phone,
        area: profile.area,
        'location.village': profile.village,
        'location.district': profile.district,
        'location.state': profile.state,
        'location.pinCode': profile.pinCode,
        'location.lat': profile.latitude ?? null,
        'location.lng': profile.longitude ?? null,
        updatedAt: now,
      }
      const farmUpdate = { $set: farmSet }
      if (identityMatchesCurrent) {
        farmSet['name'] = profile.farmName
        farmSet['category'] = profile.category
        farmSet['location.address'] = profile.address
        farmSet['location.mapUrl'] = profile.mapUrl
        farmSet['profileReviewStatus'] = 'none'
        farmUpdate.$unset = { pendingProfileChanges: '' }
      } else {
        farmSet['pendingProfileChanges'] = {
          farmName: profile.farmName,
          category: profile.category,
          address: profile.address,
          mapUrl: profile.mapUrl,
          submittedAt: now,
        }
        farmSet['profileReviewStatus'] = 'pending_review'
      }
      const farmResult = await farmCollection().updateOne({ _id: farm._id, ownerId, status: 'approved' }, farmUpdate)
      if (farmResult.matchedCount !== 1) {
        console.error('Farm profile sync failed after owner profile update.')
        sendJson(response, 503, { error: 'Profile was saved to the owner account but could not be synchronized with the public farm listing. Contact ROOTQ support.' })
        return
      }
      sendJson(response, 200, {
        saved: true,
        profileReviewStatus: identityMatchesCurrent ? 'none' : 'pending_review',
        message: identityMatchesCurrent
          ? 'Farm profile saved and synced.'
          : 'Farm contact and details saved. Public farm identity changes are waiting for ROOTQ review.',
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm profile update failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm profile could not be saved. Try again later.' })
    }
    return
  }

  if (['GET', 'POST'].includes(request.method) && pathname === '/api/owners/products') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Products are unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      const activeOwner = await FarmOwner.exists({ _id: ownerId, status: 'active' })
      if (!farm || !activeOwner) {
        sendJson(response, 403, { error: 'An active, approved farm is required to manage products.' })
        return
      }
      const access = await ownerSubscriptionAccess(ownerId)
      if (!requireSubscriptionFeature(response, access, 'farmShop')) return
      if (request.method === 'GET') {
        const products = await productCollection().find({ farmId: farm._id, ownerId })
          .sort({ updatedAt: -1 })
          .limit(200)
          .toArray()
        sendJson(response, 200, {
          products: products.map((product) => ({
            id: String(product._id),
            name: product.name,
            description: product.description,
            category: product.category,
            price: product.price,
            unit: product.unit,
            stock: product.stock,
            status: product.status,
            images: (product.images ?? []).map((image) => ({
              id: String(image.fileId),
              thumbnailId: String(image.thumbnailId),
              url: `/api/images/${String(image.fileId)}`,
              thumbnailUrl: `/api/images/${String(image.thumbnailId)}`,
              altText: image.altText,
            })),
            updatedAt: product.updatedAt,
          })),
        })
        return
      }
      const input = await readJson(request)
      const validation = validateFarmProduct(input)
      if (validation.error) {
        sendJson(response, 400, { error: validation.error })
        return
      }
      const productLimit = access.limits.maxProducts
      const now = new Date()
      const product = {
        _id: new ObjectId(),
        ...validation.value,
        farmId: farm._id,
        tenantId: ownerId,
        ownerId,
        status: 'pending_review',
        createdAt: now,
        updatedAt: now,
      }
      await insertOwnerProductWithLimit(product, productLimit, access.planName)
      sendJson(response, 201, { product: {
        id: String(product._id),
        name: product.name,
        description: product.description,
        category: product.category,
        price: product.price,
        unit: product.unit,
        stock: product.stock,
        status: product.status,
        images: [],
      } })
    } catch (error) {
      if (error?.status === 400 || error?.status === 403 || error?.status === 409 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm product creation failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Product could not be saved. Try again later.' })
    }
    return
  }

  const ownerProductMatch = pathname.match(/^\/api\/owners\/products\/([a-f\d]{24})$/i)
  if (ownerProductMatch && ['PUT', 'DELETE'].includes(request.method)) {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Product management is unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      const query = { _id: new ObjectId(ownerProductMatch[1]), farmId: farm?._id, ownerId }
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to manage products.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'farmShop')) return
      if (request.method === 'DELETE') {
        let product
        const deleteSession = await mongoose.startSession()
        try {
          await deleteSession.withTransaction(async () => {
            product = await productCollection().findOne(query, { session: deleteSession })
            if (!product) return
            const result = await productCollection().deleteOne(query, { session: deleteSession })
            if (result.deletedCount !== 1) throw Object.assign(new Error('Product changed. Refresh and try again.'), { status: 409 })
            const subscription = await farmSubscriptionCollection().findOne({ ownerId }, { session: deleteSession })
            const currentCount = subscription?.usage?.productCount
            if (Number.isInteger(currentCount) && currentCount > 0) {
              await farmSubscriptionCollection().updateOne(
                { _id: subscription._id, 'usage.productCount': currentCount },
                { $inc: { 'usage.productCount': -1 }, $set: { updatedAt: new Date() } },
                { session: deleteSession },
              )
            }
          })
        } finally {
          await deleteSession.endSession()
        }
        if (!product) {
          sendJson(response, 404, { error: 'Product was not found for this farm.' })
          return
        }
        if (product.images?.length) {
          const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'farmProductImages' })
          const cleanup = await Promise.allSettled(product.images.flatMap((image) => [bucket.delete(image.fileId), bucket.delete(image.thumbnailId)]))
          if (cleanup.some((item) => item.status === 'rejected')) {
            console.error('Product was deleted but one or more GridFS images could not be cleaned.')
            sendJson(response, 503, { error: 'Product was deleted, but unused image storage could not be cleaned. Contact ROOTQ support.' })
            return
          }
        }
        sendJson(response, 200, { deleted: true })
        return
      }
      const input = await readJson(request)
      const validation = validateFarmProduct(input)
      if (validation.error) {
        sendJson(response, 400, { error: validation.error })
        return
      }
      const result = await productCollection().updateOne(query, {
        $set: { ...validation.value, status: 'pending_review', updatedAt: new Date() },
      })
      if (result.matchedCount !== 1) {
        sendJson(response, 404, { error: 'Product was not found for this farm.' })
        return
      }
      sendJson(response, 200, { saved: true, status: 'pending_review' })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm product update failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Product could not be updated. Try again later.' })
    }
    return
  }

  const productImageUploadMatch = request.method === 'POST' && pathname.match(/^\/api\/owners\/products\/([a-f\d]{24})\/images$/i)
  if (productImageUploadMatch) {
    const owner = ownerSession(request)
    if (!owner) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Product image upload is unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(owner.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to manage product images.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'farmShop')) return
      const productId = new ObjectId(productImageUploadMatch[1])
      const productQuery = { _id: productId, farmId: farm._id, ownerId }
      const product = await productCollection().findOne(productQuery)
      if (!product) {
        sendJson(response, 404, { error: 'Product was not found for this farm.' })
        return
      }
      if ((product.images ?? []).length >= 8) {
        sendJson(response, 409, { error: 'A product can have up to eight photos.' })
        return
      }
      const sourceType = request.headers['content-type']?.split(';')[0]?.trim().toLowerCase()
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(sourceType)) {
        sendJson(response, 415, { error: 'Upload a JPEG, PNG or WebP product photo.' })
        return
      }
      const source = await readImage(request, 5 * 1024 * 1024)
      if (imageType(source) !== sourceType) {
        sendJson(response, 415, { error: 'The image file type could not be verified.' })
        return
      }
      const altText = String(request.headers['x-image-alt'] ?? '').trim()
      if (altText.length < 3 || altText.length > 240) {
        sendJson(response, 400, { error: 'Provide descriptive alt text between 3 and 240 characters.' })
        return
      }
      const optimized = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78 }).toBuffer({ resolveWithObject: true })
      const thumbnail = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 76 }).toBuffer()
      const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'farmProductImages' })
      const metadata = { farmId: String(farm._id), productId: String(productId), altText, width: optimized.info.width, height: optimized.info.height }
      let originalId
      let thumbnailId
      try {
        originalId = await gridFsUpload(bucket, `${productId}-product.webp`, optimized.data, { ...metadata, variant: 'original' })
        thumbnailId = await gridFsUpload(bucket, `${productId}-thumbnail.webp`, thumbnail, { ...metadata, variant: 'thumbnail' })
        const result = await productCollection().updateOne(
          { ...productQuery, 'images.7': { $exists: false } },
          {
            $push: { images: { fileId: originalId, thumbnailId, altText, width: optimized.info.width, height: optimized.info.height } },
            $set: { status: 'pending_review', updatedAt: new Date() },
          },
        )
        if (result.modifiedCount !== 1) throw Object.assign(new Error('Product image limit reached. Refresh and try again.'), { status: 409 })
      } catch (error) {
        if (originalId) await bucket.delete(originalId).catch(() => undefined)
        if (thumbnailId) await bucket.delete(thumbnailId).catch(() => undefined)
        throw error
      }
      sendJson(response, 201, {
        image: {
          id: String(originalId),
          thumbnailId: String(thumbnailId),
          url: `/api/images/${String(originalId)}`,
          thumbnailUrl: `/api/images/${String(thumbnailId)}`,
          altText,
        },
        status: 'pending_review',
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 409 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      if (error instanceof Error && /Input buffer|unsupported image format|corrupt image/i.test(error.message)) {
        sendJson(response, 415, { error: 'The image could not be decoded. Choose a valid JPEG, PNG or WebP file.' })
        return
      }
      console.error('Farm product image upload failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Product photo could not be saved.' })
    }
    return
  }

  const productImageDeleteMatch = request.method === 'DELETE' && pathname.match(/^\/api\/owners\/products\/([a-f\d]{24})\/images\/([a-f\d]{24})$/i)
  if (productImageDeleteMatch) {
    const owner = ownerSession(request)
    if (!owner) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Product image removal is unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(owner.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to manage product images.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'farmShop')) return
      const productId = new ObjectId(productImageDeleteMatch[1])
      const fileId = new ObjectId(productImageDeleteMatch[2])
      const query = { _id: productId, farmId: farm._id, ownerId }
      const product = await productCollection().findOne(query)
      const image = product?.images?.find((item) => String(item.fileId) === String(fileId))
      if (!image) {
        sendJson(response, 404, { error: 'Product photo was not found.' })
        return
      }
      const result = await productCollection().updateOne(query, {
        $pull: { images: { fileId } },
        $set: { status: 'pending_review', updatedAt: new Date() },
      })
      if (result.modifiedCount !== 1) {
        sendJson(response, 409, { error: 'Product photo changed. Refresh and try again.' })
        return
      }
      const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'farmProductImages' })
      const cleanup = await Promise.allSettled([bucket.delete(image.fileId), bucket.delete(image.thumbnailId)])
      if (cleanup.some((item) => item.status === 'rejected')) {
        console.error('Product photo was detached but a GridFS file could not be deleted.')
        sendJson(response, 503, { error: 'Photo was removed from the product, but unused image storage could not be cleaned.' })
        return
      }
      sendJson(response, 200, { deleted: true, status: 'pending_review' })
    } catch (error) {
      console.error('Farm product photo removal failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Product photo could not be removed.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/owners/orders') {
    const owner = ownerSession(request)
    if (!owner) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm orders are unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(owner.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to manage orders.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'farmShop')) return
      const orders = await mongoose.connection.collection('farm_orders')
        .find({ farmId: farm._id, ownerId, tenantId: ownerId })
        .sort({ createdAt: -1 }).limit(100).toArray()
      sendJson(response, 200, {
        orders: orders.map((order) => ({
          orderId: order.orderId,
          checkoutId: order.checkoutId,
          items: order.items,
          subtotalPaise: order.subtotalPaise,
          customer: { name: order.customer.name, phone: order.customer.phone, notes: order.customer.notes ?? '' },
          status: order.status,
          paymentStatus: order.paymentStatus,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
        })),
      })
    } catch (error) {
      console.error('Farm owner order list failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm orders could not be loaded. Try again later.' })
    }
    return
  }

  const ownerOrderMatch = request.method === 'PATCH' && pathname.match(/^\/api\/owners\/orders\/(RQ-[A-Z0-9]{10})$/i)
  if (ownerOrderMatch) {
    const owner = ownerSession(request)
    if (!owner) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm order updates are unavailable while the database is disconnected.' })
      return
    }
    let orderSession
    try {
      const input = await readJson(request)
      const allowedStatuses = new Set(['accepted', 'preparing', 'ready', 'fulfilled', 'cancelled'])
      const allowedPaymentStatuses = new Set(['verified', 'rejected'])
      if ((!input?.status && !input?.paymentStatus)
        || (input.status !== undefined && !allowedStatuses.has(input.status))
        || (input.paymentStatus !== undefined && !allowedPaymentStatuses.has(input.paymentStatus))) {
        sendJson(response, 400, { error: 'Choose a valid order or payment update.' })
        return
      }
      const ownerId = new ObjectId(owner.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved', isDemoData: { $ne: true } })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to update orders.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'farmShop')) return

      orderSession = await mongoose.startSession()
      let updated
      await orderSession.withTransaction(async () => {
        const orderFilter = {
          orderId: ownerOrderMatch[1].toUpperCase(),
          farmId: farm._id,
          ownerId,
          tenantId: ownerId,
        }
        const order = await mongoose.connection.collection('farm_orders').findOne(orderFilter, { session: orderSession })
        if (!order) throw Object.assign(new Error('Order was not found for this farm.'), { status: 404 })

        if (input.status) {
          const transitions = {
            new: ['accepted', 'cancelled'],
            accepted: ['preparing', 'cancelled'],
            preparing: ['ready', 'cancelled'],
            ready: ['fulfilled', 'cancelled'],
            fulfilled: [],
            cancelled: [],
          }
          if (input.status !== order.status && !transitions[order.status]?.includes(input.status)) {
            throw Object.assign(new Error(`Order cannot move from ${order.status} to ${input.status}.`), { status: 409 })
          }
        }
        if (input.paymentStatus && order.status === 'cancelled') {
          throw Object.assign(new Error('Payment status cannot be changed after an order is cancelled.'), { status: 409 })
        }
        if (input.paymentStatus === 'verified' && order.paymentStatus === 'verified') {
          throw Object.assign(new Error('Payment has already been verified.'), { status: 409 })
        }
        if (input.paymentStatus === 'rejected' && order.paymentStatus === 'verified') {
          throw Object.assign(new Error('A verified payment cannot be rejected in ROOTQ. Contact the customer to resolve any refund.'), { status: 409 })
        }
        if (input.status === 'preparing' && (input.paymentStatus ?? order.paymentStatus) !== 'verified') {
          throw Object.assign(new Error('Verify the farm’s UPI payment before starting order preparation.'), { status: 409 })
        }

        const set = { updatedAt: new Date() }
        if (input.status) set.status = input.status
        if (input.paymentStatus) set.paymentStatus = input.paymentStatus
        if (input.status === 'cancelled' && !order.stockReleased) {
          for (const item of order.items ?? []) {
            await productCollection().updateOne(
              { _id: item.productId, farmId: farm._id, ownerId },
              { $inc: { stock: item.quantity }, $set: { updatedAt: new Date() } },
              { session: orderSession },
            )
          }
          set.stockReleased = true
        }
        const result = await mongoose.connection.collection('farm_orders').updateOne(orderFilter, { $set: set }, { session: orderSession })
        if (result.modifiedCount !== 1) throw Object.assign(new Error('Order changed while it was being updated. Refresh and try again.'), { status: 409 })
        updated = { orderId: order.orderId, status: set.status ?? order.status, paymentStatus: set.paymentStatus ?? order.paymentStatus }
      })
      sendJson(response, 200, { order: updated })
    } catch (error) {
      if (error?.status === 400 || error?.status === 404 || error?.status === 409) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm owner order update failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Order could not be updated. Try again later.' })
    } finally {
      await orderSession?.endSession()
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/owners/dashboard/summary') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Dashboard data is unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved' })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to view dashboard data.' })
        return
      }

      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date())

      const [bookingSummary, todaySummary, statusSummary, revenueSummary, daily, recentBookings, recentVisitors, products, unreadNotifications] = await Promise.all([
        mongoose.connection.collection('bookings').aggregate([
          { $match: { farmId: farm._id } },
          { $group: {
            _id: null,
            total: { $sum: 1 },
            visitors: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, { $add: [{ $ifNull: ['$visitors.adults', 0] }, { $ifNull: ['$visitors.children', 0] }] }, 0] } },
          } },
        ]).toArray(),
        mongoose.connection.collection('bookings').aggregate([
          { $match: { farmId: farm._id, date: today } },
          { $group: {
            _id: null,
            visitors: { $sum: { $add: [{ $ifNull: ['$visitors.adults', 0] }, { $ifNull: ['$visitors.children', 0] }] } },
          } },
        ]).toArray(),
        mongoose.connection.collection('bookings').aggregate([
          { $match: { farmId: farm._id } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]).toArray(),
        mongoose.connection.collection('bookings').aggregate([
          { $match: { farmId: farm._id, 'payment.status': 'verified' } },
          { $group: {
            _id: null,
            total: { $sum: { $ifNull: ['$priceBreakdown.total', 0] } },
            cash: { $sum: { $cond: [{ $eq: ['$payment.method', 'cash'] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
            upi: { $sum: { $cond: [{ $eq: ['$payment.method', 'upi'] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
          } },
        ]).toArray(),
        mongoose.connection.collection('bookings').aggregate([
          { $match: { farmId: farm._id, createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60_000) } } },
          { $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } },
            bookings: { $sum: 1 },
            visitors: { $sum: { $add: [{ $ifNull: ['$visitors.adults', 0] }, { $ifNull: ['$visitors.children', 0] }] } },
            revenue: { $sum: { $cond: [{ $eq: ['$payment.status', 'verified'] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
          } },
          { $sort: { _id: 1 } },
        ]).toArray(),
        mongoose.connection.collection('bookings').find({ farmId: farm._id })
          .project({ bookingId: 1, date: 1, customer: 1, visitors: 1, priceBreakdown: 1, status: 1 })
          .sort({ createdAt: -1 }).limit(8).toArray(),
        mongoose.connection.collection('bookings').find({ farmId: farm._id })
          .project({ customer: 1, date: 1 })
          .sort({ date: -1, createdAt: -1 }).limit(8).toArray(),
        productCollection().find({ farmId: farm._id, ownerId })
          .project({ name: 1, price: 1, stock: 1, status: 1, imageIds: 1 })
          .sort({ updatedAt: -1 }).limit(8).toArray(),
        farmNotificationCollection().countDocuments({ ownerId, readAt: { $exists: false } }),
      ])

      const bookingTotals = bookingSummary[0] ?? { total: 0, visitors: 0 }
      const todayTotals = todaySummary[0] ?? { visitors: 0 }
      const revenueTotals = revenueSummary[0] ?? { total: 0, cash: 0, upi: 0 }
      const statusCounts = Object.fromEntries(statusSummary.map((item) => [item._id, item.count]))

      sendJson(response, 200, {
        summary: {
          totalVisitors: bookingTotals.visitors,
          todayVisitors: todayTotals.visitors,
          totalBookings: bookingTotals.total,
          totalProducts: await productCollection().countDocuments({ farmId: farm._id, ownerId }),
          totalRevenue: revenueTotals.total,
          cashRevenue: revenueTotals.cash,
          upiRevenue: revenueTotals.upi,
          unreadNotifications,
        },
        bookings: {
          total: bookingTotals.total,
          pending: statusCounts.pending_verification ?? 0,
          confirmed: statusCounts.confirmed ?? 0,
          completed: statusCounts.checked_in ?? 0,
        },
        daily: daily.map((item) => ({
          date: item._id,
          bookings: item.bookings,
          visitors: item.visitors,
          revenue: item.revenue,
        })),
        recentBookings: recentBookings.map((booking) => ({
          bookingId: booking.bookingId,
          visitorName: booking.customer?.name ?? 'Visitor',
          visitDate: booking.date,
          visitorCount: (booking.visitors?.adults ?? 0) + (booking.visitors?.children ?? 0),
          amount: booking.priceBreakdown?.total ?? 0,
          status: booking.status,
        })),
        recentVisitors: recentVisitors.map((booking) => ({
          name: booking.customer?.name ?? 'Visitor',
          phone: booking.customer?.phone ?? '',
          visitDate: booking.date,
        })),
        products: products.map((product) => ({
          id: String(product._id),
          name: product.name,
          price: product.price,
          stock: product.stock ?? 0,
          status: product.status,
          imageId: Array.isArray(product.imageIds) ? product.imageIds[0] ? String(product.imageIds[0]) : null : null,
        })),
      })
    } catch (error) {
      console.error('Farm dashboard summary failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Dashboard data could not be loaded. Try again later.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/owners/notifications') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const notifications = await farmNotificationCollection()
        .find({ ownerId })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray()
      sendJson(response, 200, {
        notifications: notifications.map((item) => ({
          id: String(item._id),
          title: item.title,
          description: item.description,
          type: item.type,
          createdAt: item.createdAt,
          read: Boolean(item.readAt),
        })),
      })
    } catch (error) {
      console.error('Farm notifications could not be loaded:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Notifications could not be loaded.' })
    }
    return
  }

  if (pathname === '/api/owners/notifications/read-all' && request.method === 'PATCH') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    try {
      await farmNotificationCollection().updateMany(
        { ownerId: new ObjectId(session.ownerId), readAt: { $exists: false } },
        { $set: { readAt: new Date() } },
      )
      sendJson(response, 200, { updated: true })
    } catch {
      sendJson(response, 503, { error: 'Notifications could not be updated.' })
    }
    return
  }

  const notificationReadMatch = request.method === 'PATCH' && pathname.match(/^\/api\/owners\/notifications\/([a-f\d]{24})\/read$/i)
  if (notificationReadMatch) {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    try {
      await farmNotificationCollection().updateOne(
        { _id: new ObjectId(notificationReadMatch[1]), ownerId: new ObjectId(session.ownerId) },
        { $set: { readAt: new Date() } },
      )
      sendJson(response, 200, { updated: true })
    } catch {
      sendJson(response, 503, { error: 'Notification could not be updated.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/owners/dashboard/analytics') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm analytics are unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const farm = await farmCollection().findOne({ ownerId, status: 'approved' })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
        sendJson(response, 403, { error: 'An active, approved farm is required to view analytics.' })
        return
      }
      if (!requireSubscriptionFeature(response, await ownerSubscriptionAccess(ownerId), 'analytics')) return
      const [bookingSummary, daily, recent, productSummary] = await Promise.all([
        mongoose.connection.collection('bookings').aggregate([
          { $match: { farmId: farm._id } },
          { $group: {
            _id: null,
            total: { $sum: 1 },
            confirmed: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
            checkedIn: { $sum: { $cond: [{ $eq: ['$status', 'checked_in'] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
            visitors: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, { $add: [{ $ifNull: ['$visitors.adults', 0] }, { $ifNull: ['$visitors.children', 0] }] }, 0] } },
            bookedValue: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
            paidValue: { $sum: { $cond: [{ $eq: ['$payment.status', 'verified'] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
            dueValue: { $sum: { $cond: [{ $and: [{ $ne: ['$status', 'cancelled'] }, { $in: ['$payment.status', ['pay_at_farm', 'pending_verification']] }] }, { $ifNull: ['$priceBreakdown.total', 0] }, 0] } },
          } },
        ]).toArray(),
        mongoose.connection.collection('bookings').aggregate([
          { $match: { farmId: farm._id, createdAt: { $gte: new Date(Date.now() - 13 * 24 * 60 * 60_000) } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, bookings: { $sum: 1 }, visitors: { $sum: { $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, { $add: [{ $ifNull: ['$visitors.adults', 0] }, { $ifNull: ['$visitors.children', 0] }] }, 0] } } } },
          { $sort: { _id: 1 } },
        ]).toArray(),
        mongoose.connection.collection('bookings').find({ farmId: farm._id })
          .project({ bookingId: 1, date: 1, visitors: 1, priceBreakdown: 1, status: 1, payment: 1 })
          .sort({ createdAt: -1 }).limit(10).toArray(),
        productCollection().aggregate([
          { $match: { farmId: farm._id, ownerId } },
          { $group: { _id: '$status', count: { $sum: 1 }, stock: { $sum: { $ifNull: ['$stock', 0] } }, lowStock: { $sum: { $cond: [{ $lte: ['$stock', 5] }, 1, 0] } } } },
        ]).toArray(),
      ])
      const summary = bookingSummary[0] ?? { total: 0, confirmed: 0, checkedIn: 0, cancelled: 0, visitors: 0, bookedValue: 0, paidValue: 0, dueValue: 0 }
      const products = { total: 0, pending: 0, approved: 0, rejected: 0, stock: 0, lowStock: 0 }
      for (const item of productSummary) {
        products.total += item.count
        products.stock += item.stock
        products.lowStock += item.lowStock
        if (item._id === 'pending_review') products.pending = item.count
        if (item._id === 'approved') products.approved = item.count
        if (item._id === 'rejected') products.rejected = item.count
      }
      sendJson(response, 200, {
        bookings: summary,
        daily: daily.map((item) => ({ date: item._id, bookings: item.bookings, visitors: item.visitors })),
        recent: recent.map((booking) => ({
          bookingId: booking.bookingId,
          date: booking.date,
          adults: booking.visitors?.adults ?? 0,
          children: booking.visitors?.children ?? 0,
          total: booking.priceBreakdown?.total ?? 0,
          status: booking.status,
          paymentStatus: booking.payment?.status ?? 'unknown',
        })),
        products,
      })
    } catch (error) {
      console.error('Farm dashboard analytics failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm analytics could not be loaded. Try again later.' })
    }
    return
  }

  const imageDeleteMatch = request.method === 'DELETE' && pathname.match(/^\/api\/owners\/farms\/([a-f\d]{24})\/images\/([a-f\d]{24})$/i)
  if (imageDeleteMatch) {
    const owner = ownerSession(request)
    const manager = owner ? null : managerSession(request)
    if (!owner && !manager) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm photos cannot be removed while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(owner?.ownerId ?? manager.ownerId)
      const farmId = new ObjectId(imageDeleteMatch[1])
      const imageId = new ObjectId(imageDeleteMatch[2])
      const farm = await farmCollection().findOne({ _id: farmId, ownerId, status: 'approved' })
      const managerRecord = manager ? await farmManagerCollection().findOne({
        _id: new ObjectId(manager.managerId),
        ownerId,
        farmId,
        status: 'active',
        permissions: { $in: ['gallery', 'farm-profile'] },
      }) : null
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' }) || (manager && !managerRecord)) {
        sendJson(response, 403, { error: 'Only this approved farm owner can remove its photos.' })
        return
      }
      const image = (farm.images ?? []).find((item) => String(item.fileId) === String(imageId))
      if (!image) {
        sendJson(response, 404, { error: 'Farm photo was not found.' })
        return
      }
      const update = await farmCollection().updateOne(
        { _id: farmId, ownerId, 'images.fileId': imageId },
        { $pull: { images: { fileId: imageId } }, $set: { updatedAt: new Date() } },
      )
      if (update.modifiedCount !== 1) {
        sendJson(response, 409, { error: 'Farm photo changed. Refresh and try again.' })
        return
      }
      const imageUrl = `/api/images/${String(image.fileId)}`
      const website = await farmWebsiteCollection().findOne({ farmId, tenantId: farm.tenantId })
      if (website) {
        await farmWebsiteCollection().updateOne(
          { _id: website._id },
          { $set: {
            gallery: (website.gallery ?? []).filter((item) => item.url !== imageUrl),
            activities: (website.activities ?? []).map((item) => ({ ...item, imageUrls: (item.imageUrls ?? []).filter((url) => url !== imageUrl) })),
            seasons: (website.seasons ?? []).map((item) => item.imageUrl === imageUrl ? { ...item, imageUrl: '' } : item),
            updatedAt: new Date(),
          } },
        )
      }
      const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'farmImages' })
      const removed = await Promise.allSettled([bucket.delete(image.fileId), bucket.delete(image.thumbnailId)])
      if (removed.some((result) => result.status === 'rejected')) {
        console.error('Farm photo was detached but a GridFS file could not be deleted.')
        sendJson(response, 503, { error: 'Photo was removed from the farm profile, but unused image storage could not be cleaned. Contact ROOTQ support.' })
        return
      }
      sendJson(response, 200, { deleted: true })
    } catch (error) {
      console.error('Farm photo removal failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm photo could not be removed. Try again later.' })
    }
    return
  }

  const imageUploadMatch = request.method === 'POST' && pathname.match(/^\/api\/owners\/farms\/([a-f\d]{24})\/images$/i)
  if (imageUploadMatch) {
    const owner = ownerSession(request)
    const manager = owner ? null : managerSession(request)
    const admin = getAdminSession(request)
    if (!owner && !manager && !admin) {
      sendJson(response, 401, { error: 'Owner or administrator sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Image upload is unavailable while the database is disconnected.' })
      return
    }
    const farmId = new ObjectId(imageUploadMatch[1])
    const filter = { _id: farmId, status: 'approved' }
    if (owner) {
      filter.ownerId = new ObjectId(owner.ownerId)
      const activeOwner = await FarmOwner.exists({ _id: owner.ownerId, status: 'active' })
      if (!activeOwner) {
        sendJson(response, 403, { error: 'This farm owner account is no longer active.' })
        return
      }
    }
    if (manager) {
      filter.ownerId = new ObjectId(manager.ownerId)
      const managerRecord = await farmManagerCollection().findOne({
        _id: new ObjectId(manager.managerId),
        ownerId: new ObjectId(manager.ownerId),
        farmId,
        status: 'active',
        permissions: { $in: ['gallery', 'farm-profile'] },
      })
      if (!managerRecord) {
        sendJson(response, 403, { error: 'This manager is not permitted to upload farm photos.' })
        return
      }
    }
    try {
      const farm = await farmCollection().findOne(filter)
      if (!farm) {
        sendJson(response, 404, { error: 'Approved farm was not found for this account.' })
        return
      }
      const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'farmImages' })
      const currentImages = Array.isArray(farm.images) ? farm.images : []
      if (currentImages.length >= 20) {
        sendJson(response, 409, { error: 'This farm has reached the 20-photo limit.' })
        return
      }
      const sourceType = request.headers['content-type']?.split(';')[0]?.trim().toLowerCase()
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(sourceType)) {
        sendJson(response, 415, { error: 'Upload a JPEG, PNG or WebP image.' })
        return
      }
      const source = await readImage(request, 5 * 1024 * 1024)
      const actualType = imageType(source)
      if (!actualType || actualType !== sourceType) {
        sendJson(response, 415, { error: 'The image file type could not be verified.' })
        return
      }
      const altText = String(request.headers['x-image-alt'] ?? '').trim()
      if (altText.length < 3 || altText.length > 240) {
        sendJson(response, 400, { error: 'Provide descriptive alt text between 3 and 240 characters.' })
        return
      }
      const optimized = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78 }).toBuffer({ resolveWithObject: true })
      const thumbnail = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 76 }).toBuffer()
      const blur = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 24, height: 24, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 35 }).toBuffer()
      const metadata = { farmId: String(farm._id), altText, width: optimized.info.width, height: optimized.info.height }
      let originalId
      let thumbnailId
      try {
        originalId = await gridFsUpload(bucket, `${farm.slug}-farm.webp`, optimized.data, { ...metadata, variant: 'original' })
        thumbnailId = await gridFsUpload(bucket, `${farm.slug}-thumb.webp`, thumbnail, { ...metadata, variant: 'thumbnail' })
        await farmCollection().updateOne(filter, {
          $push: {
            images: {
              fileId: originalId,
              thumbnailId,
              altText,
              blurDataUrl: `data:image/webp;base64,${blur.toString('base64')}`,
              width: optimized.info.width,
              height: optimized.info.height,
            },
          },
          $set: { updatedAt: new Date() },
        })
      } catch (error) {
        if (originalId) await bucket.delete(originalId).catch(() => undefined)
        if (thumbnailId) await bucket.delete(thumbnailId).catch(() => undefined)
        throw error
      }
      sendJson(response, 201, {
        image: {
          id: String(originalId),
          thumbnailId: String(thumbnailId),
          url: `/api/images/${String(originalId)}`,
          thumbnailUrl: `/api/images/${String(thumbnailId)}`,
          altText,
        },
      })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      if (error instanceof Error && error.name === 'Error' && /Input buffer|unsupported image format|corrupt image/i.test(error.message)) {
        sendJson(response, 415, { error: 'The image could not be decoded. Choose a valid JPEG, PNG or WebP file.' })
        return
      }
      console.error('Farm image upload failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm image could not be saved.' })
    }
    return
  }

  if (request.method === 'GET' && pathname === '/api/public/farms') {
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm listings are temporarily unavailable because the database is disconnected.' })
      return
    }

    try {
      const url = new URL(request.url ?? '/', 'http://localhost')
      const filters = { status: 'active', 'farm.address': /kanthalloor/i }
      const category = url.searchParams.get('category')?.trim()
      const keyword = url.searchParams.get('search')?.trim()
      const location = url.searchParams.get('location')?.trim()
      const experience = url.searchParams.get('experience')?.trim()
      if (url.searchParams.has('availability')) {
        sendJson(response, 503, { error: 'Live availability has not been configured yet.' })
        return
      }

      if (location && !/^(kanthalloor|kanthalloor,\s*idukki)$/i.test(location)) {
        sendJson(response, 400, { error: 'ROOTQ currently lists farms only in Kanthalloor, Idukki.' })
        return
      }

      if (category) {
        if (!farmTypes.has(category)) {
          sendJson(response, 400, { error: 'Choose a valid farm category.' })
          return
        }
        filters['farm.category'] = category
      }
      if (experience) {
        if (experience.length > 120) {
          sendJson(response, 400, { error: 'Experience filter must be 120 characters or fewer.' })
          return
        }
        filters['farm.experiences'] = new RegExp(escapeRegex(experience), 'i')
      }
      if (keyword) {
        if (keyword.length > 100) {
          sendJson(response, 400, { error: 'Search text must be 100 characters or fewer.' })
          return
        }
        const searchPattern = new RegExp(escapeRegex(keyword), 'i')
        filters.$or = [
          { 'farm.name': searchPattern },
          { 'farm.category': searchPattern },
          { 'farm.description': searchPattern },
          { 'farm.address': searchPattern },
          { 'farm.availableCrops': searchPattern },
          { 'farm.experiences': searchPattern },
        ]
      }

      const owners = await FarmOwner.find(filters)
        .select('farm.name farm.category farm.description farm.address farm.mapUrl farm.coordinates farm.contactPhone farm.photoUrls farm.availableCrops farm.experiences')
        .sort({ 'farm.name': 1 })
        .limit(100)
        .lean()

      sendJson(response, 200, {
        farms: owners.map(({ _id, farm }) => ({
          id: String(_id),
          name: farm.name,
          category: farm.category,
          description: farm.description,
          address: farm.address,
          mapUrl: farm.mapUrl,
          coordinates: farm.coordinates,
          contactPhone: farm.contactPhone,
          photos: farm.photoUrls,
          crops: farm.availableCrops,
          experiences: farm.experiences,
        })),
      })
    } catch (error) {
      console.error('Public farm search failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Farm listings are temporarily unavailable.' })
    }
    return
  }

  if (request.method !== 'POST' || pathname !== '/api/owners/register') {
    sendJson(response, 404, { error: 'Endpoint not found.' })
    return
  }

  if (mongoose.connection.readyState !== 1) {
    sendJson(response, 503, { error: 'Registration is temporarily unavailable because the database is disconnected. Check the API database connection and try again.' })
    return
  }

  if (rateLimited(request)) {
    sendJson(response, 429, { error: 'Too many registration attempts. Please try again in 10 minutes.' })
    return
  }

  if (!request.headers['content-type']?.includes('application/json')) {
    sendJson(response, 415, { error: 'Content-Type must be application/json.' })
    return
  }

  try {
    const input = await readJson(request)
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      sendJson(response, 400, { error: 'Provide registration details.' })
      return
    }

    const validated = validateOwner(input)
    if ('error' in validated) {
      sendJson(response, 400, { error: validated.error })
      return
    }

    const salt = randomBytes(16)
    const passwordHash = await scrypt(validated.password, salt, 64)
    const owner = await FarmOwner.create({
      ownerName: validated.ownerName,
      email: validated.email,
      phone: validated.phone,
      passwordHash: passwordHash.toString('hex'),
      passwordSalt: salt.toString('hex'),
      farm: {
        name: validated.farmName,
        category: validated.farmCategory,
        description: validated.farmDescription,
        address: validated.farmAddress,
        mapUrl: validated.mapUrl,
        startingPrice: validated.startingPrice,
        coordinates: validated.coordinates,
        contactPhone: validated.contactPhone,
        photoUrls: validated.photoUrls,
        availableCrops: validated.availableCrops,
        experiences: validated.experiences,
      },
      termsAcceptedAt: new Date(),
    })

    sendJson(response, 201, {
      message: 'Registration received. ROOTQ will review your farm details.',
      owner: { id: owner.id, name: owner.ownerName, email: owner.email, farmName: owner.farm.name, status: owner.status },
    })
  } catch (error) {
    if (error?.code === 11000) {
      sendJson(response, 409, { error: 'An account with this email already exists.' })
      return
    }
    if (error?.status === 400 || error?.status === 413) {
      sendJson(response, error.status, { error: error.message })
      return
    }
    console.error('Farm owner registration failed:', error instanceof Error ? error.name : 'Unknown error')
    sendJson(response, 500, { error: 'Registration could not be completed. Please try again later.' })
  }
}

async function start() {
  server.listen(port, process.env.API_HOST ?? '127.0.0.1', () => {
    console.log(`ROOTQ API listening on http://${process.env.API_HOST ?? '127.0.0.1'}:${port}`)
  })

  if (!databaseUri) {
    console.error('MONGODB_URI is required in .env.local or the environment. The API will remain available, but database routes will return 503.')
    return
  }

  let connecting = false
  const connectDatabase = async () => {
    if (connecting || mongoose.connection.readyState === 1) return
    connecting = true
    try {
      await mongoose.connect(databaseUri, {
        dbName: process.env.MONGODB_DB || 'farmvisit',
        serverSelectionTimeoutMS: 10_000,
      })
      console.log('ROOTQ API connected to MongoDB.')
    } catch (error) {
      console.error('ROOTQ API could not connect to MongoDB; retrying in 5 seconds:', error instanceof Error ? error.name : 'Unknown error')
      const retry = setTimeout(() => void connectDatabase(), 5_000)
      retry.unref()
    } finally {
      connecting = false
    }
  }

  void connectDatabase()
}

start().catch((error) => {
  console.error('ROOTQ API startup failed:', error instanceof Error ? error.message : 'Unknown error')
  process.exitCode = 1
})
