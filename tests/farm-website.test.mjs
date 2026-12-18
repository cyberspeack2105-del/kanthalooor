import test from 'node:test'
import assert from 'node:assert/strict'
import { createEmptyWebsiteContent, unauthorizedWebsiteSection, validateContactEnquiry, validateWebsiteContent } from '../lib/farm-website.mjs'

const farmImage = '/api/images/0123456789abcdef01234567'
const context = { tenantId: '0123456789abcdef01234567', farmId: 'abcdef0123456789abcdef01', allowedImageUrls: [farmImage] }

test('website content validates farm-owned gallery media and normalizes section records', () => {
  const content = createEmptyWebsiteContent(context)
  content.homepage.heroTitle = 'Kanthalloor Berries'
  content.gallery.push({
    id: 'gallery-1',
    kind: 'image',
    category: 'Strawberry',
    url: farmImage,
    altText: 'Strawberry plants',
    caption: '',
    published: true,
    position: 0,
  })
  const result = validateWebsiteContent(content, context)
  assert.equal(result.value?.homepage.heroTitle, 'Kanthalloor Berries')
  assert.equal(result.value?.gallery[0].url, farmImage)
  assert.match(validateWebsiteContent({
    ...content,
    gallery: [{ ...content.gallery[0], url: 'https://unrelated.example/photo.jpg' }],
  }, context).error, /belong to this farm/)
})

test('website content rejects invalid video hosts, dates and excessive list values', () => {
  const content = createEmptyWebsiteContent(context)
  content.gallery.push({
    id: 'video-1',
    kind: 'video',
    category: 'Farm',
    url: 'https://untrusted.example/video',
    altText: 'Farm video',
    caption: '',
    published: false,
    position: 0,
  })
  assert.match(validateWebsiteContent(content, context).error, /YouTube or Vimeo/)

  const validSeason = {
    id: 'season-1',
    name: 'Berry season',
    startDate: '2026-12-10',
    endDate: '2026-11-10',
    productNames: [],
    imageUrl: '',
    availability: 'upcoming',
    announcement: '',
    published: false,
  }
  assert.match(validateWebsiteContent({ ...createEmptyWebsiteContent(context), seasons: [validSeason] }, context).error, /on or after/)
  assert.match(validateWebsiteContent({
    ...createEmptyWebsiteContent(context),
    seasons: [{ ...validSeason, startDate: '2026-02-30', endDate: '2026-03-01' }],
  }, context).error, /real date/)
})

test('contact enquiry validation requires a real name, email and useful message', () => {
  assert.equal(validateContactEnquiry({
    name: 'A Visitor',
    email: 'visitor@example.com',
    phone: '',
    message: 'Please share visit availability.',
  }).value.email, 'visitor@example.com')
  assert.match(validateContactEnquiry({
    name: 'A Visitor',
    email: 'invalid',
    message: 'Short',
  }).error, /email/)
})

test('manager permissions limit website edits and reserve owner approval', () => {
  const current = createEmptyWebsiteContent(context)
  const next = structuredClone(current)
  next.gallery.push({ id: 'item', kind: 'video', category: 'Farm', url: 'https://youtu.be/example', altText: 'Farm video', caption: '', published: false, position: 0 })
  assert.equal(unauthorizedWebsiteSection(current, next, ['gallery']), null)
  next.activities.push({ id: 'activity', name: 'Activity', description: 'Configured activity', imageUrls: [], availability: 'Scheduled', status: 'draft' })
  assert.equal(unauthorizedWebsiteSection(current, next, ['gallery']), 'activities')
  next.about.ownerApproved = true
  assert.equal(unauthorizedWebsiteSection(current, next, ['website-content', 'activities', 'gallery']), 'ownerApproval')
})
