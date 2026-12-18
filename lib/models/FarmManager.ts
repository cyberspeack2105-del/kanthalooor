import mongoose, { Schema, Types, type Model } from 'mongoose'

export type FarmManagerPermission = 'farm-profile' | 'website-content' | 'gallery' | 'activities' | 'seasons' | 'facilities'

export interface FarmManagerRecord {
  tenantId: Types.ObjectId
  farmId: Types.ObjectId
  ownerId: Types.ObjectId
  name: string
  email: string
  permissions: FarmManagerPermission[]
  status: 'invited' | 'active' | 'revoked'
  passwordHash?: string
  passwordSalt?: string
  invitationTokenHash?: string
  invitationExpiresAt?: Date
  createdAt?: Date
  updatedAt?: Date
}

const managerSchema = new Schema<FarmManagerRecord>({
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  ownerId: { type: Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  permissions: [{
    type: String,
    enum: ['farm-profile', 'website-content', 'gallery', 'activities', 'seasons', 'facilities'],
  }],
  status: { type: String, enum: ['invited', 'active', 'revoked'], required: true, index: true },
  passwordHash: { type: String, select: false },
  passwordSalt: { type: String, select: false },
  invitationTokenHash: { type: String, select: false },
  invitationExpiresAt: { type: Date, select: false },
}, { timestamps: true, collection: 'farm_managers', strict: 'throw' })

managerSchema.index({ email: 1 }, { unique: true })
managerSchema.index({ tenantId: 1, status: 1 })

const FarmManager = (mongoose.models.FarmManager as Model<FarmManagerRecord> | undefined)
  ?? mongoose.model<FarmManagerRecord>('FarmManager', managerSchema)

export default FarmManager
