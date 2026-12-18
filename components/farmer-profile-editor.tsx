'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, LoaderCircle, Save, Trash2 } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type FarmProfile = {
  ownerName: string
  phone: string
  email: string
  role: 'owner' | 'manager'
  farmId: string
  profileReviewStatus: 'none' | 'pending_review' | 'rejected'
  farmName: string
  category: string
  description: string
  address: string
  village: string
  district: string
  state: string
  pinCode: string
  latitude: string
  longitude: string
  area: string
  mapUrl: string
  contactPhone: string
  crops: string
  experiences: string
  images: { id: string; url: string; altText: string }[]
}

const categories = [
  'Strawberry Farm', 'Apple Farm', 'Orange Farm', 'Plum Farm', 'Peach Farm',
  'Gooseberry Farm', 'Vegetable Farm', 'Organic Farm', 'Mixed Crop Farm',
  'Other Agricultural Experience',
]

export function FarmerProfileEditor({ onImageRemoved }: { onImageRemoved?: () => void }) {
  const [profile, setProfile] = useState<FarmProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [savedMessage, setSavedMessage] = useState('')
  const [deletingImageId, setDeletingImageId] = useState('')

  const loadProfile = async (signal?: AbortSignal) => {
    const response = await fetch('/api/owners/profile', { signal, cache: 'no-store' })
    const result = await readApiJson<{ profile?: FarmProfile; error?: string }>(response)
    if (!response.ok || !result.profile) throw new Error(result.error || 'Farm profile could not be loaded.')
    setProfile(result.profile)
  }

  useEffect(() => {
    const controller = new AbortController()
    void loadProfile(controller.signal)
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Farm profile could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const update = (key: keyof FarmProfile, value: string) => {
    setProfile((current) => current ? { ...current, [key]: value } : current)
    setSaved(false)
    setSavedMessage('')
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!profile) return
    setBusy(true)
    setError('')
    setSaved(false)
    setSavedMessage('')
    try {
      const response = await fetch('/api/owners/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      })
      const result = await readApiJson<{ error?: string; message?: string; profileReviewStatus?: FarmProfile['profileReviewStatus'] }>(response)
      if (!response.ok) throw new Error(result.error || 'Farm profile could not be saved.')
      const reviewStatus = result.profileReviewStatus
      if (reviewStatus) setProfile((current) => current ? { ...current, profileReviewStatus: reviewStatus } : current)
      setSaved(true)
      setSavedMessage(result.message || 'Farm profile saved.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Farm profile could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  const removeImage = async (image: FarmProfile['images'][number]) => {
    if (!profile || !window.confirm(`Remove "${image.altText}" from this farm?`)) return
    setDeletingImageId(image.id)
    setError('')
    setSaved(false)
    try {
      const response = await fetch(`/api/farms/${profile.farmId}/images/${image.id}`, { method: 'DELETE' })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Farm photo could not be removed.')
      setProfile((current) => current ? { ...current, images: current.images.filter((item) => item.id !== image.id) } : current)
      onImageRemoved?.()
      setSaved(true)
      setSavedMessage('Farm photo removed.')
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Farm photo could not be removed.')
    } finally {
      setDeletingImageId('')
    }
  }

  return (
    <section className="rounded-[26px] border border-forest/10 bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)] sm:p-8">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-mist text-forest"><Save size={20} /></span>
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Profile management</p><h2 className="mt-1 font-editorial text-3xl text-forest">Edit farm profile</h2><p className="mt-2 text-sm leading-6 text-ink/60">Changes sync to the approved public farm listing. Your login email cannot be changed here.</p></div>
      </div>
      {loading ? <p className="mt-6 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Loading profile…</p> : profile && (
        <>
        <form onSubmit={save} className="mt-6 grid gap-4 sm:grid-cols-2">
          {profile.profileReviewStatus === 'pending_review' && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:col-span-2" role="status">Farm name, category, address and map changes are waiting for ROOTQ review. Your current public listing stays unchanged until approved.</p>}
          {profile.profileReviewStatus === 'rejected' && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:col-span-2" role="status">Your last public identity change was not approved. Update it here and submit again for ROOTQ review.</p>}
          <ProfileField label="Owner name"><input required minLength={2} maxLength={80} readOnly={profile.role === 'manager'} value={profile.ownerName} onChange={(event) => update('ownerName', event.target.value)} /></ProfileField>
          <ProfileField label="Login email"><input readOnly value={profile.email} className="bg-gray-50" /></ProfileField>
          <ProfileField label="Owner / farm WhatsApp contact phone"><input required type="tel" maxLength={20} readOnly={profile.role === 'manager'} value={profile.phone} onChange={(event) => update('phone', event.target.value)} /></ProfileField>
          <ProfileField label="Farm name"><input required minLength={2} maxLength={100} value={profile.farmName} onChange={(event) => update('farmName', event.target.value)} /></ProfileField>
          <ProfileField label="Farm category"><select required value={profile.category} onChange={(event) => update('category', event.target.value)}>{categories.map((category) => <option key={category}>{category}</option>)}</select></ProfileField>
          <ProfileField label="Google Maps link"><input required type="url" maxLength={2048} value={profile.mapUrl} onChange={(event) => update('mapUrl', event.target.value)} /></ProfileField>
          <ProfileField label="Kanthalloor farm address"><input required minLength={8} maxLength={500} value={profile.address} onChange={(event) => update('address', event.target.value)} /></ProfileField>
          <ProfileField label="Village"><input maxLength={100} value={profile.village} onChange={(event) => update('village', event.target.value)} /></ProfileField>
          <ProfileField label="District"><input maxLength={100} value={profile.district} onChange={(event) => update('district', event.target.value)} /></ProfileField>
          <ProfileField label="State"><input maxLength={100} value={profile.state} onChange={(event) => update('state', event.target.value)} /></ProfileField>
          <ProfileField label="PIN code"><input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={profile.pinCode} onChange={(event) => update('pinCode', event.target.value)} /></ProfileField>
          <ProfileField label="Latitude"><input type="number" min="-90" max="90" step="any" value={profile.latitude} onChange={(event) => update('latitude', event.target.value)} /></ProfileField>
          <ProfileField label="Longitude"><input type="number" min="-180" max="180" step="any" value={profile.longitude} onChange={(event) => update('longitude', event.target.value)} /></ProfileField>
          <ProfileField label="Farm area"><input maxLength={100} value={profile.area} onChange={(event) => update('area', event.target.value)} placeholder="For example, 2 acres" /></ProfileField>
          <ProfileField label="Crops (comma-separated)"><input maxLength={2000} value={profile.crops} onChange={(event) => update('crops', event.target.value)} placeholder="Strawberry, apple" /></ProfileField>
          <ProfileField label="Experiences (comma-separated)"><input maxLength={3000} value={profile.experiences} onChange={(event) => update('experiences', event.target.value)} placeholder="Fruit picking, farm walk" /></ProfileField>
          <label className="block sm:col-span-2"><span className="mb-2 block text-xs font-semibold text-ink/75">Farm description</span><textarea required minLength={10} maxLength={2000} rows={4} value={profile.description} onChange={(event) => update('description', event.target.value)} className="w-full rounded-xl border border-forest/15 px-4 py-3 text-sm text-ink outline-none focus:border-moss" /></label>
          {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:col-span-2" role="alert">{error}</p>}
          {saved && <p className="flex items-center gap-2 rounded-xl border border-moss/20 bg-mist px-4 py-3 text-sm text-forest sm:col-span-2" role="status"><CheckCircle2 size={16} /> {savedMessage}</p>}
          <button disabled={busy} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-moss disabled:opacity-60 sm:col-span-2 sm:justify-self-start">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}{busy ? 'Saving profile…' : 'Save farm profile'}</button>
        </form>
        <div className="mt-7 border-t border-forest/10 pt-6">
          <h3 className="font-editorial text-2xl text-forest">Farm photo library</h3>
          {profile.images.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{profile.images.map((image) => <figure key={image.id} className="overflow-hidden rounded-xl border border-forest/10"><img src={image.url} alt={image.altText} className="h-32 w-full object-cover" /><figcaption className="flex items-center justify-between gap-2 p-2"><span className="line-clamp-2 text-[10px] leading-4 text-ink/60">{image.altText}</span><button type="button" onClick={() => void removeImage(image)} disabled={Boolean(deletingImageId)} aria-label={`Remove ${image.altText}`} className="grid size-8 shrink-0 place-items-center rounded-full border border-red-200 text-red-700 disabled:opacity-50">{deletingImageId === image.id ? <LoaderCircle size={13} className="animate-spin" /> : <Trash2 size={13} />}</button></figcaption></figure>)}</div> : <p className="mt-2 text-sm text-ink/50">No managed farm photos are stored for this listing yet.</p>}
        </div>
        </>
      )}
      {!loading && !profile && error && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
    </section>
  )
}

function ProfileField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/75">{label}</span><span className="block [&_input]:min-h-12 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-forest/15 [&_input]:px-4 [&_input]:text-sm [&_input]:outline-none [&_input]:focus:border-moss [&_select]:min-h-12 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-forest/15 [&_select]:bg-white [&_select]:px-4 [&_select]:text-sm [&_select]:outline-none [&_select]:focus:border-moss">{children}</span></label>
}
