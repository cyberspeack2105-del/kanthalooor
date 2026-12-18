import mongoose, { Schema, Types, type Model } from 'mongoose'

export type FarmOrderStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'fulfilled' | 'cancelled'
export type FarmOrderPaymentStatus = 'awaiting_transfer' | 'verified' | 'rejected'

export interface FarmOrderRecord {
  checkoutId: string
  orderId: string
  idempotencyKey: string
  requestHash: string
  farmId: Types.ObjectId
  ownerId: Types.ObjectId
  tenantId: Types.ObjectId
  items: {
    productId: Types.ObjectId
    name: string
    category: string
    unit: string
    quantity: number
    unitPricePaise: number
    lineTotalPaise: number
    imageUrl?: string
  }[]
  customer: { name: string; phone: string; notes?: string }
  currency: 'INR'
  subtotalPaise: number
  status: FarmOrderStatus
  paymentStatus: FarmOrderPaymentStatus
  stockReleased: boolean
  createdAt?: Date
  updatedAt?: Date
}

const farmOrderSchema = new Schema<FarmOrderRecord>({
  checkoutId: { type: String, required: true, index: true, maxlength: 40 },
  orderId: { type: String, required: true, unique: true, index: true, maxlength: 32 },
  idempotencyKey: { type: String, required: true, maxlength: 80 },
  requestHash: { type: String, required: true, select: false, maxlength: 64 },
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  ownerId: { type: Schema.Types.ObjectId, required: true, index: true },
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  items: [{
    productId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, maxlength: 100 },
    category: { type: String, required: true, maxlength: 60 },
    unit: { type: String, required: true, maxlength: 30 },
    quantity: { type: Number, required: true, min: 1, max: 1000 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, maxlength: 100 },
  }],
  customer: {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 14 },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  currency: { type: String, enum: ['INR'], required: true, default: 'INR' },
  subtotalPaise: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['new', 'accepted', 'preparing', 'ready', 'fulfilled', 'cancelled'], required: true, index: true },
  paymentStatus: { type: String, enum: ['awaiting_transfer', 'verified', 'rejected'], required: true, index: true },
  stockReleased: { type: Boolean, required: true, default: false },
}, { timestamps: true, collection: 'farm_orders', strict: 'throw' })

farmOrderSchema.index({ checkoutId: 1, farmId: 1 }, { unique: true })
farmOrderSchema.index({ idempotencyKey: 1, farmId: 1 }, { unique: true })
farmOrderSchema.index({ ownerId: 1, createdAt: -1 })

const FarmOrder = (mongoose.models.FarmOrder as Model<FarmOrderRecord> | undefined)
  ?? mongoose.model<FarmOrderRecord>('FarmOrder', farmOrderSchema)

export default FarmOrder
