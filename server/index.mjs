import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import { GridFSBucket, ObjectId } from 'mongodb'
import sharp from 'sharp'
import dotenv from 'dotenv'
import { bookingQrTokenFromScannedValue } from '../lib/qr-token.mjs'
import { validateFarmProduct, validateFarmProfile } from '../lib/farm-management.mjs'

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
const checkInAttempts = new Map()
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

async function readJson(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 16_384) throw Object.assign(new Error('Request is too large.'), { status: 413 })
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

function ownerSession(request) {
  return getSession(request, 'rootq_owner_session', ownerSessions)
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

const server = createServer(async (request, response) => {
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
      if (error?.status === 400 || error?.status === 413) {
        sendJson(response, error.status, { error: error.message })
        return
      }
      console.error('Farm visitor QR check-in failed:', error instanceof Error ? error.name : 'Unknown error')
      sendJson(response, 503, { error: 'Ticket verification could not be completed. Please try again.' })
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
      const expiresAt = Date.now() + 8 * 60 * 60_000
      ownerSessions.set(token, { ownerId: String(owner._id), expiresAt })
      setOwnerSessionCookie(response, token, 8 * 60 * 60)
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
      const db = mongoose.connection.db
      const [owners, farms, bookings, daily, products, collectionNames] = await Promise.all([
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
        db.listCollections({}, { nameOnly: true }).toArray(),
      ])
      const collectionSet = new Set(collectionNames.map((collection) => collection.name))
      const ownerCounts = Object.fromEntries(owners.map((item) => [item._id, item.count]))
      const farmCounts = Object.fromEntries(farms.map((item) => [item._id, item.count]))
      const booking = bookings[0] ?? { total: 0, confirmed: 0, checkedIn: 0, cancelled: 0, visitors: 0, bookedValue: 0, paidValue: 0, dueValue: 0 }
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
          collection.countDocuments({ status: 'active' }),
        ])
        subscriptions = { configured: true, collection: subscriptionCollection, total, active }
      }
      const storageNames = ['farm_owners', 'farms', 'bookings', 'farm_products', 'pricing_rules', 'slots', 'farmImages.files', 'farmImages.chunks']
      const storage = await Promise.all(storageNames.map(async (name) => {
        if (!collectionSet.has(name)) return { name, documents: 0, configured: false }
        return { name, documents: await db.collection(name).estimatedDocumentCount(), configured: true }
      }))
      sendJson(response, 200, {
        owners: { total: Object.values(ownerCounts).reduce((sum, count) => sum + count, 0), pending: ownerCounts.pending_review ?? 0, active: ownerCounts.active ?? 0, rejected: ownerCounts.rejected ?? 0 },
        farms: { total: Object.values(farmCounts).reduce((sum, count) => sum + count, 0), approved: farmCounts.approved ?? 0, pending: farmCounts.pending ?? 0, suspended: farmCounts.suspended ?? 0 },
        bookings: booking,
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

  if (['GET', 'PUT'].includes(request.method) && pathname === '/api/owners/profile') {
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm profile is unavailable while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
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
            email: owner.email,
            farmId: String(farm._id),
            farmName: farm.name,
            category: owner.farm.category,
            description: farm.description,
            address: farm.location.address,
            mapUrl: farm.location.mapUrl ?? owner.farm.mapUrl,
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
      const now = new Date()
      const ownerResult = await FarmOwner.updateOne({ _id: ownerId, status: 'active' }, {
        $set: {
          ownerName: profile.ownerName,
          phone: profile.phone,
          'farm.name': profile.farmName,
          'farm.category': profile.category,
          'farm.description': profile.description,
          'farm.address': profile.address,
          'farm.mapUrl': profile.mapUrl,
          'farm.contactPhone': profile.phone,
          'farm.availableCrops': profile.crops,
          'farm.experiences': profile.experiences,
        },
      })
      if (ownerResult.matchedCount !== 1) {
        sendJson(response, 409, { error: 'The farm profile changed or is no longer editable. Refresh and try again.' })
        return
      }
      const farmResult = await farmCollection().updateOne({ _id: farm._id, ownerId, status: 'approved' }, {
        $set: {
          name: profile.farmName,
          crops: profile.crops,
          experiences: profile.experiences,
          description: profile.description,
          'location.address': profile.address,
          'location.mapUrl': profile.mapUrl,
          whatsappNumber: profile.phone,
          updatedAt: now,
        },
      })
      if (farmResult.matchedCount !== 1) {
        console.error('Farm profile sync failed after owner profile update.')
        sendJson(response, 503, { error: 'Profile was saved to the owner account but could not be synchronized with the public farm listing. Contact ROOTQ support.' })
        return
      }
      sendJson(response, 200, { saved: true, message: 'Farm profile saved.' })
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
      await productCollection().insertOne(product)
      sendJson(response, 201, { product: {
        id: String(product._id),
        name: product.name,
        description: product.description,
        category: product.category,
        price: product.price,
        unit: product.unit,
        stock: product.stock,
        status: product.status,
      } })
    } catch (error) {
      if (error?.status === 400 || error?.status === 413) {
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
      if (request.method === 'DELETE') {
        const result = await productCollection().deleteOne(query)
        if (result.deletedCount !== 1) {
          sendJson(response, 404, { error: 'Product was not found for this farm.' })
          return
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
    const session = ownerSession(request)
    if (!session) {
      sendJson(response, 401, { error: 'Farmer sign-in is required.' })
      return
    }
    if (mongoose.connection.readyState !== 1) {
      sendJson(response, 503, { error: 'Farm photos cannot be removed while the database is disconnected.' })
      return
    }
    try {
      const ownerId = new ObjectId(session.ownerId)
      const farmId = new ObjectId(imageDeleteMatch[1])
      const imageId = new ObjectId(imageDeleteMatch[2])
      const farm = await farmCollection().findOne({ _id: farmId, ownerId, status: 'approved' })
      if (!farm || !await FarmOwner.exists({ _id: ownerId, status: 'active' })) {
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
    const admin = getAdminSession(request)
    if (!owner && !admin) {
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
})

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
