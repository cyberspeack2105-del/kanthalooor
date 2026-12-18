import mongoose, { Schema, Types, type Model } from 'mongoose'

export interface FarmReviewRecord {
  tenantId: Types.ObjectId
  farmId: Types.ObjectId
  bookingId: string
  customerName: string
  rating: number
  text: string
  status: 'pending' | 'verified' | 'rejected'
  isPublic: boolean
  verifiedBy?: Types.ObjectId
  verifiedAt?: Date
  createdAt?: Date
}

const reviewSchema = new Schema<FarmReviewRecord>({
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  bookingId: { type: String, required: true, trim: true, maxlength: 40 },
  customerName: { type: String, required: true, trim: true, maxlength: 100 },
  rating: { type: Number, required: true, min: 1, max: 5 },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending', index: true },
  isPublic: { type: Boolean, default: false, index: true },
  verifiedBy: { type: Schema.Types.ObjectId },
  verifiedAt: { type: Date },
}, { timestamps: true, collection: 'farm_reviews', strict: 'throw' })

reviewSchema.index({ farmId: 1, bookingId: 1 }, { unique: true })
reviewSchema.index({ farmId: 1, status: 1, isPublic: 1, createdAt: -1 })

const FarmReview = (mongoose.models.FarmReview as Model<FarmReviewRecord> | undefined)
  ?? mongoose.model<FarmReviewRecord>('FarmReview', reviewSchema)

export default FarmReview
