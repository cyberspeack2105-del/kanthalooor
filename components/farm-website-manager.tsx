'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, Plus, Save, Trash2, Upload } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'
import type { WebsiteGalleryCategory } from '@/lib/models/FarmWebsiteContent'

type WebsiteContent = {
  homepage: { heroTitle: string; heroSubtitle: string; introduction: string; seasonalHighlights: string[]; whyVisit: string[] }
  about: { history: string; farmingPractices: string[]; highlights: string[]; ownerName: string; ownerInformation: string; ownerApproved: boolean }
  farmDetails: { area: string; berryVarieties: string[]; cultivationDetails: string }
  contact: { email: string; phone: string; whatsapp: string; mapUrl: string; businessHours: string }
  gallery: GalleryItem[]
  activities: Activity[]
  seasons: Season[]
  facilities: Facility[]
}

type GalleryItem = {
  id: string
  kind: 'image' | 'video'
  category: WebsiteGalleryCategory
  url: string
  altText: string
  caption: string
  published: boolean
  position: number
}
type Activity = {
  id: string
  name: string
  description: string
  imageUrls: string[]
  durationMinutes?: number
  pricePaise?: number
  availability: string
  status: 'draft' | 'published'
}
type Season = {
  id: string
  name: string
  startDate: string
  endDate: string
  productNames: string[]
  imageUrl: string
  availability: 'upcoming' | 'available' | 'ended'
  announcement: string
  published: boolean
}
type Facility = { id: string; name: string; description: string; enabled: boolean }
type FarmImage = { id: string; url: string; thumbnailUrl: string; altText: string }

const galleryCategories: WebsiteGalleryCategory[] = ['Farm', 'Strawberry', 'Other Berries', 'Farm Activities', 'Visitors', 'Landscape']

const freshId = () => globalThis.crypto.randomUUID()

export function FarmWebsiteManager({ section }: { section: 'website' | 'farm-profile' | 'gallery' | 'activities' | 'seasons' | 'facilities' }) {
  const [content, setContent] = useState<WebsiteContent | null>(null)
  const [images, setImages] = useState<FarmImage[]>([])
  const [farmId, setFarmId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [galleryDraft, setGalleryDraft] = useState<Omit<GalleryItem, 'id' | 'position'>>({
    kind: 'image', category: 'Farm', url: '', altText: '', caption: '', published: false,
  })
  const [activityDraft, setActivityDraft] = useState<Activity>({
    id: '', name: '', description: '', imageUrls: [], availability: '', status: 'draft',
  })
  const [seasonDraft, setSeasonDraft] = useState<Season>({
    id: '', name: '', startDate: '', endDate: '', productNames: [], imageUrl: '', availability: 'upcoming', announcement: '', published: false,
  })
  const [facilityDraft, setFacilityDraft] = useState<Facility>({ id: '', name: '', description: '', enabled: false })

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owners/website-content', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await readApiJson<{ content?: WebsiteContent; farm?: { id: string; images: FarmImage[] }; error?: string }>(response)
        if (!response.ok || !result.content || !result.farm) throw new Error(result.error || 'Farm website content could not be loaded.')
        setContent(result.content)
        setFarmId(result.farm.id)
        setImages(result.farm.images)
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Farm website content could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  async function save() {
    if (!content) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/owners/website-content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(content),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Website content could not be saved.')
      setMessage('Changes saved. Only published content appears on the public website.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Website content could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  function addGalleryItem() {
    if (!content) return
    setContent((current) => current ? ({
      ...current,
      gallery: [...current.gallery, { ...galleryDraft, id: freshId(), position: current.gallery.length }],
    }) : current)
    setGalleryDraft((current) => ({ ...current, url: '', altText: '', caption: '', published: false }))
    setMessage('')
  }

  async function uploadPhoto() {
    if (!selectedFile || !farmId) {
      setError('Choose a farm image to upload.')
      return
    }
    if (selectedFile.size > 5 * 1024 * 1024) {
      setError('Images must be 5 MB or smaller.')
      return
    }
    if (galleryDraft.altText.trim().length < 3) {
      setError('Add descriptive alt text before uploading.')
      return
    }
    setUploading(true)
    setError('')
    try {
      const response = await fetch(`/api/farms/${farmId}/images`, {
        method: 'POST',
        headers: { 'Content-Type': selectedFile.type, 'X-Image-Alt': galleryDraft.altText },
        body: selectedFile,
      })
      const result = await readApiJson<{ image?: { id: string; url: string; thumbnailUrl: string; altText: string }; error?: string }>(response)
      const image = result.image
      if (!response.ok || !image) throw new Error(result.error || 'Image upload failed.')
      setImages((current) => [...current, {
        id: image.id,
        url: image.url,
        thumbnailUrl: image.thumbnailUrl,
        altText: image.altText,
      }])
      setGalleryDraft((current) => ({ ...current, kind: 'image', url: image.url }))
      setSelectedFile(null)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed.')
    } finally {
      setUploading(false)
    }
  }

  function addActivity() {
    if (!content || !activityDraft.name.trim() || !activityDraft.description.trim()) return
    setContent((current) => current ? ({
      ...current,
      activities: [...current.activities, { ...activityDraft, id: freshId() }],
    }) : current)
    setActivityDraft({ id: '', name: '', description: '', imageUrls: [], availability: '', status: 'draft' })
    setMessage('')
  }

  function addSeason() {
    if (!content || !seasonDraft.name.trim()) return
    setContent((current) => current ? ({ ...current, seasons: [...current.seasons, { ...seasonDraft, id: freshId() }] }) : current)
    setSeasonDraft({ id: '', name: '', startDate: '', endDate: '', productNames: [], imageUrl: '', availability: 'upcoming', announcement: '', published: false })
    setMessage('')
  }

  function addFacility() {
    if (!content || !facilityDraft.name.trim()) return
    setContent((current) => current ? ({ ...current, facilities: [...current.facilities, { ...facilityDraft, id: freshId() }] }) : current)
    setFacilityDraft({ id: '', name: '', description: '', enabled: false })
    setMessage('')
  }

  if (loading) return <p className="flex items-center gap-2 rounded-2xl bg-white p-6 text-sm text-ink/60"><LoaderCircle size={16} className="animate-spin" />Loading farm website content…</p>
  if (!content) return <p role="alert" className="rounded-2xl bg-red-50 p-5 text-sm text-red-800">{error || 'Farm website content is unavailable.'}</p>

  return <section className="rounded-3xl border border-forest/10 bg-white p-5 shadow-sm sm:p-8">
    {section === 'website' && <WebsiteFields content={content} setContent={setContent} />}
    {section === 'farm-profile' && <FarmDetailsFields content={content} setContent={setContent} />}
    {section === 'gallery' && <div>
      <SectionTitle title="Gallery items" description="Upload photos to the farm image library, then add video links or edit the category and publication status." />
      <div className="grid gap-4 rounded-2xl bg-[#f7f8f3] p-4 sm:grid-cols-2">
        <Field label="Media type"><select value={galleryDraft.kind} onChange={(event) => setGalleryDraft({ ...galleryDraft, kind: event.target.value as GalleryItem['kind'] })}><option value="image">Farm image</option><option value="video">Video URL</option></select></Field>
        <Field label="Category"><select value={galleryDraft.category} onChange={(event) => setGalleryDraft({ ...galleryDraft, category: event.target.value as WebsiteGalleryCategory })}>{galleryCategories.map((category) => <option key={category}>{category}</option>)}</select></Field>
        {galleryDraft.kind === 'image' ? <Field label="Choose existing image"><select value={galleryDraft.url} onChange={(event) => setGalleryDraft({ ...galleryDraft, url: event.target.value })}><option value="">Select an uploaded farm photo</option>{images.map((image) => <option key={image.id} value={image.url}>{image.altText}</option>)}</select></Field> : <Field label="YouTube or Vimeo URL"><input type="url" value={galleryDraft.url} onChange={(event) => setGalleryDraft({ ...galleryDraft, url: event.target.value })} placeholder="https://…" /></Field>}
        <Field label="Alt text / title"><input value={galleryDraft.altText} maxLength={240} onChange={(event) => setGalleryDraft({ ...galleryDraft, altText: event.target.value })} /></Field>
        <Field label="Caption"><input value={galleryDraft.caption} maxLength={500} onChange={(event) => setGalleryDraft({ ...galleryDraft, caption: event.target.value })} /></Field>
        {galleryDraft.kind === 'image' && <div className="sm:col-span-2"><Field label="Upload a new JPEG, PNG or WebP (5 MB max)"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} /></Field><button type="button" onClick={() => void uploadPhoto()} disabled={uploading || !selectedFile} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full border border-forest/15 px-4 text-sm font-semibold text-forest disabled:opacity-50">{uploading ? <LoaderCircle size={15} className="animate-spin" /> : <Upload size={15} />}Upload to farm library</button></div>}
        <label className="flex items-center gap-2 text-sm text-forest"><input type="checkbox" checked={galleryDraft.published} onChange={(event) => setGalleryDraft({ ...galleryDraft, published: event.target.checked })} />Publish this gallery item</label>
        <button type="button" onClick={addGalleryItem} disabled={!galleryDraft.url || galleryDraft.altText.trim().length < 3} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />Add gallery item</button>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">{content.gallery.map((item) => <article key={item.id} className="grid gap-3 rounded-2xl border border-forest/10 p-4 sm:grid-cols-[100px_1fr]">
        {item.kind === 'image' ? <img src={item.url} alt={item.altText} className="aspect-square w-full rounded-xl object-cover" /> : <div className="grid aspect-square place-items-center rounded-xl bg-forest text-xs font-semibold text-white">Video</div>}
        <div className="grid gap-2">
          <input aria-label="Gallery title" value={item.altText} maxLength={240} onChange={(event) => patchGallery(item.id, { altText: event.target.value })} />
          <select aria-label="Gallery category" value={item.category} onChange={(event) => patchGallery(item.id, { category: event.target.value as WebsiteGalleryCategory })}>{galleryCategories.map((category) => <option key={category}>{category}</option>)}</select>
          <input aria-label="Gallery caption" value={item.caption} maxLength={500} onChange={(event) => patchGallery(item.id, { caption: event.target.value })} />
          <div className="flex items-center justify-between"><label className="flex items-center gap-2 text-xs text-ink/65"><input type="checkbox" checked={item.published} onChange={(event) => patchGallery(item.id, { published: event.target.checked })} />Published</label><button type="button" onClick={() => removeItem('gallery', item.id)} aria-label="Delete gallery item" className="grid size-9 place-items-center rounded-lg text-red-700 hover:bg-red-50"><Trash2 size={16} /></button></div>
        </div>
      </article>)}</div>
    </div>}
    {section === 'activities' && <div>
      <SectionTitle title="Experiences and activities" description="Only activities marked Published appear on the public website. Do not list activities the farm does not offer." />
      <div className="grid gap-4 rounded-2xl bg-[#f7f8f3] p-4 sm:grid-cols-2">
        <Field label="Activity name"><input value={activityDraft.name} maxLength={120} onChange={(event) => setActivityDraft({ ...activityDraft, name: event.target.value })} /></Field>
        <Field label="Availability"><input value={activityDraft.availability} maxLength={300} onChange={(event) => setActivityDraft({ ...activityDraft, availability: event.target.value })} placeholder="Set by farm" /></Field>
        <Field label="Duration in minutes (optional)"><input type="number" min="1" max="1440" value={activityDraft.durationMinutes ?? ''} onChange={(event) => setActivityDraft({ ...activityDraft, durationMinutes: event.target.value ? Number(event.target.value) : undefined })} /></Field>
        <Field label="Price in rupees (optional)"><input type="number" min="0" max="1000000" step="0.01" value={activityDraft.pricePaise === undefined ? '' : activityDraft.pricePaise / 100} onChange={(event) => setActivityDraft({ ...activityDraft, pricePaise: event.target.value ? Math.round(Number(event.target.value) * 100) : undefined })} /></Field>
        <Field label="Description"><textarea rows={3} value={activityDraft.description} maxLength={2000} onChange={(event) => setActivityDraft({ ...activityDraft, description: event.target.value })} /></Field>
        <Field label="Activity image"><select value={activityDraft.imageUrls[0] ?? ''} onChange={(event) => setActivityDraft({ ...activityDraft, imageUrls: event.target.value ? [event.target.value] : [] })}><option value="">No image selected</option>{images.map((image) => <option key={image.id} value={image.url}>{image.altText}</option>)}</select></Field>
        <label className="flex items-center gap-2 text-sm text-forest"><input type="checkbox" checked={activityDraft.status === 'published'} onChange={(event) => setActivityDraft({ ...activityDraft, status: event.target.checked ? 'published' : 'draft' })} />Publish activity</label>
        <button type="button" onClick={addActivity} disabled={!activityDraft.name.trim() || !activityDraft.description.trim()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />Add activity</button>
      </div>
      <div className="mt-5 space-y-4">{content.activities.map((item) => <article key={item.id} className="grid gap-3 rounded-2xl border border-forest/10 p-4 sm:grid-cols-2">
        <Field label="Activity name"><input value={item.name} onChange={(event) => patchActivity(item.id, { name: event.target.value })} /></Field>
        <Field label="Availability"><input value={item.availability} onChange={(event) => patchActivity(item.id, { availability: event.target.value })} /></Field>
        <Field label="Description"><textarea rows={3} value={item.description} onChange={(event) => patchActivity(item.id, { description: event.target.value })} /></Field>
        <div className="grid gap-3"><Field label="Duration in minutes"><input type="number" min="1" max="1440" value={item.durationMinutes ?? ''} onChange={(event) => patchActivity(item.id, { durationMinutes: event.target.value ? Number(event.target.value) : undefined })} /></Field><Field label="Price in rupees"><input type="number" min="0" step="0.01" value={item.pricePaise === undefined ? '' : item.pricePaise / 100} onChange={(event) => patchActivity(item.id, { pricePaise: event.target.value ? Math.round(Number(event.target.value) * 100) : undefined })} /></Field></div>
        <Field label="Activity image"><select value={item.imageUrls[0] ?? ''} onChange={(event) => patchActivity(item.id, { imageUrls: event.target.value ? [event.target.value] : [] })}><option value="">No image selected</option>{images.map((image) => <option key={image.id} value={image.url}>{image.altText}</option>)}</select></Field>
        <div className="flex items-center justify-between"><label className="flex items-center gap-2 text-xs text-ink/65"><input type="checkbox" checked={item.status === 'published'} onChange={(event) => patchActivity(item.id, { status: event.target.checked ? 'published' : 'draft' })} />Published</label><button type="button" onClick={() => removeItem('activities', item.id)} className="inline-flex items-center gap-2 text-sm text-red-700"><Trash2 size={15} />Delete</button></div>
      </article>)}</div>
    </div>}
    {section === 'seasons' && <div>
      <SectionTitle title="Berry seasons and announcements" description="Use real dates and availability information supplied by the farm. Empty values remain unpublished until you choose to publish." />
      <div className="grid gap-4 rounded-2xl bg-[#f7f8f3] p-4 sm:grid-cols-2">
        <Field label="Season name"><input value={seasonDraft.name} onChange={(event) => setSeasonDraft({ ...seasonDraft, name: event.target.value })} maxLength={120} /></Field>
        <Field label="Availability"><select value={seasonDraft.availability} onChange={(event) => setSeasonDraft({ ...seasonDraft, availability: event.target.value as Season['availability'] })}><option value="upcoming">Upcoming</option><option value="available">Available</option><option value="ended">Ended</option></select></Field>
        <Field label="Season start"><input type="date" value={seasonDraft.startDate} onChange={(event) => setSeasonDraft({ ...seasonDraft, startDate: event.target.value })} /></Field>
        <Field label="Season end"><input type="date" value={seasonDraft.endDate} onChange={(event) => setSeasonDraft({ ...seasonDraft, endDate: event.target.value })} /></Field>
        <Field label="Available products (one per line)"><textarea rows={3} value={seasonDraft.productNames.join('\n')} onChange={(event) => setSeasonDraft({ ...seasonDraft, productNames: splitLines(event.target.value) })} /></Field>
        <Field label="Season image"><select value={seasonDraft.imageUrl} onChange={(event) => setSeasonDraft({ ...seasonDraft, imageUrl: event.target.value })}><option value="">No image selected</option>{images.map((image) => <option key={image.id} value={image.url}>{image.altText}</option>)}</select></Field>
        <Field label="Announcement"><textarea rows={3} value={seasonDraft.announcement} maxLength={1000} onChange={(event) => setSeasonDraft({ ...seasonDraft, announcement: event.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm text-forest"><input type="checkbox" checked={seasonDraft.published} onChange={(event) => setSeasonDraft({ ...seasonDraft, published: event.target.checked })} />Publish season</label>
        <button type="button" onClick={addSeason} disabled={!seasonDraft.name.trim()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />Add season</button>
      </div>
      <div className="mt-5 space-y-4">{content.seasons.map((item) => <article key={item.id} className="grid gap-3 rounded-2xl border border-forest/10 p-4 sm:grid-cols-2">
        <Field label="Season name"><input value={item.name} onChange={(event) => patchSeason(item.id, { name: event.target.value })} /></Field>
        <Field label="Availability"><select value={item.availability} onChange={(event) => patchSeason(item.id, { availability: event.target.value as Season['availability'] })}><option value="upcoming">Upcoming</option><option value="available">Available</option><option value="ended">Ended</option></select></Field>
        <Field label="Start date"><input type="date" value={item.startDate} onChange={(event) => patchSeason(item.id, { startDate: event.target.value })} /></Field>
        <Field label="End date"><input type="date" value={item.endDate} onChange={(event) => patchSeason(item.id, { endDate: event.target.value })} /></Field>
        <Field label="Products (one per line)"><textarea rows={2} value={item.productNames.join('\n')} onChange={(event) => patchSeason(item.id, { productNames: splitLines(event.target.value) })} /></Field>
        <Field label="Announcement"><textarea rows={2} value={item.announcement} onChange={(event) => patchSeason(item.id, { announcement: event.target.value })} /></Field>
        <div className="flex items-center justify-between"><label className="flex items-center gap-2 text-xs text-ink/65"><input type="checkbox" checked={item.published} onChange={(event) => patchSeason(item.id, { published: event.target.checked })} />Published</label><button type="button" onClick={() => removeItem('seasons', item.id)} className="inline-flex items-center gap-2 text-sm text-red-700"><Trash2 size={15} />Delete</button></div>
      </article>)}</div>
    </div>}
    {section === 'facilities' && <div>
      <SectionTitle title="Visitor facilities" description="Add an amenity only if it is available at the farm. Turn off or delete facilities that are not currently provided." />
      <div className="grid gap-4 rounded-2xl bg-[#f7f8f3] p-4 sm:grid-cols-2">
        <Field label="Facility name"><input value={facilityDraft.name} maxLength={100} onChange={(event) => setFacilityDraft({ ...facilityDraft, name: event.target.value })} placeholder="Enter a facility provided by your farm" /></Field>
        <Field label="Description"><input value={facilityDraft.description} maxLength={500} onChange={(event) => setFacilityDraft({ ...facilityDraft, description: event.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm text-forest"><input type="checkbox" checked={facilityDraft.enabled} onChange={(event) => setFacilityDraft({ ...facilityDraft, enabled: event.target.checked })} />Available to visitors</label>
        <button type="button" onClick={addFacility} disabled={!facilityDraft.name.trim()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />Add facility</button>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">{content.facilities.map((facility) => <article key={facility.id} className="grid gap-3 rounded-2xl border border-forest/10 p-4">
        <Field label="Facility name"><input value={facility.name} onChange={(event) => patchFacility(facility.id, { name: event.target.value })} /></Field>
        <Field label="Description"><input value={facility.description} onChange={(event) => patchFacility(facility.id, { description: event.target.value })} /></Field>
        <div className="flex items-center justify-between"><label className="flex items-center gap-2 text-xs text-ink/65"><input type="checkbox" checked={facility.enabled} onChange={(event) => patchFacility(facility.id, { enabled: event.target.checked })} />Enabled publicly</label><button type="button" onClick={() => removeItem('facilities', facility.id)} className="inline-flex items-center gap-2 text-sm text-red-700"><Trash2 size={15} />Delete</button></div>
      </article>)}</div>
    </div>}
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="mt-5 flex items-center gap-2 rounded-xl bg-mist p-4 text-sm text-forest"><CheckCircle2 size={16} />{message}</p>}
    <button type="button" onClick={() => void save()} disabled={saving} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-moss disabled:opacity-60">{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}{saving ? 'Saving…' : 'Save changes'}</button>
  </section>

  function patchGallery(id: string, patch: Partial<GalleryItem>) {
    setContent((current) => current ? ({ ...current, gallery: current.gallery.map((item) => item.id === id ? { ...item, ...patch } : item) }) : current)
  }
  function patchActivity(id: string, patch: Partial<Activity>) {
    setContent((current) => current ? ({ ...current, activities: current.activities.map((item) => item.id === id ? { ...item, ...patch } : item) }) : current)
  }
  function patchSeason(id: string, patch: Partial<Season>) {
    setContent((current) => current ? ({ ...current, seasons: current.seasons.map((item) => item.id === id ? { ...item, ...patch } : item) }) : current)
  }
  function patchFacility(id: string, patch: Partial<Facility>) {
    setContent((current) => current ? ({ ...current, facilities: current.facilities.map((item) => item.id === id ? { ...item, ...patch } : item) }) : current)
  }
  function removeItem(key: 'gallery' | 'activities' | 'seasons' | 'facilities', id: string) {
    setContent((current) => current ? ({ ...current, [key]: current[key].filter((item) => item.id !== id) }) : current)
  }
}

function WebsiteFields({ content, setContent }: { content: WebsiteContent; setContent: React.Dispatch<React.SetStateAction<WebsiteContent | null>> }) {
  return <div className="grid gap-8">
    <div><SectionTitle title="Homepage" description="Write only current, verifiable information. Empty fields stay hidden on the public site." />
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Hero title"><input value={content.homepage.heroTitle} maxLength={120} onChange={(event) => setContent((current) => current ? ({ ...current, homepage: { ...current.homepage, heroTitle: event.target.value } }) : current)} /></Field><Field label="Hero subtitle"><input value={content.homepage.heroSubtitle} maxLength={300} onChange={(event) => setContent((current) => current ? ({ ...current, homepage: { ...current.homepage, heroSubtitle: event.target.value } }) : current)} /></Field><Field label="Farm introduction"><textarea rows={4} value={content.homepage.introduction} maxLength={2000} onChange={(event) => setContent((current) => current ? ({ ...current, homepage: { ...current.homepage, introduction: event.target.value } }) : current)} /></Field><Field label="Seasonal highlights (one per line)"><textarea rows={4} value={content.homepage.seasonalHighlights.join('\n')} onChange={(event) => setContent((current) => current ? ({ ...current, homepage: { ...current.homepage, seasonalHighlights: splitLines(event.target.value) } }) : current)} /></Field><Field label="Why visit (one item per line)"><textarea rows={4} value={content.homepage.whyVisit.join('\n')} onChange={(event) => setContent((current) => current ? ({ ...current, homepage: { ...current.homepage, whyVisit: splitLines(event.target.value) } }) : current)} /></Field></div>
    </div>
    <div><SectionTitle title="About and contact" description="Owner information appears publicly only when explicitly approved." />
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Farm history"><textarea rows={5} value={content.about.history} maxLength={4000} onChange={(event) => setContent((current) => current ? ({ ...current, about: { ...current.about, history: event.target.value } }) : current)} /></Field><Field label="Farming practices (one per line)"><textarea rows={5} value={content.about.farmingPractices.join('\n')} onChange={(event) => setContent((current) => current ? ({ ...current, about: { ...current.about, farmingPractices: splitLines(event.target.value) } }) : current)} /></Field><Field label="Farm highlights (one per line)"><textarea rows={4} value={content.about.highlights.join('\n')} onChange={(event) => setContent((current) => current ? ({ ...current, about: { ...current.about, highlights: splitLines(event.target.value) } }) : current)} /></Field><Field label="Owner name"><input value={content.about.ownerName} maxLength={100} onChange={(event) => setContent((current) => current ? ({ ...current, about: { ...current.about, ownerName: event.target.value } }) : current)} /></Field><Field label="Owner information"><textarea rows={3} value={content.about.ownerInformation} maxLength={1000} onChange={(event) => setContent((current) => current ? ({ ...current, about: { ...current.about, ownerInformation: event.target.value } }) : current)} /></Field><label className="flex items-center gap-2 text-sm text-forest"><input type="checkbox" checked={content.about.ownerApproved} onChange={(event) => setContent((current) => current ? ({ ...current, about: { ...current.about, ownerApproved: event.target.checked } }) : current)} />Owner approved public display</label><Field label="Contact email"><input type="email" value={content.contact.email} maxLength={254} onChange={(event) => setContent((current) => current ? ({ ...current, contact: { ...current.contact, email: event.target.value } }) : current)} /></Field><Field label="Contact phone"><input value={content.contact.phone} maxLength={20} onChange={(event) => setContent((current) => current ? ({ ...current, contact: { ...current.contact, phone: event.target.value } }) : current)} /></Field><Field label="WhatsApp number"><input value={content.contact.whatsapp} maxLength={20} onChange={(event) => setContent((current) => current ? ({ ...current, contact: { ...current.contact, whatsapp: event.target.value } }) : current)} /></Field><Field label="Google Maps link (HTTPS)"><input type="url" value={content.contact.mapUrl} maxLength={2048} onChange={(event) => setContent((current) => current ? ({ ...current, contact: { ...current.contact, mapUrl: event.target.value } }) : current)} /></Field><Field label="Business hours"><textarea rows={3} value={content.contact.businessHours} maxLength={1000} onChange={(event) => setContent((current) => current ? ({ ...current, contact: { ...current.contact, businessHours: event.target.value } }) : current)} /></Field></div>
    </div>
  </div>
}

function FarmDetailsFields({ content, setContent }: { content: WebsiteContent; setContent: React.Dispatch<React.SetStateAction<WebsiteContent | null>> }) {
  return <div><SectionTitle title="Farm information" description="Add farm-specific facts for the public Our Farm page. Do not include unverified claims." />
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Farm area"><input value={content.farmDetails.area} maxLength={100} onChange={(event) => setContent((current) => current ? ({ ...current, farmDetails: { ...current.farmDetails, area: event.target.value } }) : current)} /></Field><Field label="Berry varieties (one per line)"><textarea rows={4} value={content.farmDetails.berryVarieties.join('\n')} onChange={(event) => setContent((current) => current ? ({ ...current, farmDetails: { ...current.farmDetails, berryVarieties: splitLines(event.target.value) } }) : current)} /></Field><Field label="Cultivation details"><textarea rows={6} value={content.farmDetails.cultivationDetails} maxLength={3000} onChange={(event) => setContent((current) => current ? ({ ...current, farmDetails: { ...current.farmDetails, cultivationDetails: event.target.value } }) : current)} /></Field></div>
  </div>
}

function SectionTitle({ title, description }: { title: string; description: string }) {
  return <div className="mb-5"><h2 className="font-editorial text-2xl text-forest">{title}</h2><p className="mt-2 text-sm leading-6 text-ink/55">{description}</p></div>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-medium text-forest"><span>{label}</span><span className="[&_input]:min-h-11 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-forest/15 [&_input]:bg-white [&_input]:px-3 [&_input]:text-sm [&_input]:font-normal [&_input]:text-ink [&_textarea]:w-full [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-forest/15 [&_textarea]:bg-white [&_textarea]:px-3 [&_textarea]:py-2 [&_textarea]:text-sm [&_textarea]:font-normal [&_textarea]:text-ink [&_select]:min-h-11 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-forest/15 [&_select]:bg-white [&_select]:px-3 [&_select]:text-sm [&_select]:font-normal [&_select]:text-ink">{children}</span></label>
}

function splitLines(value: string) {
  return [...new Set(value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean))]
}
