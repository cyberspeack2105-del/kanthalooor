const galleryCategories = new Set([
  'Farm',
  'Strawberry',
  'Other Berries',
  'Farm Activities',
  'Visitors',
  'Landscape',
])

function text(value, maximum, optional = false) {
  if (typeof value !== 'string') return optional ? '' : null
  const cleaned = value.trim()
  return cleaned.length <= maximum ? cleaned : null
}

function stringList(value, maximumCount, maximumLength) {
  if (!Array.isArray(value) || value.length > maximumCount) return null
  const result = []
  for (const item of value) {
    const cleaned = text(item, maximumLength)
    if (cleaned === null || cleaned.length === 0) return null
    result.push(cleaned)
  }
  return [...new Set(result)]
}

function safeUrl(value, { image = false } = {}) {
  if (typeof value !== 'string' || value.length > 2048) return false
  if (image && /^\/api\/images\/[a-f\d]{24}$/i.test(value)) return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && (!image || ['youtube.com', 'www.youtube.com', 'youtu.be', 'vimeo.com', 'www.vimeo.com'].includes(url.hostname))
  } catch {
    return false
  }
}

function safeVideoUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && ['youtube.com', 'www.youtube.com', 'youtu.be', 'vimeo.com', 'www.vimeo.com'].includes(url.hostname)
  } catch {
    return false
  }
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function createEmptyWebsiteContent({ tenantId, farmId }) {
  return {
    tenantId,
    farmId,
    homepage: { heroTitle: '', heroSubtitle: '', introduction: '', seasonalHighlights: [], whyVisit: [] },
    about: { history: '', farmingPractices: [], highlights: [], ownerName: '', ownerInformation: '', ownerApproved: false },
    farmDetails: { area: '', berryVarieties: [], cultivationDetails: '' },
    contact: { email: '', phone: '', whatsapp: '', mapUrl: '', businessHours: '' },
    gallery: [],
    activities: [],
    seasons: [],
    facilities: [],
  }
}

export function validateWebsiteContent(input, { tenantId, farmId, allowedImageUrls = [] }) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Website content must be an object.' }
  const homepage = input.homepage ?? {}
  const about = input.about ?? {}
  const farmDetails = input.farmDetails ?? {}
  const contact = input.contact ?? {}
  if ([homepage, about, farmDetails, contact].some((section) => !section || typeof section !== 'object' || Array.isArray(section))) {
    return { error: 'Website content sections must be valid objects.' }
  }
  if (typeof about.ownerApproved !== 'boolean') return { error: 'Owner information approval must be selected.' }

  const strings = {
    heroTitle: text(homepage.heroTitle, 120, true),
    heroSubtitle: text(homepage.heroSubtitle, 300, true),
    introduction: text(homepage.introduction, 2000, true),
    history: text(about.history, 4000, true),
    ownerName: text(about.ownerName, 100, true),
    ownerInformation: text(about.ownerInformation, 1000, true),
    area: text(farmDetails.area, 100, true),
    cultivationDetails: text(farmDetails.cultivationDetails, 3000, true),
    email: text(contact.email, 254, true),
    phone: text(contact.phone, 20, true),
    whatsapp: text(contact.whatsapp, 20, true),
    mapUrl: text(contact.mapUrl, 2048, true),
    businessHours: text(contact.businessHours, 1000, true),
  }
  if (Object.values(strings).some((value) => value === null)) return { error: 'One or more website text fields exceed their length limit.' }
  if (strings.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strings.email)) return { error: 'Enter a valid contact email address.' }
  if (strings.mapUrl && !safeUrl(strings.mapUrl)) return { error: 'The map link must use HTTPS.' }

  const seasonalHighlights = stringList(homepage.seasonalHighlights ?? [], 12, 240)
  const whyVisit = stringList(homepage.whyVisit ?? [], 12, 240)
  const farmingPractices = stringList(about.farmingPractices ?? [], 20, 300)
  const highlights = stringList(about.highlights ?? [], 20, 240)
  const berryVarieties = stringList(farmDetails.berryVarieties ?? [], 30, 100)
  if ([seasonalHighlights, whyVisit, farmingPractices, highlights, berryVarieties].some((list) => list === null)) {
    return { error: 'A website list contains invalid or too many items.' }
  }

  if (!Array.isArray(input.gallery) || input.gallery.length > 100) return { error: 'Gallery can contain at most 100 items.' }
  const gallery = []
  for (const item of input.gallery) {
    const id = text(item?.id, 64)
    const category = text(item?.category, 40)
    const url = text(item?.url, 2048)
    const altText = text(item?.altText, 240)
    const caption = text(item?.caption ?? '', 500, true)
    if (!id || !category || !galleryCategories.has(category) || !url || !altText || altText.length < 3 || caption === null) return { error: 'A gallery item has invalid details.' }
    if (!['image', 'video'].includes(item.kind)) return { error: 'Gallery media type must be image or video.' }
    if (item.kind === 'image' && (!safeUrl(url, { image: true }) || !allowedImageUrls.includes(url))) return { error: 'Gallery images must belong to this farm.' }
    if (item.kind === 'video' && !safeVideoUrl(url)) return { error: 'Video links must use HTTPS from YouTube or Vimeo.' }
    if (typeof item.published !== 'boolean') return { error: 'Gallery visibility must be selected.' }
    gallery.push({
      id,
      kind: item.kind,
      category,
      url,
      altText,
      caption,
      published: item.published,
      position: Number.isInteger(item.position) ? Math.max(0, Math.min(10000, item.position)) : gallery.length,
    })
  }
  if (new Set(gallery.map((item) => item.id)).size !== gallery.length) return { error: 'Gallery item identifiers must be unique.' }

  if (!Array.isArray(input.activities) || input.activities.length > 50) return { error: 'At most 50 activities are allowed.' }
  const activities = []
  for (const item of input.activities) {
    const id = text(item?.id, 64)
    const name = text(item?.name, 120)
    const description = text(item?.description, 2000)
    const availability = text(item?.availability ?? '', 300, true)
    const imageUrls = stringList(item?.imageUrls ?? [], 8, 2048)
    const durationMinutes = item?.durationMinutes === '' || item?.durationMinutes == null ? undefined : Number(item.durationMinutes)
    const pricePaise = item?.pricePaise === '' || item?.pricePaise == null ? undefined : Number(item.pricePaise)
    if (!id || !name || !description || !availability || !imageUrls || !['draft', 'published'].includes(item.status)) return { error: 'An activity has invalid details.' }
    if (imageUrls.some((url) => !allowedImageUrls.includes(url))) return { error: 'Activity images must belong to this farm.' }
    if (durationMinutes !== undefined && (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440)) return { error: 'Activity duration must be from 1 to 1440 minutes.' }
    if (pricePaise !== undefined && (!Number.isInteger(pricePaise) || pricePaise < 0 || pricePaise > 100000000)) return { error: 'Activity price must be a non-negative whole number of paise.' }
    activities.push({ id, name, description, imageUrls, durationMinutes, pricePaise, availability, status: item.status })
  }
  if (new Set(activities.map((item) => item.id)).size !== activities.length) return { error: 'Activity identifiers must be unique.' }

  if (!Array.isArray(input.seasons) || input.seasons.length > 40) return { error: 'At most 40 seasons are allowed.' }
  const seasons = []
  for (const item of input.seasons) {
    const id = text(item?.id, 64)
    const name = text(item?.name, 120)
    const startDate = text(item?.startDate ?? '', 10, true)
    const endDate = text(item?.endDate ?? '', 10, true)
    const productNames = stringList(item?.productNames ?? [], 30, 100)
    const imageUrl = text(item?.imageUrl ?? '', 2048, true)
    const announcement = text(item?.announcement ?? '', 1000, true)
    if (!id || !name || !startDate || !endDate || !productNames || imageUrl === null || announcement === null || !['upcoming', 'available', 'ended'].includes(item.availability) || typeof item.published !== 'boolean') return { error: 'A season has invalid details.' }
    if (startDate && !isValidDate(startDate)) return { error: 'Season start date must be a real date in YYYY-MM-DD format.' }
    if (endDate && !isValidDate(endDate)) return { error: 'Season end date must be a real date in YYYY-MM-DD format.' }
    if (startDate && endDate && startDate > endDate) return { error: 'Season end date must be on or after its start date.' }
    if (imageUrl && !allowedImageUrls.includes(imageUrl)) return { error: 'Season images must belong to this farm.' }
    seasons.push({ id, name, startDate, endDate, productNames, imageUrl, availability: item.availability, announcement, published: item.published })
  }
  if (new Set(seasons.map((item) => item.id)).size !== seasons.length) return { error: 'Season identifiers must be unique.' }

  if (!Array.isArray(input.facilities) || input.facilities.length > 40) return { error: 'At most 40 facilities are allowed.' }
  const facilities = []
  for (const item of input.facilities) {
    const id = text(item?.id, 64)
    const name = text(item?.name, 100)
    const description = text(item?.description ?? '', 500, true)
    if (!id || !name || !description || typeof item.enabled !== 'boolean') return { error: 'A facility has invalid details.' }
    facilities.push({ id, name, description, enabled: item.enabled })
  }
  if (new Set(facilities.map((item) => item.id)).size !== facilities.length) return { error: 'Facility identifiers must be unique.' }

  return {
    value: {
      tenantId,
      farmId,
      homepage: {
        heroTitle: strings.heroTitle,
        heroSubtitle: strings.heroSubtitle,
        introduction: strings.introduction,
        seasonalHighlights,
        whyVisit,
      },
      about: { history: strings.history, farmingPractices, highlights, ownerName: strings.ownerName, ownerInformation: strings.ownerInformation, ownerApproved: about.ownerApproved === true },
      farmDetails: { area: strings.area, berryVarieties, cultivationDetails: strings.cultivationDetails },
      contact: { email: strings.email.toLowerCase(), phone: strings.phone, whatsapp: strings.whatsapp, mapUrl: strings.mapUrl, businessHours: strings.businessHours },
      gallery,
      activities,
      seasons,
      facilities,
    },
  }
}

export function validateContactEnquiry(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Contact details are invalid.' }
  const name = text(input.name, 100)
  const email = text(input.email, 254)
  const phone = text(input.phone ?? '', 20, true)
  const message = text(input.message, 2000)
  if (!name || name.length < 2) return { error: 'Enter your name.' }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' }
  if (phone && !/^[+0-9\s()-]{8,20}$/.test(phone)) return { error: 'Enter a valid phone number or leave it blank.' }
  if (!message || message.length < 10) return { error: 'Your message must be at least 10 characters.' }
  return { value: { name, email: email.toLowerCase(), phone, message } }
}

export function unauthorizedWebsiteSection(current, next, permissions) {
  if (current?.about?.ownerApproved !== next?.about?.ownerApproved) return 'ownerApproval'
  const permissionBySection = {
    homepage: 'website-content',
    about: 'website-content',
    farmDetails: 'farm-profile',
    contact: 'website-content',
    gallery: 'gallery',
    activities: 'activities',
    seasons: 'seasons',
    facilities: 'facilities',
  }
  return Object.entries(permissionBySection).find(([section, permission]) =>
    JSON.stringify(current?.[section]) !== JSON.stringify(next?.[section])
    && !permissions.includes(permission))?.[0] ?? null
}
