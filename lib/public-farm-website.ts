import { Types } from 'mongoose'
import ContactEnquiry from '@/lib/models/ContactEnquiry'
import Farm from '@/lib/models/Farm'
import FarmProduct from '@/lib/models/FarmProduct'
import FarmReview from '@/lib/models/FarmReview'
import FarmWebsiteContent from '@/lib/models/FarmWebsiteContent'
import { connectToDatabase } from '@/lib/mongodb'
import { realFarmFilter } from '@/lib/farm-data'
import type { FarmWebsiteContentRecord } from '@/lib/models/FarmWebsiteContent'

export async function getPublicFarmWebsite() {
  await connectToDatabase()
  const farmId = process.env.WEBSITE_FARM_ID
  const filter: Record<string, unknown> = {
    ...realFarmFilter,
    status: 'approved',
    'location.address': /kanthalloor/i,
  }
  if (farmId && Types.ObjectId.isValid(farmId)) filter._id = new Types.ObjectId(farmId)
  else filter.name = /kanthalloor berries/i

  const farm = await Farm.findOne(filter).lean()
  if (!farm) return null

  const [content, products, reviews] = await Promise.all([
    FarmWebsiteContent.findOne({ farmId: farm._id, tenantId: farm.tenantId }).lean<FarmWebsiteContentRecord | null>(),
    FarmProduct.find({ farmId: farm._id, tenantId: farm.tenantId, status: 'approved', stock: { $gt: 0 } })
      .select('name description category price unit stock images')
      .sort({ updatedAt: -1 })
      .limit(6)
      .lean(),
    FarmReview.find({
      farmId: farm._id,
      tenantId: farm.tenantId,
      status: 'verified',
      isPublic: true,
    }).select('customerName text rating').sort({ createdAt: -1 }).limit(6).lean(),
  ])

  const gallery = (content?.gallery ?? [])
    .filter((item) => item.published)
    .sort((left, right) => left.position - right.position)
  const fallbackImages = (farm.images ?? []).map((image) => ({
    id: String(image.fileId),
    kind: 'image' as const,
    category: 'Farm' as const,
    url: `/api/images/${String(image.fileId)}`,
    altText: image.altText,
    caption: '',
    published: true,
    position: 0,
  }))

  return {
    farm: {
      id: String(farm._id),
      tenantId: String(farm.tenantId),
      slug: farm.slug,
      name: farm.name,
      description: farm.description,
      area: farm.area ?? '',
      location: farm.location,
      crops: farm.crops ?? [],
      openDays: farm.openDays ?? [],
      visitingHours: farm.visitingHours ?? [],
      images: fallbackImages,
      whatsappNumber: farm.whatsappNumber ?? '',
    },
    content: content ? {
      homepage: content.homepage,
      about: content.about,
      farmDetails: content.farmDetails,
      contact: content.contact,
      gallery: gallery.length ? gallery : fallbackImages,
      activities: (content.activities ?? []).filter((item) => item.status === 'published'),
      seasons: (content.seasons ?? []).filter((item) => item.published),
      facilities: (content.facilities ?? []).filter((item) => item.enabled),
    } : {
      homepage: { heroTitle: '', heroSubtitle: '', introduction: '', seasonalHighlights: [], whyVisit: [] },
      about: { history: '', farmingPractices: [], highlights: [], ownerName: '', ownerInformation: '', ownerApproved: false },
      farmDetails: { area: '', berryVarieties: [], cultivationDetails: '' },
      contact: { email: '', phone: '', whatsapp: '', mapUrl: '', businessHours: '' },
      gallery: fallbackImages,
      activities: [],
      seasons: [],
      facilities: [],
    },
    products: products.map((product) => ({
      id: String(product._id),
      name: product.name,
      description: product.description,
      category: product.category,
      price: product.price,
      unit: product.unit,
      imageUrl: product.images[0] ? `/api/images/${String(product.images[0].thumbnailId)}` : '',
    })),
    reviews: reviews
      .filter((review) => typeof review.text === 'string' && typeof review.customerName === 'string')
      .map((review) => ({
        id: String(review._id),
        customerName: String(review.customerName),
        text: String(review.text),
        rating: Number(review.rating),
      }))
      .filter((review) => Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5),
  }
}

export async function getOwnerFarmWebsite(ownerId: string) {
  await connectToDatabase()
  if (!Types.ObjectId.isValid(ownerId)) return null
  const farm = await Farm.findOne({
    ownerId: new Types.ObjectId(ownerId),
    status: 'approved',
    isDemoData: { $ne: true },
  }).select('_id tenantId').lean()
  if (!farm) return null
  return {
    farmId: String(farm._id),
    tenantId: String(farm.tenantId),
    content: await FarmWebsiteContent.findOne({ farmId: farm._id, tenantId: farm.tenantId })
      .lean<FarmWebsiteContentRecord | null>(),
  }
}

export async function saveContactEnquiry(input: {
  tenantId: string
  farmId: string
  name: string
  email: string
  phone: string
  message: string
}) {
  await connectToDatabase()
  return ContactEnquiry.create({
    ...input,
    tenantId: new Types.ObjectId(input.tenantId),
    farmId: new Types.ObjectId(input.farmId),
  })
}
