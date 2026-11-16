import mongoose, { Schema, type Model } from 'mongoose'

interface RateLimitRecord {
  key: string
  count: number
  expiresAt: Date
}

const rateLimitSchema = new Schema<RateLimitRecord>({
  key: { type: String, required: true, unique: true },
  count: { type: Number, required: true, default: 0 },
  expiresAt: { type: Date, required: true },
}, { collection: 'rate_limits', strict: 'throw' })

rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

const RateLimit = (mongoose.models.RateLimit as Model<RateLimitRecord> | undefined)
  ?? mongoose.model<RateLimitRecord>('RateLimit', rateLimitSchema)

export default RateLimit
