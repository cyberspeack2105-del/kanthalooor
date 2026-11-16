import mongoose, { Schema, Types, type Model } from 'mongoose'

export interface BookingRecord {
  bookingId: string
  farmId: Types.ObjectId
  tenantId: Types.ObjectId
  slotId: Types.ObjectId
  date: string
  visitors: { adults: number; children: number }
  addOns: { code: string; name: string; quantity: number; unitPrice: number }[]
  priceBreakdown: {
    adultUnitPrice: number
    childUnitPrice: number
    adultTotal: number
    childTotal: number
    addOnsTotal: number
    total: number
  }
  customer: { name: string; phone: string; email?: string; notes?: string }
  payment: {
    method: 'upi' | 'cash'
    status: 'pending_verification' | 'pay_at_farm' | 'verified' | 'rejected'
    upiTxnId?: string
    screenshotFileId?: Types.ObjectId
  }
  status: 'pending_verification' | 'confirmed' | 'checked_in' | 'cancelled'
  qrToken: string
  checkedInAt?: Date
  idempotencyKey: string
  requestHash: string
  createdAt?: Date
  updatedAt?: Date
}

const bookingSchema = new Schema<BookingRecord>({
  bookingId: { type: String, required: true, unique: true, index: true },
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  slotId: { type: Schema.Types.ObjectId, required: true, index: true },
  date: { type: String, required: true },
  visitors: {
    adults: { type: Number, required: true, min: 0, max: 100 },
    children: { type: Number, required: true, min: 0, max: 100 },
  },
  addOns: [{
    code: { type: String, required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
  }],
  priceBreakdown: {
    adultUnitPrice: { type: Number, required: true },
    childUnitPrice: { type: Number, required: true },
    adultTotal: { type: Number, required: true },
    childTotal: { type: Number, required: true },
    addOnsTotal: { type: Number, required: true },
    total: { type: Number, required: true },
  },
  customer: {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 14 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  payment: {
    method: { type: String, enum: ['upi', 'cash'], required: true },
    status: { type: String, enum: ['pending_verification', 'pay_at_farm', 'verified', 'rejected'], required: true },
    upiTxnId: { type: String, trim: true, maxlength: 100 },
    screenshotFileId: { type: Schema.Types.ObjectId },
  },
  status: { type: String, enum: ['pending_verification', 'confirmed', 'checked_in', 'cancelled'], required: true, index: true },
  qrToken: { type: String, required: true, select: false },
  checkedInAt: { type: Date },
  idempotencyKey: { type: String, required: true, unique: true },
  requestHash: { type: String, required: true, select: false },
}, { timestamps: true, collection: 'bookings', strict: 'throw' })

bookingSchema.index({ farmId: 1, date: 1, status: 1 })
bookingSchema.index({ bookingId: 1, 'customer.phone': 1 })

const Booking = (mongoose.models.Booking as Model<BookingRecord> | undefined)
  ?? mongoose.model<BookingRecord>('Booking', bookingSchema)

export default Booking
