import { createHmac } from 'node:crypto'
import RateLimit from '@/lib/models/RateLimit'

export function jsonResponse(data: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  })
}

export async function readJson(request: Request, maximumBytes = 64 * 1024) {
  const contentType = request.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new RequestError(415, 'Content-Type must be application/json.')
  }

  const declaredLength = Number(request.headers.get('content-length') ?? 0)
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) throw new RequestError(413, 'Request body is too large.')
  const reader = request.body?.getReader()
  if (!reader) throw new RequestError(400, 'Request body is required.')
  const chunks: Uint8Array[] = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > maximumBytes) {
      await reader.cancel()
      throw new RequestError(413, 'Request body is too large.')
    }
    chunks.push(value)
  }
  const bytes = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)))
  const text = new TextDecoder().decode(bytes)
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new RequestError(400, 'Request body must be valid JSON.')
  }
}

export class RequestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
  }
}

function rateLimitIdentity(request: Request) {
  const vercelIp = request.headers.get('x-vercel-forwarded-for')
  const realIp = request.headers.get('x-real-ip')
  const forwardedIp = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
  return vercelIp?.split(',')[0]?.trim() || realIp || forwardedIp || 'unknown'
}

export async function enforceRateLimit(request: Request, scope: string, maximum: number, windowMs: number) {
  const secret = process.env.RATE_LIMIT_SECRET
  if (!secret) throw new Error('RATE_LIMIT_SECRET is not configured.')

  const now = Date.now()
  const windowStart = Math.floor(now / windowMs) * windowMs
  const key = createHmac('sha256', secret)
    .update(`${scope}:${rateLimitIdentity(request)}:${windowStart}`)
    .digest('hex')

  try {
    await RateLimit.updateOne(
      { key },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs + 60_000) } },
      { upsert: true },
    )
  } catch (error) {
    if (!(error && typeof error === 'object' && 'code' in error && error.code === 11000)) throw error
    await RateLimit.updateOne({ key }, { $inc: { count: 1 } })
  }
  const counter = await RateLimit.findOne({ key }).select('count').lean<{ count: number }>()
  return (counter?.count ?? 0) <= maximum
}

export function getQrSigningSecret() {
  const secret = process.env.BOOKING_QR_SECRET
  if (!secret || secret.length < 32) throw new Error('BOOKING_QR_SECRET must contain at least 32 characters.')
  return secret
}
