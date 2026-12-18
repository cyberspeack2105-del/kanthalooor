import mongoose, { Schema, type Model } from 'mongoose'

export interface FarmOwnerRecord {
  status: 'pending_review' | 'active' | 'rejected'
  farm: {
    name: string
    category: string
    description: string
    address: string
    mapUrl: string
    startingPrice?: number
    coordinates?: { latitude?: number; longitude?: number }
    village?: string
    district?: string
    state?: string
    pinCode?: string
    area?: string
    contactPhone?: string
    photoUrls: string[]
    availableCrops: string[]
    experiences: string[]
  }
}

const farmSchema = new Schema<FarmOwnerRecord['farm']>({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  address: { type: String, required: true, trim: true, maxlength: 500 },
  mapUrl: { type: String, required: true, trim: true, maxlength: 2048 },
  village: { type: String, trim: true, maxlength: 100, default: '' },
  district: { type: String, trim: true, maxlength: 100, default: '' },
  state: { type: String, trim: true, maxlength: 100, default: '' },
  pinCode: { type: String, trim: true, maxlength: 6, default: '' },
  area: { type: String, trim: true, maxlength: 100, default: '' },
  startingPrice: { type: Number, min: 0, max: 1_000_000 },
  photoUrls: [{ type: String, trim: true, maxlength: 2048 }],
  availableCrops: [{ type: String, trim: true, maxlength: 60 }],
  experiences: [{ type: String, trim: true, maxlength: 120 }],
}, { _id: false })

const farmOwnerSchema = new Schema<FarmOwnerRecord>({
  status: { type: String, enum: ['pending_review', 'active', 'rejected'], required: true },
  farm: { type: farmSchema, required: true },
}, { collection: 'farm_owners', strict: true })

const FarmOwner = (mongoose.models.FarmOwner as Model<FarmOwnerRecord> | undefined)
  ?? mongoose.model<FarmOwnerRecord>('FarmOwner', farmOwnerSchema)

export default FarmOwner
