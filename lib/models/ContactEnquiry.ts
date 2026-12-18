import mongoose, { Schema, Types, type Model } from 'mongoose'

export interface ContactEnquiryRecord {
  tenantId: Types.ObjectId
  farmId: Types.ObjectId
  name: string
  email: string
  phone: string
  message: string
  status: 'new' | 'read' | 'closed'
  createdAt?: Date
}

const enquirySchema = new Schema<ContactEnquiryRecord>({
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 20, default: '' },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['new', 'read', 'closed'], default: 'new', index: true },
}, { timestamps: true, collection: 'farm_contact_enquiries', strict: 'throw' })

enquirySchema.index({ tenantId: 1, createdAt: -1 })

const ContactEnquiry = (mongoose.models.ContactEnquiry as Model<ContactEnquiryRecord> | undefined)
  ?? mongoose.model<ContactEnquiryRecord>('ContactEnquiry', enquirySchema)

export default ContactEnquiry
