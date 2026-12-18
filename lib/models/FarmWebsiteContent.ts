import mongoose, { Schema, Types, type Model } from 'mongoose'

export type WebsiteGalleryCategory =
  | 'Farm'
  | 'Strawberry'
  | 'Other Berries'
  | 'Farm Activities'
  | 'Visitors'
  | 'Landscape'

export interface FarmWebsiteContentRecord {
  tenantId: Types.ObjectId
  farmId: Types.ObjectId
  homepage: {
    heroTitle: string
    heroSubtitle: string
    introduction: string
    seasonalHighlights: string[]
    whyVisit: string[]
  }
  about: {
    history: string
    farmingPractices: string[]
    highlights: string[]
    ownerName: string
    ownerInformation: string
    ownerApproved: boolean
  }
  farmDetails: {
    area: string
    berryVarieties: string[]
    cultivationDetails: string
  }
  contact: {
    email: string
    phone: string
    whatsapp: string
    mapUrl: string
    businessHours: string
  }
  gallery: {
    id: string
    kind: 'image' | 'video'
    category: WebsiteGalleryCategory
    url: string
    altText: string
    caption: string
    published: boolean
    position: number
  }[]
  activities: {
    id: string
    name: string
    description: string
    imageUrls: string[]
    durationMinutes?: number
    pricePaise?: number
    availability: string
    status: 'draft' | 'published'
  }[]
  seasons: {
    id: string
    name: string
    startDate: string
    endDate: string
    productNames: string[]
    imageUrl: string
    availability: 'upcoming' | 'available' | 'ended'
    announcement: string
    published: boolean
  }[]
  facilities: {
    id: string
    name: string
    description: string
    enabled: boolean
  }[]
  updatedAt?: Date
}

const websiteSchema = new Schema<FarmWebsiteContentRecord>({
  tenantId: { type: Schema.Types.ObjectId, required: true, index: true },
  farmId: { type: Schema.Types.ObjectId, required: true, unique: true, index: true },
  homepage: {
    heroTitle: { type: String, maxlength: 120, default: '' },
    heroSubtitle: { type: String, maxlength: 300, default: '' },
    introduction: { type: String, maxlength: 2000, default: '' },
    seasonalHighlights: [{ type: String, maxlength: 240 }],
    whyVisit: [{ type: String, maxlength: 240 }],
  },
  about: {
    history: { type: String, maxlength: 4000, default: '' },
    farmingPractices: [{ type: String, maxlength: 300 }],
    highlights: [{ type: String, maxlength: 240 }],
    ownerName: { type: String, maxlength: 100, default: '' },
    ownerInformation: { type: String, maxlength: 1000, default: '' },
    ownerApproved: { type: Boolean, default: false },
  },
  farmDetails: {
    area: { type: String, maxlength: 100, default: '' },
    berryVarieties: [{ type: String, maxlength: 100 }],
    cultivationDetails: { type: String, maxlength: 3000, default: '' },
  },
  contact: {
    email: { type: String, maxlength: 254, default: '' },
    phone: { type: String, maxlength: 20, default: '' },
    whatsapp: { type: String, maxlength: 20, default: '' },
    mapUrl: { type: String, maxlength: 2048, default: '' },
    businessHours: { type: String, maxlength: 1000, default: '' },
  },
  gallery: [{
    id: { type: String, required: true, maxlength: 64 },
    kind: { type: String, enum: ['image', 'video'], required: true },
    category: {
      type: String,
      enum: ['Farm', 'Strawberry', 'Other Berries', 'Farm Activities', 'Visitors', 'Landscape'],
      required: true,
    },
    url: { type: String, required: true, maxlength: 2048 },
    altText: { type: String, required: true, maxlength: 240 },
    caption: { type: String, maxlength: 500, default: '' },
    published: { type: Boolean, default: false },
    position: { type: Number, min: 0, max: 10000, default: 0 },
  }],
  activities: [{
    id: { type: String, required: true, maxlength: 64 },
    name: { type: String, required: true, maxlength: 120 },
    description: { type: String, required: true, maxlength: 2000 },
    imageUrls: [{ type: String, maxlength: 2048 }],
    durationMinutes: { type: Number, min: 1, max: 1440 },
    pricePaise: { type: Number, min: 0, max: 100000000 },
    availability: { type: String, maxlength: 300, default: '' },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  }],
  seasons: [{
    id: { type: String, required: true, maxlength: 64 },
    name: { type: String, required: true, maxlength: 120 },
    startDate: { type: String, maxlength: 10, default: '' },
    endDate: { type: String, maxlength: 10, default: '' },
    productNames: [{ type: String, maxlength: 100 }],
    imageUrl: { type: String, maxlength: 2048, default: '' },
    availability: { type: String, enum: ['upcoming', 'available', 'ended'], default: 'upcoming' },
    announcement: { type: String, maxlength: 1000, default: '' },
    published: { type: Boolean, default: false },
  }],
  facilities: [{
    id: { type: String, required: true, maxlength: 64 },
    name: { type: String, required: true, maxlength: 100 },
    description: { type: String, maxlength: 500, default: '' },
    enabled: { type: Boolean, default: false },
  }],
}, { timestamps: true, collection: 'farm_website_content', strict: 'throw' })

websiteSchema.index({ tenantId: 1, farmId: 1 }, { unique: true })

const FarmWebsiteContent = (mongoose.models.FarmWebsiteContent as Model<FarmWebsiteContentRecord> | undefined)
  ?? mongoose.model<FarmWebsiteContentRecord>('FarmWebsiteContent', websiteSchema)

export default FarmWebsiteContent
