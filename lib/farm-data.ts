import { Types } from 'mongoose'
import Farm from '@/lib/models/Farm'
import FarmOwner from '@/lib/models/FarmOwner'
import PricingRule from '@/lib/models/PricingRule'
import type { FarmRecord } from '@/lib/models/Farm'
import type { PricingRuleRecord } from '@/lib/models/PricingRule'

export const realFarmFilter = { isDemoData: { $ne: true } }

export type PublicFarmCard = {
  id: string
  slug: string
  name: string
  category: string | null
  description: string
  address: string
  mapUrl: string
  startingPrice: number | null
  ratingAvg: number
  photos: string[]
  crops: string[]
  experiences: string[]
}

export type PublicFarmDetail = {
  id: string
  slug: string
  name: string
  description: string
  crops: string[]
  experiences: string[]
  location: FarmRecord['location']
  whatsappNumber: string | null
  upiId: string | null
  openDays: number[]
  visitingHours: FarmRecord['visitingHours']
  minimumLeadHours: number
  rules: string[]
  ratingAvg: number
  images: {
    id: string
    thumbnailId: string
    altText: string
    blurDataUrl: string
    width: number
    height: number
  }[]
  pricing: {
    visitorType: 'adult' | 'child'
    basePrice: number
    weekendMultiplier: number
    seasonalRules: PricingRuleRecord['seasonalRules']
    addOns: PricingRuleRecord['addOns']
  }[]
}

export async function syncApprovedLegacyFarms() {
  const owners = await FarmOwner.find({ status: 'active' })
    .select('_id farm')
    .lean<Array<{ _id: Types.ObjectId; farm: { name: string; category: string; description: string; address: string; mapUrl: string; startingPrice?: number; availableCrops?: string[]; experiences?: string[]; coordinates?: { latitude?: number; longitude?: number }; contactPhone?: string } }>>()

  for (const owner of owners) {
    const suffix = String(owner._id).slice(-8)
    const slugBase = owner.farm.name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) || 'kanthalloor-farm'
    const farm = await Farm.findOneAndUpdate(
      { ownerId: owner._id },
      { $setOnInsert: {
        tenantId: owner._id,
        ownerId: owner._id,
        slug: `${slugBase}-${suffix}`,
        name: owner.farm.name,
        description: owner.farm.description,
        crops: owner.farm.availableCrops ?? [],
        experiences: owner.farm.experiences ?? [],
        location: {
          address: owner.farm.address,
          mapUrl: owner.farm.mapUrl,
          lat: owner.farm.coordinates?.latitude,
          lng: owner.farm.coordinates?.longitude,
        },
        whatsappNumber: owner.farm.contactPhone,
        openDays: [],
        visitingHours: [],
        images: [],
        ratingAvg: 0,
        status: 'approved',
        isDemoData: false,
        minimumLeadHours: 4,
        rules: [],
      } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean()

    if (typeof owner.farm.startingPrice === 'number') {
      await PricingRule.updateOne(
        { farmId: farm._id, visitorType: 'adult' },
        { $setOnInsert: { farmId: farm._id, visitorType: 'adult', basePrice: owner.farm.startingPrice, weekendMultiplier: 1, seasonalRules: [], addOns: [], active: true } },
        { upsert: true },
      )
    }
  }
}

export function publicFarmCard(farm: FarmRecord & { _id: Types.ObjectId }, startingPrice: number | null): PublicFarmCard {
  return {
    id: String(farm._id),
    slug: farm.slug,
    name: farm.name,
    category: farm.experiences[0] ?? farm.crops[0] ?? null,
    description: farm.description,
    address: farm.location.address,
    mapUrl: farm.location.mapUrl ?? '',
    startingPrice,
    ratingAvg: farm.ratingAvg,
    photos: farm.images.map((image) => `/api/images/${image.thumbnailId}`),
    crops: farm.crops,
    experiences: farm.experiences,
  }
}

export async function getPublicFarmDetail(slug: string): Promise<PublicFarmDetail | null> {
  await syncApprovedLegacyFarms()
  const farm = await Farm.findOne({
    ...realFarmFilter,
    slug,
    status: 'approved',
    'location.address': /kanthalloor/i,
  }).lean<(FarmRecord & { _id: Types.ObjectId }) | null>()
  if (!farm) return null

  const pricing = await PricingRule.find({ farmId: farm._id, active: true })
    .select('visitorType basePrice weekendMultiplier seasonalRules addOns')
    .lean<PricingRuleRecord[]>()

  return {
    id: String(farm._id),
    slug: farm.slug,
    name: farm.name,
    description: farm.description,
    crops: farm.crops,
    experiences: farm.experiences,
    location: farm.location,
    whatsappNumber: farm.whatsappNumber ?? null,
    upiId: farm.upiId ?? null,
    openDays: farm.openDays,
    visitingHours: farm.visitingHours,
    minimumLeadHours: farm.minimumLeadHours,
    rules: farm.rules,
    ratingAvg: farm.ratingAvg,
    images: farm.images.map((image) => ({
      id: String(image.fileId),
      thumbnailId: String(image.thumbnailId),
      altText: image.altText,
      blurDataUrl: image.blurDataUrl,
      width: image.width,
      height: image.height,
    })),
    pricing: pricing.map((rule) => ({
      visitorType: rule.visitorType,
      basePrice: rule.basePrice,
      weekendMultiplier: rule.weekendMultiplier,
      seasonalRules: rule.seasonalRules,
      addOns: rule.addOns.filter((addOn) => addOn.active),
    })),
  }
}
