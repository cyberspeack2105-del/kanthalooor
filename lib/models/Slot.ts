import mongoose, { Schema, Types, type Model } from 'mongoose'

export interface SlotRecord {
  farmId: Types.ObjectId
  date: string
  startTime: string
  endTime: string
  capacity: number
  booked: number
  active: boolean
}

const slotSchema = new Schema<SlotRecord>({
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
  endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
  capacity: { type: Number, required: true, min: 1, max: 1000 },
  booked: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true, collection: 'slots', strict: 'throw' })

slotSchema.index({ farmId: 1, date: 1, startTime: 1 }, { unique: true })

const Slot = (mongoose.models.Slot as Model<SlotRecord> | undefined)
  ?? mongoose.model<SlotRecord>('Slot', slotSchema)

export default Slot
