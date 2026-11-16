import mongoose, { Schema, Types, type Model } from 'mongoose'

export interface FarmImage {
  fileId: Types.ObjectId
  thumbnailId: Types.ObjectId
  altText: string
  blurDataUrl: string
  width: number
  height: number
}

export interface FarmRecord {
  tenantId: Types.ObjectId
  ownerId: Types.ObjectId
  slug: string
  name: string
  description: string
  crops: string[]
  experiences: string[]
  location: {
    lat?: number
    lng?: number
    address: string
    mapUrl?: string
  }
  whatsappNumber?: string
  upiId?: string
  openDays: number[]
  visitingHours: { startTime: string; endTime: string }[]
  slotDurationMinutes?: number
  slotCapacity?: number
  images: FarmImage[]
  ratingAvg: number
  status: 'pending' | 'approved' | 'suspended'
  isDemoData: boolean
  minimumLeadHours: number
  rules: string[]
  createdAt?: Date
  updatedAt?: Date
}

const farmSchema = new Schema<FarmRecord>({
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  ownerId: { type: Schema.Types.ObjectId, required: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, required: true, trim: true, maxlength: 4000 },
  crops: [{ type: String, trim: true, maxlength: 60 }],
  experiences: [{ type: String, trim: true, maxlength: 120 }],
  location: {
    lat: { type: Number, min: -90, max: 90 },
    lng: { type: Number, min: -180, max: 180 },
    address: { type: String, required: true, trim: true, maxlength: 500 },
    mapUrl: { type: String, trim: true, maxlength: 2048 },
  },
  whatsappNumber: { type: String, trim: true, maxlength: 20 },
  upiId: { type: String, trim: true, maxlength: 120 },
  openDays: [{ type: Number, min: 0, max: 6 }],
  visitingHours: [{
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
  }],
  slotDurationMinutes: { type: Number, min: 15, max: 240 },
  slotCapacity: { type: Number, min: 1, max: 1000 },
  images: [{
    fileId: { type: Schema.Types.ObjectId, required: true },
    thumbnailId: { type: Schema.Types.ObjectId, required: true },
    altText: { type: String, required: true, trim: true, maxlength: 240 },
    blurDataUrl: { type: String, required: true, maxlength: 3000 },
    width: { type: Number, required: true, min: 1, max: 1600 },
    height: { type: Number, required: true, min: 1, max: 1600 },
  }],
  ratingAvg: { type: Number, min: 0, max: 5, default: 0 },
  status: { type: String, enum: ['pending', 'approved', 'suspended'], default: 'pending', index: true },
  isDemoData: { type: Boolean, default: false, index: true },
  minimumLeadHours: { type: Number, min: 0, max: 720, default: 4 },
  rules: [{ type: String, trim: true, maxlength: 500 }],
}, { timestamps: true, collection: 'farms', strict: 'throw' })

farmSchema.index({ tenantId: 1, slug: 1 }, { unique: true })
farmSchema.index({ ownerId: 1 }, { unique: true })
farmSchema.index({ status: 1, slug: 1 })

const Farm = (mongoose.models.Farm as Model<FarmRecord> | undefined)
  ?? mongoose.model<FarmRecord>('Farm', farmSchema)

export default Farm
