import mongoose, { Schema, Types, type Model } from 'mongoose'

export interface FarmProductImage {
  fileId: Types.ObjectId
  thumbnailId: Types.ObjectId
  altText: string
  width: number
  height: number
}

export interface FarmProductRecord {
  farmId: Types.ObjectId
  ownerId: Types.ObjectId
  tenantId: Types.ObjectId
  name: string
  description: string
  category: string
  price: number
  unit: string
  stock: number
  images: FarmProductImage[]
  status: 'pending_review' | 'approved' | 'rejected'
  createdAt?: Date
  updatedAt?: Date
}

const farmProductSchema = new Schema<FarmProductRecord>({
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  ownerId: { type: Schema.Types.ObjectId, required: true, index: true },
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  price: { type: Number, required: true, min: 0, max: 1_000_000 },
  unit: { type: String, required: true, trim: true, maxlength: 30 },
  stock: { type: Number, required: true, min: 0, max: 1_000_000 },
  images: [{
    fileId: { type: Schema.Types.ObjectId, required: true },
    thumbnailId: { type: Schema.Types.ObjectId, required: true },
    altText: { type: String, required: true, trim: true, maxlength: 240 },
    width: { type: Number, required: true, min: 1, max: 1600 },
    height: { type: Number, required: true, min: 1, max: 1600 },
  }],
  status: { type: String, enum: ['pending_review', 'approved', 'rejected'], required: true, index: true },
}, { timestamps: true, collection: 'farm_products', strict: 'throw' })

farmProductSchema.index({ status: 1, stock: 1, category: 1, updatedAt: -1 })
farmProductSchema.index({ farmId: 1, ownerId: 1, updatedAt: -1 })

const FarmProduct = (mongoose.models.FarmProduct as Model<FarmProductRecord> | undefined)
  ?? mongoose.model<FarmProductRecord>('FarmProduct', farmProductSchema)

export default FarmProduct
